import { describe, expect, test } from "bun:test"
import { normalizeRepoDisplayName } from "../lib/registries/repo"
import type { Sources } from "../lib/types"

/**
 * Tests the removeRepoItem normalization logic.
 * We test the normalization lookup pattern directly since removeRepoItem is private.
 */
describe("remove service: repo spec normalization for lookup", () => {
	const sources: Sources = {
		packages: [],
		repos: [
			{
				name: "github.com/vercel/ai",
				version: "main",
				path: "repos/github.com/vercel/ai",
				fetchedAt: "2026-01-01T00:00:00Z",
			},
			{
				name: "gitlab.com/group/repo",
				version: "main",
				path: "repos/gitlab.com/group/repo",
				fetchedAt: "2026-01-01T00:00:00Z",
			},
		],
	}

	function findRepoEntry(item: string) {
		const displayName = normalizeRepoDisplayName(item) ?? item
		return sources.repos.find((r) => r.name === displayName)
	}

	test("bare owner/repo finds github.com entry", () => {
		expect(findRepoEntry("vercel/ai")).toBeDefined()
	})

	test("owner/repo@ref finds entry (ref stripped)", () => {
		expect(findRepoEntry("vercel/ai@main")).toBeDefined()
		expect(findRepoEntry("vercel/ai@v3.0.0")).toBeDefined()
	})

	test("github: prefix finds entry", () => {
		expect(findRepoEntry("github:vercel/ai")).toBeDefined()
	})

	test("gitlab: prefix finds gitlab entry", () => {
		expect(findRepoEntry("gitlab:group/repo")).toBeDefined()
	})

	test("full URL finds entry", () => {
		expect(findRepoEntry("https://github.com/vercel/ai")).toBeDefined()
	})

	test("non-existent spec returns undefined", () => {
		expect(findRepoEntry("unknown/nonexistent")).toBeUndefined()
	})
})
