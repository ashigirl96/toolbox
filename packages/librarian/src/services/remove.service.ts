import { rm } from "node:fs/promises"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { Result } from "better-result"
import { isRepoSpec, normalizeRepoDisplayName } from "../lib/registries/repo"
import { detectRegistry, hasExplicitRegistryPrefix } from "../lib/input"
import {
	readSources,
	writeSources,
	removePackageFromSources,
	removeRepoFromSources,
} from "../lib/sources"
import { getRepoPath, getDocsDir, getRepoRelativePath } from "../lib/paths"
import { cleanupEmptyParentDirs } from "../lib/git"
import { SourceNotFoundError } from "../lib/errors"
import type { Registry, Sources } from "../lib/types"

interface RemoveResult {
	removed: string[]
	notFound: string[]
}

/** Check if a package path belongs to a given repo checkout directory. */
function pathBelongsToRepo(packagePath: string, repoRelPath: string): boolean {
	return packagePath === repoRelPath || packagePath.startsWith(repoRelPath + "/")
}

export async function removeItems(items: string[], cwd: string): Promise<RemoveResult> {
	const removed: string[] = []
	const notFound: string[] = []

	const sourcesResult = await readSources(cwd)
	if (sourcesResult.isErr()) {
		return { removed: [], notFound: items }
	}

	let sources = sourcesResult.unwrap()

	for (const item of items) {
		// Fix P1: isRepoSpec already handles @-scoped packages correctly.
		// The old `item.includes("/")` fallback misclassified @scope/pkg as repos.
		const isRepo = isRepoSpec(item)

		if (isRepo) {
			// oxlint-disable-next-line no-await-in-loop
			const result = await removeRepoItem(item, sources, cwd)
			if (result.isOk()) {
				sources = result.unwrap()
				removed.push(item)
			} else {
				notFound.push(item)
			}
		} else {
			// oxlint-disable-next-line no-await-in-loop
			const result = await removePackageItem(item, sources, cwd)
			if (result.isOk()) {
				sources = result.unwrap()
				removed.push(item)
			} else {
				notFound.push(item)
			}
		}
	}

	if (removed.length > 0) {
		await writeSources(sources, cwd)
	}

	return { removed, notFound }
}

async function removeRepoItem(
	item: string,
	sources: Sources,
	cwd: string,
): Promise<Result<Sources, SourceNotFoundError>> {
	const displayName = normalizeRepoDisplayName(item) ?? item

	const repoEntry = sources.repos.find((r) => r.name === displayName)
	if (!repoEntry) {
		return Result.err(new SourceNotFoundError({ name: item, message: `${item} not found` }))
	}

	const actualName = repoEntry.name
	const repoPath = getRepoPath(actualName, cwd)

	// Fix P5 (partial): check that no package entry also needs this repo directory
	const repoRelPath = getRepoRelativePath(actualName)
	const packagesDependingOnRepo = sources.packages.filter((p) =>
		pathBelongsToRepo(p.path, repoRelPath),
	)

	if (packagesDependingOnRepo.length === 0 && existsSync(repoPath)) {
		await rm(repoPath, { recursive: true, force: true })
		await cleanupEmptyParentDirs(repoRelPath, cwd)
	}

	return Result.ok(removeRepoFromSources(sources, actualName))
}

async function removePackageItem(
	item: string,
	sources: Sources,
	cwd: string,
): Promise<Result<Sources, SourceNotFoundError>> {
	const { registry, cleanSpec } = detectRegistry(item)

	let pkgEntry = sources.packages.find((p) => p.name === cleanSpec && p.registry === registry)
	let actualRegistry: Registry = registry

	// Fix P2: Only fall back to other registries when the user did NOT write an explicit prefix.
	if (!pkgEntry && !hasExplicitRegistryPrefix(item)) {
		const registries: Registry[] = ["npm", "pypi", "crates"]
		for (const reg of registries) {
			if (reg !== registry) {
				pkgEntry = sources.packages.find((p) => p.name === cleanSpec && p.registry === reg)
				if (pkgEntry) {
					actualRegistry = reg
					break
				}
			}
		}
	}

	if (!pkgEntry) {
		return Result.err(
			new SourceNotFoundError({ name: cleanSpec, message: `${cleanSpec} not found` }),
		)
	}

	// Find the repo checkout this package lives in
	const matchingRepo = sources.repos.find(
		(r) => pkgEntry!.path === r.path || pkgEntry!.path.startsWith(r.path + "/"),
	)
	const pkgRepoPath = matchingRepo?.path ?? pkgEntry.path

	// Check if other packages OR repo entries still need this checkout
	const otherPackagesUsingSameRepo = sources.packages.filter(
		(p) =>
			pathBelongsToRepo(p.path, pkgRepoPath) &&
			!(p.name === cleanSpec && p.registry === actualRegistry),
	)
	const repoEntriesUsingSamePath = sources.repos.filter((r) => r.path === pkgRepoPath)

	if (otherPackagesUsingSameRepo.length === 0 && repoEntriesUsingSamePath.length === 0) {
		const docsDir = getDocsDir(cwd)
		const repoFullPath = join(docsDir, pkgRepoPath)
		if (existsSync(repoFullPath)) {
			await rm(repoFullPath, { recursive: true, force: true })
			await cleanupEmptyParentDirs(pkgRepoPath, cwd)
		}
	}

	return Result.ok(removePackageFromSources(sources, cleanSpec, actualRegistry))
}
