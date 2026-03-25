import { Result } from "better-result"
import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"
import { detectInputType, parsePackageSpec } from "@/lib/input"
import { resolvePackage } from "@/lib/registries/index"
import { parseRepoSpec, resolveRepo } from "@/lib/registries/repo"
import { detectInstalledVersion } from "@/lib/version"
import { cloneAtTag, cloneAtRef, cloneDefault, removeGitDir } from "@/lib/git"
import {
	getDocsDir,
	getRepoPath,
	getRepoRelativePath,
	getRepoDisplayName,
	getReposDir,
} from "@/lib/paths"
import { readSources, writeSources, mergeFetchResults } from "@/lib/sources"
import { ensureGitignore, ensureGlobalGitignore } from "@/lib/gitignore"
import { ensureTsconfigExclude } from "@/lib/tsconfig-patch"
import { getFileModificationPermission, setFileModificationPermission } from "@/lib/settings"
import { InvalidInputError, type LibrarianError } from "@/lib/errors"
import type { FetchedSource } from "@/lib/types"

interface FetchContext {
	cwd: string
	allowModifications?: boolean
	onLog: (msg: string) => void
}

export function fetchPackage(
	spec: string,
	ctx: FetchContext,
): Promise<Result<FetchedSource, LibrarianError>> {
	return Result.gen(async function* () {
		const packageSpec = parsePackageSpec(spec)
		const { registry, name } = packageSpec
		let { version } = packageSpec

		if (!version && registry === "npm") {
			const installedVersion = await detectInstalledVersion(name, ctx.cwd)
			if (installedVersion) {
				version = installedVersion
				ctx.onLog(`Detected installed version: ${version}`)
			} else {
				ctx.onLog("No installed version found, using latest")
			}
		} else if (version) {
			ctx.onLog(`Using specified version: ${version}`)
		} else {
			ctx.onLog("Using latest version")
		}

		ctx.onLog("Resolving repository...")
		const resolved = yield* Result.await(resolvePackage({ registry, name, version }))

		ctx.onLog(`Found: ${resolved.repoUrl}`)
		if (resolved.repoDirectory) {
			ctx.onLog(`Monorepo path: ${resolved.repoDirectory}`)
		}

		const repoDisplayName = getRepoDisplayName(resolved.repoUrl)
		if (!repoDisplayName) {
			return Result.err(
				new InvalidInputError({
					input: resolved.repoUrl,
					reason: "Could not parse repository URL",
					message: `Could not parse repository URL: ${resolved.repoUrl}`,
				}),
			)
		}

		const repoPath = getRepoPath(repoDisplayName, ctx.cwd)
		const reposDir = getReposDir(ctx.cwd)
		if (!existsSync(reposDir)) {
			await mkdir(reposDir, { recursive: true })
		}

		// Fix P1/P3: Don't rm before clone — cloneAtTag uses clone-then-swap internally
		ctx.onLog(`Cloning at ${resolved.gitTag}...`)
		yield* Result.await(cloneAtTag(resolved.repoUrl, repoPath, resolved.version))

		yield* Result.await(removeGitDir(repoPath))

		let relativePath = getRepoRelativePath(repoDisplayName)
		if (resolved.repoDirectory) {
			relativePath = `${relativePath}/${resolved.repoDirectory}`
		}

		return Result.ok({
			identifier: name,
			version: resolved.version,
			path: relativePath,
			registry,
		})
	})
}

export function fetchRepo(
	spec: string,
	ctx: FetchContext,
): Promise<Result<FetchedSource, LibrarianError>> {
	return Result.gen(async function* () {
		const repoSpec = parseRepoSpec(spec)
		if (!repoSpec) {
			return Result.err(
				new InvalidInputError({
					input: spec,
					reason: "Invalid repository format",
					message: `Invalid repository format: ${spec}`,
				}),
			)
		}

		ctx.onLog(`Resolving ${repoSpec.owner}/${repoSpec.repo} from ${repoSpec.host}...`)

		const resolved = yield* Result.await(resolveRepo(repoSpec))

		const repoPath = getRepoPath(resolved.displayName, ctx.cwd)
		const reposDir = getReposDir(ctx.cwd)
		if (!existsSync(reposDir)) {
			await mkdir(reposDir, { recursive: true })
		}

		// Fix P1/P3: Don't rm before clone — clone functions use clone-then-swap internally
		ctx.onLog(`Cloning at ${resolved.ref}...`)

		if (repoSpec.ref) {
			yield* Result.await(cloneAtRef(resolved.repoUrl, repoPath, resolved.ref))
		} else {
			yield* Result.await(cloneDefault(resolved.repoUrl, repoPath))
		}

		yield* Result.await(removeGitDir(repoPath))

		return Result.ok({
			identifier: resolved.displayName,
			version: resolved.ref,
			path: getRepoRelativePath(resolved.displayName),
		})
	})
}

