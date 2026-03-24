import { defineCommand, option } from "@bunli/core"
import { z } from "zod"
import { join } from "node:path"
import { listAll } from "../services/list.service"
import { fetchAndPersist } from "../services/fetch.service"
import { detectRegistry, hasExplicitRegistryPrefix } from "../lib/input"
import { isRepoSpec, normalizeRepoDisplayName } from "../lib/registries/repo"
import { getDocsDir } from "../lib/paths"
import { createSpinner } from "../lib/spinner"

export default defineCommand({
	name: "path",
	description:
		"Print the absolute path for a fetched source (fetches if missing with --install=true)",
	options: {
		install: option(z.coerce.boolean().default(true), {
			description:
				"Fetch the source if not already present (default: true, use --install=false to disable)",
			short: "i",
		}),
	},
	handler: async ({ flags, positional }) => {
		if (positional.length === 0) {
			console.log("Usage: librarian path <package-or-repo>")
			return
		}

		const cwd = process.cwd()
		const docsDir = getDocsDir(cwd)

		for (const item of positional) {
			// oxlint-disable-next-line no-await-in-loop
			const sources = await listAll(cwd)
			const entry = findEntry(item, sources)

			if (entry) {
				console.log(join(docsDir, entry.path))
				continue
			}

			if (!flags.install) {
				console.error(`Not found: ${item}`)
				process.exitCode = 1
				continue
			}

			// Auto-fetch and persist to sources.json, then print path
			const spin = createSpinner()
			// oxlint-disable-next-line no-await-in-loop
			const result = await fetchAndPersist(item, { cwd, onLog: (msg) => spin.start(msg) })

			result.match({
				ok: (source) => {
					spin.stop()
					console.log(join(docsDir, source.path))
				},
				err: (error) => {
					spin.fail(error.message)
					process.exitCode = 1
				},
			})
		}
	},
})

export function findEntry(
	item: string,
	sources: {
		packages: Array<{ name: string; registry: string; path: string }>
		repos: Array<{ name: string; path: string }>
	},
): { name: string; path: string } | undefined {
	if (isRepoSpec(item)) {
		const normalized = normalizeRepoDisplayName(item)
		const repo = sources.repos.find((r) => r.name === normalized)
		if (repo) return repo
	}

	const { registry, cleanSpec } = detectRegistry(item)
	const pkg = sources.packages.find((p) => p.name === cleanSpec && p.registry === registry)
	if (pkg) return pkg

	if (!hasExplicitRegistryPrefix(item)) {
		const anyPkg = sources.packages.find((p) => p.name === cleanSpec)
		if (anyPkg) return anyPkg
	}

	// Repo fuzzy matching in a single pass:
	// Priority: exact normalized > exact last segment > partial (contains)
	const normalized = normalizeRepoDisplayName(item)
	let segmentMatch: { name: string; path: string } | undefined
	let partialMatch: { name: string; path: string } | undefined

	for (const r of sources.repos) {
		if (normalized && r.name === normalized) return r
		if (!segmentMatch) {
			const lastSlash = r.name.lastIndexOf("/")
			const segment = lastSlash === -1 ? r.name : r.name.slice(lastSlash + 1)
			if (segment === item) segmentMatch = r
		}
		if (!partialMatch && r.name.includes(item)) partialMatch = r
	}

	return segmentMatch ?? partialMatch
}
