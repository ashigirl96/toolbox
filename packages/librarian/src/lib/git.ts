import { simpleGit } from "simple-git"
import { rm, mkdir, rename } from "node:fs/promises"
import { join } from "node:path"
import { existsSync } from "node:fs"
import { Result } from "better-result"
import { CloneError } from "./errors"

/**
 * Clone at a specific version tag. Tries v{version} then {version}.
 * NO fallback to default branch — returns error if both fail.
 * Clones to a temp path first, then swaps on success to preserve any existing checkout.
 */
export async function cloneAtTag(
	repoUrl: string,
	targetPath: string,
	version: string,
): Promise<Result<{ tag: string }, CloneError>> {
	const git = simpleGit()
	const tagsToTry = [`v${version}`, version]
	const tmpPath = `${targetPath}.librarian-tmp`

	await ensureParentDir(targetPath)

	for (const tag of tagsToTry) {
		try {
			if (existsSync(tmpPath)) {
				// oxlint-disable-next-line no-await-in-loop
				await rm(tmpPath, { recursive: true, force: true })
			}
			// oxlint-disable-next-line no-await-in-loop
			await git.clone(repoUrl, tmpPath, ["--depth", "1", "--branch", tag, "--single-branch"])
			// Clone succeeded — swap into place
			if (existsSync(targetPath)) {
				// oxlint-disable-next-line no-await-in-loop
				await rm(targetPath, { recursive: true, force: true })
			}
			// oxlint-disable-next-line no-await-in-loop
			await rename(tmpPath, targetPath)
			return Result.ok({ tag })
		} catch {
			if (existsSync(tmpPath)) {
				// oxlint-disable-next-line no-await-in-loop
				await rm(tmpPath, { recursive: true, force: true })
			}
			continue
		}
	}

	const msg = `No tag found for version ${version} (tried v${version}, ${version}). Refusing to fall back to default branch.`
	return Result.err(new CloneError({ repoUrl, ref: version, cause: msg, message: msg }))
}

function looksLikeSha(ref: string): boolean {
	return /^[0-9a-f]{7,40}$/i.test(ref)
}

/**
 * Clone at a specific ref (branch/tag/commit).
 * NO fallback to default branch — returns error if ref not found.
 */
export async function cloneAtRef(
	repoUrl: string,
	targetPath: string,
	ref: string,
): Promise<Result<{ ref: string }, CloneError>> {
	const git = simpleGit()
	const tmpPath = `${targetPath}.librarian-tmp`

	await ensureParentDir(targetPath)

	try {
		if (existsSync(tmpPath)) {
			await rm(tmpPath, { recursive: true, force: true })
		}

		// TODO: Implement SHA clone strategy here.
		// git --branch does not accept commit SHAs, so we need a different approach.
		// Trade-offs to consider:
		//   - Full clone + checkout: simple but downloads entire history
		//   - Shallow clone + fetch specific SHA: smaller download but some servers reject SHA fetches
		if (looksLikeSha(ref)) {
			await cloneAtSha(git, repoUrl, tmpPath, ref)
		} else {
			await git.clone(repoUrl, tmpPath, ["--depth", "1", "--branch", ref, "--single-branch"])
		}

		if (existsSync(targetPath)) {
			await rm(targetPath, { recursive: true, force: true })
		}
		await rename(tmpPath, targetPath)
		return Result.ok({ ref })
	} catch (err) {
		if (existsSync(tmpPath)) {
			await rm(tmpPath, { recursive: true, force: true })
		}
		const msg = `Failed to clone at ref "${ref}": ${err instanceof Error ? err.message : String(err)}`
		return Result.err(new CloneError({ repoUrl, ref, cause: msg, message: msg }))
	}
}

/**
 * Clone strategy for commit SHAs.
 * Full clone + checkout — SHA can't be used with --branch.
 * For a docs tool, the extra download is acceptable.
 */
async function cloneAtSha(
	git: ReturnType<typeof simpleGit>,
	repoUrl: string,
	tmpPath: string,
	sha: string,
): Promise<void> {
	await git.clone(repoUrl, tmpPath)
	await simpleGit(tmpPath).checkout(sha)
}

/**
 * Clone the default branch. Used only when no version/ref is specified.
 */
export async function cloneDefault(
	repoUrl: string,
	targetPath: string,
): Promise<Result<void, CloneError>> {
	const git = simpleGit()
	const tmpPath = `${targetPath}.librarian-tmp`

	await ensureParentDir(targetPath)

	try {
		if (existsSync(tmpPath)) {
			await rm(tmpPath, { recursive: true, force: true })
		}
		await git.clone(repoUrl, tmpPath, ["--depth", "1"])
		if (existsSync(targetPath)) {
			await rm(targetPath, { recursive: true, force: true })
		}
		await rename(tmpPath, targetPath)
		return Result.ok()
	} catch (err) {
		if (existsSync(tmpPath)) {
			await rm(tmpPath, { recursive: true, force: true })
		}
		const msg = `Failed to clone default branch: ${err instanceof Error ? err.message : String(err)}`
		return Result.err(new CloneError({ repoUrl, cause: msg, message: msg }))
	}
}

export function removeGitDir(repoPath: string): Promise<Result<void, CloneError>> {
	return Result.tryPromise({
		try: async () => {
			const gitDir = join(repoPath, ".git")
			if (existsSync(gitDir)) {
				await rm(gitDir, { recursive: true, force: true })
			}
		},
		catch: (e) => {
			const msg = `Failed to remove .git directory: ${e}`
			return new CloneError({ repoUrl: repoPath, cause: msg, message: msg })
		},
	})
}

async function ensureParentDir(targetPath: string): Promise<void> {
	const parentDir = join(targetPath, "..")
	if (!existsSync(parentDir)) {
		await mkdir(parentDir, { recursive: true })
	}
}

export async function cleanupEmptyParentDirs(relativePath: string, cwd: string): Promise<void> {
	const { readdir } = await import("node:fs/promises")
	const { getDocsDir, getReposDir } = await import("./paths")
	const docsDir = getDocsDir(cwd)
	const reposDir = getReposDir(cwd)

	// Walk up from the deleted directory's parent toward reposDir,
	// removing each empty directory along the way.
	let current = join(docsDir, relativePath)
	while (true) {
		current = join(current, "..")
		if (!current.startsWith(reposDir + "/") || current === reposDir) break
		try {
			// oxlint-disable-next-line no-await-in-loop
			const contents = await readdir(current)
			if (contents.length === 0) {
				// oxlint-disable-next-line no-await-in-loop
				await rm(current, { recursive: true, force: true })
			} else {
				break
			}
		} catch {
			break
		}
	}
}
