import { Result } from "better-result"
import { detectInputType, detectRegistry, hasExplicitRegistryPrefix } from "@/lib/input"
import { isRepoSpec, normalizeRepoDisplayName } from "@/lib/registries/repo"
import { readSources, mergeFetchResults, writeSources } from "@/lib/sources"
import { ensureGlobalGitignore } from "@/lib/gitignore"
import type { LibrarianError } from "@/lib/errors"
import { fetchPackage, fetchRepo, handleFileModifications } from "@/services/fetch.service"
import type { FetchedSource, Sources } from "@/lib/types"

// ── findEntry types ──────────────────────────────────────────────

export type MatchKind = "exact" | "fuzzy"

export interface FindEntryResult {
	entry: { name: string; path: string; version?: string; registry?: string }
	matchKind: MatchKind
}

// ── findEntry (moved from path.ts, enhanced with matchKind) ─────

export function findEntry(
	item: string,
	sources: {
		packages: Array<{ name: string; registry: string; path: string; version?: string }>
		repos: Array<{ name: string; path: string; version?: string }>
	},
): FindEntryResult | undefined {
	if (isRepoSpec(item)) {
		const normalized = normalizeRepoDisplayName(item)
		const repo = sources.repos.find((r) => r.name === normalized)
		if (repo) return { entry: repo, matchKind: "exact" }
	}

	const { registry, cleanSpec } = detectRegistry(item)
	const pkg = sources.packages.find((p) => p.name === cleanSpec && p.registry === registry)
	if (pkg) return { entry: pkg, matchKind: "exact" }

	if (!hasExplicitRegistryPrefix(item)) {
		const anyPkg = sources.packages.find((p) => p.name === cleanSpec)
		if (anyPkg) return { entry: anyPkg, matchKind: "exact" }
	}

	// Repo fuzzy matching in a single pass:
	// Priority: exact normalized > exact last segment > partial (contains)
	const normalized = normalizeRepoDisplayName(item)
	let segmentMatch: FindEntryResult | undefined
	let partialMatch: FindEntryResult | undefined

	for (const r of sources.repos) {
		if (normalized && r.name === normalized) return { entry: r, matchKind: "exact" }
		if (!segmentMatch) {
			const lastSlash = r.name.lastIndexOf("/")
			const segment = lastSlash === -1 ? r.name : r.name.slice(lastSlash + 1)
			if (segment === item) segmentMatch = { entry: r, matchKind: "fuzzy" }
		}
		if (!partialMatch && r.name.includes(item)) partialMatch = { entry: r, matchKind: "fuzzy" }
	}

	return segmentMatch ?? partialMatch
}

// ── resolve types ────────────────────────────────────────────────

export interface ResolveOptions {
	cwd: string
	force?: boolean
	allowModifications?: boolean
	onLog: (msg: string) => void
}

export interface ResolveResult {
	identifier: string
	version: string
	path: string
	registry?: string
	action: "cached" | "fetched"
	hint?: string
}

// ── resolveOne ───────────────────────────────────────────────────

export async function resolveOne(
	spec: string,
	opts: ResolveOptions,
): Promise<Result<ResolveResult, LibrarianError>> {
	await ensureGlobalGitignore()

	if (!opts.force) {
		const sourcesResult = await readSources(opts.cwd)
		if (sourcesResult.isOk()) {
			const sources = sourcesResult.unwrap()
			const found = findEntry(spec, sources)
			if (found) {
				const { entry, matchKind } = found
				return Result.ok({
					identifier: entry.name,
					version: entry.version ?? "unknown",
					path: entry.path,
					registry: (entry as { registry?: string }).registry,
					action: "cached",
					hint: matchKind === "fuzzy" ? `Did you mean: ${entry.name}?` : undefined,
				})
			}
		}
	}

	// Fetch from remote
	const inputType = detectInputType(spec)
	const fetchResult =
		inputType === "repo" ? await fetchRepo(spec, opts) : await fetchPackage(spec, opts)

	if (fetchResult.isErr()) return fetchResult as Result<never, LibrarianError>

	const source = fetchResult.unwrap()

	// Persist to sources.json
	const sourcesResult = await readSources(opts.cwd)
	if (sourcesResult.isOk()) {
		const merged = mergeFetchResults(sourcesResult.unwrap(), [source])
		await writeSources(merged, opts.cwd)
	}

	return Result.ok({
		identifier: source.identifier,
		version: source.version,
		path: source.path,
		registry: source.registry,
		action: "fetched",
	})
}

// ── resolveAll ───────────────────────────────────────────────────

export interface ResolveAllResult {
	succeeded: ResolveResult[]
	failed: Array<{ spec: string; error: LibrarianError }>
}

export async function resolveAll(specs: string[], opts: ResolveOptions): Promise<ResolveAllResult> {
	const succeeded: ResolveResult[] = []
	const failed: Array<{ spec: string; error: LibrarianError }> = []
	const fetched: FetchedSource[] = []

	await handleFileModifications(opts)
	await ensureGlobalGitignore()

	// Read sources once; we update it in-memory after each fetch for dedup
	let sources: Sources = { packages: [], repos: [] }
	const sourcesResult = await readSources(opts.cwd)
	if (sourcesResult.isOk()) {
		sources = sourcesResult.unwrap()
	}

	for (const spec of specs) {
		// Check cache (unless --force)
		if (!opts.force) {
			const found = findEntry(spec, sources)
			if (found) {
				const { entry, matchKind } = found
				succeeded.push({
					identifier: entry.name,
					version: entry.version ?? "unknown",
					path: entry.path,
					registry: (entry as { registry?: string }).registry,
					action: "cached",
					hint: matchKind === "fuzzy" ? `Did you mean: ${entry.name}?` : undefined,
				})
				continue
			}
		}

		// Fetch from remote
		const inputType = detectInputType(spec)
		// oxlint-disable-next-line no-await-in-loop
		const fetchResult =
			inputType === "repo" ? await fetchRepo(spec, opts) : await fetchPackage(spec, opts)

		if (fetchResult.isOk()) {
			const source = fetchResult.unwrap()
			fetched.push(source)
			// Update in-memory sources for dedup of subsequent specs
			sources = mergeFetchResults(sources, [source])
			succeeded.push({
				identifier: source.identifier,
				version: source.version,
				path: source.path,
				registry: source.registry,
				action: "fetched",
			})
		} else {
			failed.push({ spec, error: fetchResult.unwrapErr() })
		}
	}

	// Persist all fetched results at once
	if (fetched.length > 0) {
		// Re-read from disk to avoid overwriting concurrent changes,
		// then merge our fetched results
		const freshResult = await readSources(opts.cwd)
		if (freshResult.isOk()) {
			const merged = mergeFetchResults(freshResult.unwrap(), fetched)
			await writeSources(merged, opts.cwd)
		}
	}

	return { succeeded, failed }
}