/**
 * Fetch a single spec and persist the result to sources.json.
 * Use this for one-off fetches (e.g. `path` auto-install).
 * For batch fetches, use `fetchAll` which writes sources.json once at the end.
 */
export async function fetchAndPersist(
	spec: string,
	ctx: FetchContext,
): Promise<Result<FetchedSource, LibrarianError>> {
	await ensureGlobalGitignore()

	const inputType = detectInputType(spec)
	const result = inputType === "repo" ? await fetchRepo(spec, ctx) : await fetchPackage(spec, ctx)

	if (result.isOk()) {
		const sourcesResult = await readSources(ctx.cwd)
		if (sourcesResult.isOk()) {
			const merged = mergeFetchResults(sourcesResult.unwrap(), [result.unwrap()])
			await writeSources(merged, ctx.cwd)
		}
	}

	return result
}

export async function fetchAll(
	specs: string[],
	ctx: FetchContext,
): Promise<{ succeeded: FetchedSource[]; failed: Array<{ spec: string; error: LibrarianError }> }> {
	const succeeded: FetchedSource[] = []
	const failed: Array<{ spec: string; error: LibrarianError }> = []

	await handleFileModifications(ctx)
	await ensureGlobalGitignore()

	for (const spec of specs) {
		const inputType = detectInputType(spec)

		const result = inputType === "repo" ? await fetchRepo(spec, ctx) : await fetchPackage(spec, ctx) // oxlint-disable-next-line no-await-in-loop

		result.match({
			ok: (source) => succeeded.push(source),
			err: (error) => failed.push({ spec, error }),
		})
	}

	if (succeeded.length > 0) {
		const sourcesResult = await readSources(ctx.cwd)
		if (sourcesResult.isOk()) {
			const merged = mergeFetchResults(sourcesResult.unwrap(), succeeded)
			await writeSources(merged, ctx.cwd)
		}
	}

	return { succeeded, failed }
}

interface PullContext {
	cwd: string
	onLog: (msg: string) => void
}

interface PullResult {
	succeeded: FetchedSource[]
	failed: Array<{ spec: string; error: LibrarianError }>
	skipped: number
}

export async function pullMissing(ctx: PullContext): Promise<PullResult> {
	const sourcesResult = await readSources(ctx.cwd)
	if (sourcesResult.isErr()) {
		return { succeeded: [], failed: [], skipped: 0 }
	}

	const sources = sourcesResult.unwrap()
	const docsDir = getDocsDir(ctx.cwd)
	const specs: string[] = []
	let skipped = 0

	for (const pkg of sources.packages) {
		if (!existsSync(join(docsDir, pkg.path))) {
			specs.push(`${pkg.registry}:${pkg.name}@${pkg.version}`)
		} else {
			skipped++
		}
	}

	for (const repo of sources.repos) {
		if (!existsSync(join(docsDir, repo.path))) {
			specs.push(`${repo.name}@${repo.version}`)
		} else {
			skipped++
		}
	}

	if (specs.length === 0) {
		return { succeeded: [], failed: [], skipped }
	}

	const { succeeded, failed } = await fetchAll(specs, ctx)
	return { succeeded, failed, skipped }
}

async function handleFileModifications(ctx: FetchContext): Promise<void> {
	if (ctx.allowModifications !== undefined) {
		await setFileModificationPermission(ctx.allowModifications, ctx.cwd)
	}

	const canModify = ctx.allowModifications ?? (await getFileModificationPermission(ctx.cwd))

	if (canModify) {
		const gitignoreResult = await ensureGitignore(ctx.cwd)
		if (gitignoreResult.isOk() && gitignoreResult.unwrap()) {
			ctx.onLog("Added docs/repos/ to .gitignore")
		}

		const tsconfigResult = await ensureTsconfigExclude(ctx.cwd)
		if (tsconfigResult.isOk() && tsconfigResult.unwrap()) {
			ctx.onLog("Added docs/repos to tsconfig.json exclude")
		}
	}
}
