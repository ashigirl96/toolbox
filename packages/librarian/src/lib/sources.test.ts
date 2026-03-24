import { describe, expect, test } from "bun:test"
import { mergeFetchResults, removePackageFromSources, removeRepoFromSources } from "./sources"
import type { Sources, FetchedSource } from "./types"

function emptySources(): Sources {
	return { packages: [], repos: [] }
}

describe("mergeFetchResults", () => {
	test("adds new package entry", () => {
		const sources = emptySources()
		const results: FetchedSource[] = [
			{
				identifier: "lodash",
				version: "4.17.21",
				path: "repos/github.com/lodash/lodash",
				registry: "npm",
			},
		]

		const merged = mergeFetchResults(sources, results)

		expect(merged.packages).toHaveLength(1)
		expect(merged.packages[0]!.name).toBe("lodash")
		expect(merged.packages[0]!.version).toBe("4.17.21")
		expect(merged.packages[0]!.registry).toBe("npm")
	})

	test("updates existing package entry by name+registry", () => {
		const sources: Sources = {
			packages: [
				{
					name: "lodash",
					version: "4.17.20",
					registry: "npm",
					path: "repos/github.com/lodash/lodash",
					fetchedAt: "old",
				},
			],
			repos: [],
		}
		const results: FetchedSource[] = [
			{
				identifier: "lodash",
				version: "4.17.21",
				path: "repos/github.com/lodash/lodash",
				registry: "npm",
			},
		]

		const merged = mergeFetchResults(sources, results)

		expect(merged.packages).toHaveLength(1)
		expect(merged.packages[0]!.version).toBe("4.17.21")
	})

	test("adds new repo entry", () => {
		const sources = emptySources()
		const results: FetchedSource[] = [
			{ identifier: "github.com/vercel/ai", version: "main", path: "repos/github.com/vercel/ai" },
		]

		const merged = mergeFetchResults(sources, results)

		expect(merged.repos).toHaveLength(1)
		expect(merged.repos[0]!.name).toBe("github.com/vercel/ai")
	})

	test("updates existing repo entry by name", () => {
		const sources: Sources = {
			packages: [],
			repos: [
				{
					name: "github.com/vercel/ai",
					version: "v3.0",
					path: "repos/github.com/vercel/ai",
					fetchedAt: "old",
				},
			],
		}
		const results: FetchedSource[] = [
			{ identifier: "github.com/vercel/ai", version: "v4.0", path: "repos/github.com/vercel/ai" },
		]

		const merged = mergeFetchResults(sources, results)

		expect(merged.repos).toHaveLength(1)
		expect(merged.repos[0]!.version).toBe("v4.0")
	})

	test("P4: syncs repo version when package shares same checkout directory", () => {
		const sources: Sources = {
			packages: [],
			repos: [
				{
					name: "github.com/vercel/ai",
					version: "v3.0",
					path: "repos/github.com/vercel/ai",
					fetchedAt: "old",
				},
			],
		}
		const results: FetchedSource[] = [
			{
				identifier: "ai",
				version: "4.0.0",
				path: "repos/github.com/vercel/ai/packages/ai",
				registry: "npm",
			},
		]

		const merged = mergeFetchResults(sources, results)

		expect(merged.repos[0]!.version).toBe("4.0.0")
	})

	test("P4: syncs package versions when repo shares same checkout directory", () => {
		const sources: Sources = {
			packages: [
				{
					name: "ai",
					version: "3.0.0",
					registry: "npm",
					path: "repos/github.com/vercel/ai/packages/ai",
					fetchedAt: "old",
				},
			],
			repos: [],
		}
		const results: FetchedSource[] = [
			{ identifier: "github.com/vercel/ai", version: "4.0.0", path: "repos/github.com/vercel/ai" },
		]

		const merged = mergeFetchResults(sources, results)

		expect(merged.packages[0]!.version).toBe("4.0.0")
	})
})

describe("removePackageFromSources", () => {
	test("removes matching package by name and registry", () => {
		const sources: Sources = {
			packages: [
				{
					name: "lodash",
					version: "4.17.21",
					registry: "npm",
					path: "repos/github.com/lodash/lodash",
					fetchedAt: "now",
				},
				{
					name: "requests",
					version: "2.31.0",
					registry: "pypi",
					path: "repos/github.com/psf/requests",
					fetchedAt: "now",
				},
			],
			repos: [],
		}

		const result = removePackageFromSources(sources, "lodash", "npm")

		expect(result.packages).toHaveLength(1)
		expect(result.packages[0]!.name).toBe("requests")
	})

	test("does not remove package with different registry", () => {
		const sources: Sources = {
			packages: [
				{ name: "requests", version: "2.31.0", registry: "pypi", path: "p", fetchedAt: "now" },
			],
			repos: [],
		}

		const result = removePackageFromSources(sources, "requests", "npm")

		expect(result.packages).toHaveLength(1)
	})

	test("preserves repos when removing a package", () => {
		const sources: Sources = {
			packages: [
				{ name: "lodash", version: "4.17.21", registry: "npm", path: "p", fetchedAt: "now" },
			],
			repos: [{ name: "github.com/vercel/ai", version: "main", path: "r", fetchedAt: "now" }],
		}

		const result = removePackageFromSources(sources, "lodash", "npm")

		expect(result.packages).toHaveLength(0)
		expect(result.repos).toHaveLength(1)
	})
})

describe("removeRepoFromSources", () => {
	test("removes matching repo by display name", () => {
		const sources: Sources = {
			packages: [],
			repos: [
				{ name: "github.com/vercel/ai", version: "main", path: "r", fetchedAt: "now" },
				{ name: "github.com/lodash/lodash", version: "main", path: "r2", fetchedAt: "now" },
			],
		}

		const result = removeRepoFromSources(sources, "github.com/vercel/ai")

		expect(result.repos).toHaveLength(1)
		expect(result.repos[0]!.name).toBe("github.com/lodash/lodash")
	})

	test("preserves packages when removing a repo", () => {
		const sources: Sources = {
			packages: [
				{ name: "lodash", version: "4.17.21", registry: "npm", path: "p", fetchedAt: "now" },
			],
			repos: [{ name: "github.com/vercel/ai", version: "main", path: "r", fetchedAt: "now" }],
		}

		const result = removeRepoFromSources(sources, "github.com/vercel/ai")

		expect(result.repos).toHaveLength(0)
		expect(result.packages).toHaveLength(1)
	})
})
