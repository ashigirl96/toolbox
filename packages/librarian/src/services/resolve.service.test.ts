import { describe, expect, test } from "bun:test"
import { findEntry } from "./resolve.service"

describe("findEntry: repo spec normalization for lookup", () => {
	const sources = {
		packages: [] as Array<{ name: string; registry: string; path: string; version?: string }>,
		repos: [
			{ name: "github.com/vercel/ai", path: "repos/github.com/vercel/ai", version: "v3.0.0" },
			{ name: "gitlab.com/group/repo", path: "repos/gitlab.com/group/repo", version: "main" },
		],
	}

	test("bare owner/repo matches stored github.com entry (exact)", () => {
		const result = findEntry("vercel/ai", sources)
		expect(result).toBeDefined()
		expect(result?.entry.name).toBe("github.com/vercel/ai")
		expect(result?.matchKind).toBe("exact")
	})

	test("owner/repo@ref matches stored entry (ref stripped, exact)", () => {
		const result = findEntry("vercel/ai@main", sources)
		expect(result).toBeDefined()
		expect(result?.matchKind).toBe("exact")
	})

	test("github: prefix matches stored entry (exact)", () => {
		const result = findEntry("github:vercel/ai", sources)
		expect(result).toBeDefined()
		expect(result?.matchKind).toBe("exact")
	})

	test("full URL matches stored entry (exact)", () => {
		const result = findEntry("https://github.com/vercel/ai", sources)
		expect(result).toBeDefined()
		expect(result?.matchKind).toBe("exact")
	})

	test("gitlab: prefix matches stored gitlab entry (exact)", () => {
		const result = findEntry("gitlab:group/repo", sources)
		expect(result).toBeDefined()
		expect(result?.matchKind).toBe("exact")
	})

	test("non-existent repo returns undefined", () => {
		expect(findEntry("unknown/repo", sources)).toBeUndefined()
	})
})

describe("findEntry: registry prefix fallback", () => {
	const sources = {
		packages: [
			{
				name: "requests",
				registry: "npm",
				path: "repos/github.com/npm/requests",
				version: "1.0.0",
			},
		],
		repos: [] as Array<{ name: string; path: string; version?: string }>,
	}

	test("pypi:requests does NOT match npm requests", () => {
		expect(findEntry("pypi:requests", sources)).toBeUndefined()
	})

	test("bare requests matches npm requests (fallback, exact)", () => {
		const result = findEntry("requests", sources)
		expect(result).toBeDefined()
		expect(result?.entry.registry).toBe("npm")
		expect(result?.matchKind).toBe("exact")
	})
})

describe("findEntry: fuzzy repo name matching", () => {
	const sources = {
		packages: [] as Array<{ name: string; registry: string; path: string; version?: string }>,
		repos: [
			{
				name: "github.com/garrytan/gstack",
				path: "repos/github.com/garrytan/gstack",
				version: "main",
			},
			{ name: "github.com/vercel/ai", path: "repos/github.com/vercel/ai", version: "v3.0.0" },
			{
				name: "github.com/actionbook/actionbook",
				path: "repos/github.com/actionbook/actionbook",
				version: "main",
			},
		],
	}

	test("bare repo name 'gstack' matches by exact segment (fuzzy)", () => {
		const result = findEntry("gstack", sources)
		expect(result).toBeDefined()
		expect(result?.entry.name).toBe("github.com/garrytan/gstack")
		expect(result?.matchKind).toBe("fuzzy")
	})

	test("partial match 'action' matches actionbook repo (fuzzy)", () => {
		const result = findEntry("action", sources)
		expect(result).toBeDefined()
		expect(result?.entry.name).toBe("github.com/actionbook/actionbook")
		expect(result?.matchKind).toBe("fuzzy")
	})

	test("exact segment match takes priority over partial match", () => {
		const sourcesWithAmbiguity = {
			packages: [] as Array<{ name: string; registry: string; path: string; version?: string }>,
			repos: [
				{ name: "github.com/org/ai-tools", path: "repos/github.com/org/ai-tools", version: "main" },
				{ name: "github.com/vercel/ai", path: "repos/github.com/vercel/ai", version: "v3.0.0" },
			],
		}
		const result = findEntry("ai", sourcesWithAmbiguity)
		expect(result?.entry.name).toBe("github.com/vercel/ai")
		expect(result?.matchKind).toBe("fuzzy")
	})

	test("full owner/repo still uses exact normalization (not fuzzy)", () => {
		const result = findEntry("garrytan/gstack", sources)
		expect(result).toBeDefined()
		expect(result?.entry.name).toBe("github.com/garrytan/gstack")
		expect(result?.matchKind).toBe("exact")
	})

	test("non-matching name returns undefined", () => {
		expect(findEntry("nonexistent", sources)).toBeUndefined()
	})
})
