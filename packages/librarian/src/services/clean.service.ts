import { rm, readdir, rmdir } from "node:fs/promises"
import { existsSync } from "node:fs"
import { readSources, writeSources } from "../lib/sources"
import { getDocsDir, getReposDir } from "../lib/paths"
import type { PackageEntry, RepoEntry, Registry } from "../lib/types"

export interface CleanOptions {
	cwd: string
	packages?: boolean
	repos?: boolean
	registry?: Registry
}

export interface CleanResult {
	packagesRemoved: number
	reposRemoved: number
}

/** Check if a path belongs to or equals a repo checkout directory. */
function pathBelongsToRepo(path: string, repoPath: string): boolean {
	return path === repoPath || path.startsWith(repoPath + "/")
}

/**
 * Extract the base repo path. Uses a simple heuristic for packages
 * that don't have an explicit repo entry to match against.
 */
function extractRepoPath(fullPath: string, repoEntries: RepoEntry[]): string {
	// First try matching against known repo entries
	const match = repoEntries.find((r) => pathBelongsToRepo(fullPath, r.path))
	if (match) return match.path
	// Legacy fallback: assume repos/host/owner/repo (4 segments)
	const parts = fullPath.split("/")
	if (parts.length >= 4 && parts[0] === "repos") {
		return parts.slice(0, 4).join("/")
	}
	return fullPath
}

export async function cleanSources(options: CleanOptions): Promise<CleanResult> {
	const { cwd } = options
	const cleanPackages = options.packages || (!options.packages && !options.repos)
	const cleanRepos = options.repos || (!options.packages && !options.repos && !options.registry)

	const sourcesResult = await readSources(cwd)
	if (sourcesResult.isErr()) {
		return { packagesRemoved: 0, reposRemoved: 0 }
	}

	const sources = sourcesResult.unwrap()

	let remainingPackages: PackageEntry[] = [...sources.packages]
	let remainingRepos: RepoEntry[] = [...sources.repos]

	let packagesToRemove: PackageEntry[] = []
	let reposToRemove: RepoEntry[] = []

	if (cleanPackages) {
		if (options.registry) {
			packagesToRemove = sources.packages.filter((p) => p.registry === options.registry)
			remainingPackages = sources.packages.filter((p) => p.registry !== options.registry)
		} else {
			packagesToRemove = sources.packages
			remainingPackages = []
		}
	}

	if (cleanRepos) {
		reposToRemove = sources.repos
		remainingRepos = []
	}

	// Get unique repo paths from packages being removed
	const allRepos = sources.repos
	const packageRepoPaths = new Set(packagesToRemove.map((p) => extractRepoPath(p.path, allRepos)))

	// Get repo paths from repos being removed
	const repoRepoPaths = new Set(reposToRemove.map((r) => r.path))

	// Fix P5: Include BOTH remaining packages AND remaining repos when deciding
	// which checkout directories are still needed.
	const neededRepoPaths = new Set([
		...remainingPackages.map((p) => extractRepoPath(p.path, allRepos)),
		...remainingRepos.map((r) => r.path),
	])

	const allRepoPaths = new Set([...packageRepoPaths, ...repoRepoPaths])
	const docsDir = getDocsDir(cwd)

	for (const repoPath of allRepoPaths) {
		if (!neededRepoPaths.has(repoPath)) {
			const fullPath = `${docsDir}/${repoPath}`
			if (existsSync(fullPath)) {
				// oxlint-disable-next-line no-await-in-loop
				await rm(fullPath, { recursive: true, force: true })
			}
		}
	}

	// Clean up empty directories in repos/
	const reposDir = getReposDir(cwd)
	if (existsSync(reposDir)) {
		await cleanupEmptyDirs(reposDir)
	}

	// Update sources.json
	const totalRemoved = packagesToRemove.length + reposToRemove.length
	if (totalRemoved > 0) {
		await writeSources({ packages: remainingPackages, repos: remainingRepos }, cwd)
	}

	return {
		packagesRemoved: packagesToRemove.length,
		reposRemoved: reposToRemove.length,
	}
}

async function cleanupEmptyDirs(dir: string): Promise<boolean> {
	try {
		const entries = await readdir(dir, { withFileTypes: true })

		for (const entry of entries) {
			if (entry.isDirectory()) {
				// oxlint-disable-next-line no-await-in-loop
				await cleanupEmptyDirs(`${dir}/${entry.name}`)
			}
		}

		const remaining = await readdir(dir)
		if (remaining.length === 0) {
			await rmdir(dir)
			return true
		}
	} catch {
		// ignore
	}
	return false
}
