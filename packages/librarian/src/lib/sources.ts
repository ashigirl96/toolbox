import { readFile, writeFile, rm } from "node:fs/promises"
import { existsSync } from "node:fs"
import { Result } from "better-result"
import { getDocsDir, getSourcesPath } from "./paths"
import type { Sources, PackageEntry, RepoEntry, FetchedSource, Registry } from "./types"

export function readSources(cwd: string): Promise<Result<Sources, Error>> {
	return Result.tryPromise({
		try: async () => {
			const sourcesPath = getSourcesPath(cwd)
			if (!existsSync(sourcesPath)) {
				return { packages: [], repos: [] }
			}
			const content = await readFile(sourcesPath, "utf-8")
			const data = JSON.parse(content) as Partial<Sources>
			return {
				packages: data.packages ?? [],
				repos: data.repos ?? [],
				updatedAt: data.updatedAt,
			}
		},
		catch: (e) => new Error(`Failed to read sources: ${e}`),
	})
}

export function writeSources(sources: Sources, cwd: string): Promise<Result<void, Error>> {
	return Result.tryPromise({
		try: async () => {
			const docsDir = getDocsDir(cwd)
			const { mkdir } = await import("node:fs/promises")
			if (!existsSync(docsDir)) {
				await mkdir(docsDir, { recursive: true })
			}

			const sourcesPath = getSourcesPath(cwd)

			if (sources.packages.length === 0 && sources.repos.length === 0) {
				if (existsSync(sourcesPath)) {
					await rm(sourcesPath, { force: true })
				}
				return
			}

			const output: Sources = { updatedAt: new Date().toISOString() } as Sources
			if (sources.packages.length > 0) {
				output.packages = sources.packages
			}
			if (sources.repos.length > 0) {
				output.repos = sources.repos
			}

			await writeFile(sourcesPath, JSON.stringify(output, null, 2) + "\n", "utf-8")
		},
		catch: (e) => new Error(`Failed to write sources: ${e}`),
	})
}

/**
 * Extract the base repo path (repos/host/owner[/subgroup...]/repo) from a full path
 * that may include monorepo subdirectories.
 * Uses repoBasePath when available (set at fetch time), falling back to heuristic.
 */
function extractRepoPath(fullPath: string, repoBasePath?: string): string {
	if (repoBasePath) return repoBasePath
	// Legacy fallback: assume repos/host/owner/repo (4 segments)
	const parts = fullPath.split("/")
	if (parts.length >= 4 && parts[0] === "repos") {
		return parts.slice(0, 4).join("/")
	}
	return fullPath
}

export function mergeFetchResults(existing: Sources, results: FetchedSource[]): Sources {
	const now = new Date().toISOString()

	for (const result of results) {
		const baseRepoPath = extractRepoPath(result.path, result.repoBasePath)

		if (result.registry) {
			const idx = existing.packages.findIndex(
				(p) => p.name === result.identifier && p.registry === result.registry,
			)
			const entry: PackageEntry = {
				name: result.identifier,
				version: result.version,
				registry: result.registry,
				path: result.path,
				fetchedAt: now,
			}

			if (idx >= 0) {
				existing.packages[idx] = entry
			} else {
				existing.packages.push(entry)
			}

			// Fix P4: If a repo entry shares the same checkout directory,
			// update its version so it reflects what is actually on disk.
			for (const repo of existing.repos) {
				if (repo.path === baseRepoPath) {
					repo.version = result.version
					repo.fetchedAt = now
				}
			}
		} else {
			const idx = existing.repos.findIndex((r) => r.name === result.identifier)
			const entry: RepoEntry = {
				name: result.identifier,
				version: result.version,
				path: result.path,
				fetchedAt: now,
			}

			if (idx >= 0) {
				existing.repos[idx] = entry
			} else {
				existing.repos.push(entry)
			}

			// Fix P4: If package entries share the same checkout directory,
			// update their versions so they reflect what is actually on disk.
			for (const pkg of existing.packages) {
				if (extractRepoPath(pkg.path) === baseRepoPath) {
					pkg.version = result.version
					pkg.fetchedAt = now
				}
			}
		}
	}

	return existing
}

export function removePackageFromSources(
	sources: Sources,
	name: string,
	registry: Registry,
): Sources {
	return {
		...sources,
		packages: sources.packages.filter((p) => !(p.name === name && p.registry === registry)),
	}
}

export function removeRepoFromSources(sources: Sources, displayName: string): Sources {
	return {
		...sources,
		repos: sources.repos.filter((r) => r.name !== displayName),
	}
}
