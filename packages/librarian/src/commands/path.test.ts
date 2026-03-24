import { describe, expect, test } from "bun:test"
import { normalizeRepoDisplayName } from "../lib/registries/repo"
import { detectRegistry, hasExplicitRegistryPrefix } from "../lib/input"
import { findEntry } from "./path"

/**
 * Tests the findEntry normalization logic used by the path command.
 * We test the normalization function directly since findEntry is a private function.
 */
describe("path command: repo spec normalization for lookup", () => {
	const storedRepos = [
		{ name: "github.com/vercel/ai", path: "repos/github.com/vercel/ai" },
		{ name: "gitlab.com/group/repo", path: "repos/gitlab.com/group/repo" },
	]

	function findRepo(item: string) {
		const normalized = normalizeRepoDisplayName(item)
		return storedRepos.find((r) => r.name === normalized)
	}

	test("bare owner/repo matches stored github.com entry", () => {
		expect(findRepo("vercel/ai")).toBeDefined()
		expect(findRepo("vercel/ai")?.name).toBe("github.com/vercel/ai")
	})

	test("owner/repo@ref matches stored entry (ref stripped)", () => {
		expect(findRepo("vercel/ai@main")).toBeDefined()
		expect(findRepo("vercel/ai@v3.0.0")).toBeDefined()
	})

	test("github: prefix matches stored entry", () => {
		expect(findRepo("github:vercel/ai")).toBeDefined()
	})

	test("full URL matches stored entry", () => {
		expect(findRepo("https://github.com/vercel/ai")).toBeDefined()
	})

	test("gitlab: prefix matches stored gitlab entry", () => {
		expect(findRepo("gitlab:group/repo")).toBeDefined()
	})

	test("non-existent repo returns undefined", () => {
		expect(findRepo("unknown/repo")).toBeUndefined()
	})
})

describe("path command: registry prefix fallback", () => {
	const packages = [{ name: "requests", registry: "npm", path: "repos/github.com/npm/requests" }]

	function findEntry(item: string) {
		const { registry, cleanSpec } = detectRegistry(item)
		const pkg = packages.find((p) => p.name === cleanSpec && p.registry === registry)
		if (pkg) return pkg

		// Bug 3 fix: only fall back when no explicit prefix
		if (!hasExplicitRegistryPrefix(item)) {
			return packages.find((p) => p.name === cleanSpec)
		}
	}

	test("pypi:requests does NOT match npm requests", () => {
		expect(findEntry("pypi:requests")).toBeUndefined()
	})

	test("bare requests matches npm requests (fallback allowed)", () => {
		expect(findEntry("requests")).toBeDefined()
		expect(findEntry("requests")?.registry).toBe("npm")
	})
})

describe("path command: fuzzy repo name matching", () => {
	const sources = {
		packages: [] as Array<{ name: string; registry: string; path: string }>,
		repos: [
			{ name: "github.com/garrytan/gstack", path: "repos/github.com/garrytan/gstack" },
			{ name: "github.com/vercel/ai", path: "repos/github.com/vercel/ai" },
			{ name: "github.com/actionbook/actionbook", path: "repos/github.com/actionbook/actionbook" },
		],
	}

	test("bare repo name 'gstack' matches by exact segment", () => {
		const result = findEntry("gstack", sources)
		expect(result).toBeDefined()
		expect(result?.name).toBe("github.com/garrytan/gstack")
	})

	test("partial match 'action' matches actionbook repo", () => {
		const result = findEntry("action", sources)
		expect(result).toBeDefined()
		expect(result?.name).toBe("github.com/actionbook/actionbook")
	})

	test("exact segment match takes priority over partial match", () => {
		// ai-tools comes first in the array, but "ai" should match vercel/ai by exact segment
		const sourcesWithAmbiguity = {
			packages: [] as Array<{ name: string; registry: string; path: string }>,
			repos: [
				{ name: "github.com/org/ai-tools", path: "repos/github.com/org/ai-tools" },
				{ name: "github.com/vercel/ai", path: "repos/github.com/vercel/ai" },
			],
		}
		const result = findEntry("ai", sourcesWithAmbiguity)
		expect(result?.name).toBe("github.com/vercel/ai")
	})

	test("full owner/repo still uses exact normalization (not fuzzy)", () => {
		const result = findEntry("garrytan/gstack", sources)
		expect(result).toBeDefined()
		expect(result?.name).toBe("github.com/garrytan/gstack")
	})

	test("non-matching name returns undefined", () => {
		expect(findEntry("nonexistent", sources)).toBeUndefined()
	})
})
