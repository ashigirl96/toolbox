import { describe, expect, test } from "bun:test"
import { normalizeRepoDisplayName, parseRepoSpec, displayNameToSpec } from "./repo"

describe("normalizeRepoDisplayName", () => {
	test("bare owner/repo defaults to github.com", () => {
		expect(normalizeRepoDisplayName("vercel/ai")).toBe("github.com/vercel/ai")
	})

	test("owner/repo@ref strips the ref", () => {
		expect(normalizeRepoDisplayName("vercel/ai@main")).toBe("github.com/vercel/ai")
		expect(normalizeRepoDisplayName("vercel/ai@v3.0.0")).toBe("github.com/vercel/ai")
	})

	test("owner/repo@feature/branch strips the ref with slash", () => {
		expect(normalizeRepoDisplayName("owner/repo@feature/branch")).toBe("github.com/owner/repo")
	})

	test("owner/repo#ref strips the ref", () => {
		expect(normalizeRepoDisplayName("vercel/ai#canary")).toBe("github.com/vercel/ai")
	})

	test("github: prefix resolves to github.com", () => {
		expect(normalizeRepoDisplayName("github:vercel/ai")).toBe("github.com/vercel/ai")
	})

	test("gitlab: prefix resolves to gitlab.com", () => {
		expect(normalizeRepoDisplayName("gitlab:group/repo")).toBe("gitlab.com/group/repo")
	})

	test("bitbucket: prefix resolves to bitbucket.org", () => {
		expect(normalizeRepoDisplayName("bitbucket:team/repo")).toBe("bitbucket.org/team/repo")
	})

	test("full GitHub URL", () => {
		expect(normalizeRepoDisplayName("https://github.com/vercel/ai")).toBe("github.com/vercel/ai")
	})

	test("full GitHub URL with .git suffix", () => {
		expect(normalizeRepoDisplayName("https://github.com/vercel/ai.git")).toBe(
			"github.com/vercel/ai",
		)
	})

	test("full GitHub URL with tree/branch", () => {
		expect(normalizeRepoDisplayName("https://github.com/vercel/ai/tree/main")).toBe(
			"github.com/vercel/ai",
		)
	})

	test("full GitLab URL", () => {
		expect(normalizeRepoDisplayName("https://gitlab.com/group/repo")).toBe("gitlab.com/group/repo")
	})

	test("host/owner/repo format", () => {
		expect(normalizeRepoDisplayName("github.com/vercel/ai")).toBe("github.com/vercel/ai")
		expect(normalizeRepoDisplayName("gitlab.com/group/repo")).toBe("gitlab.com/group/repo")
	})

	test("returns null for non-repo specs", () => {
		expect(normalizeRepoDisplayName("@types/node")).toBeNull()
		expect(normalizeRepoDisplayName("react")).toBeNull()
		expect(normalizeRepoDisplayName("npm:lodash")).toBeNull()
	})

	test("returns null for invalid input", () => {
		expect(normalizeRepoDisplayName("")).toBeNull()
	})

	test("GitLab subgroup URL", () => {
		expect(normalizeRepoDisplayName("https://gitlab.com/group/subgroup/repo")).toBe(
			"gitlab.com/group/subgroup/repo",
		)
	})

	test("gitlab: prefix with subgroup", () => {
		expect(normalizeRepoDisplayName("gitlab:group/subgroup/repo")).toBe(
			"gitlab.com/group/subgroup/repo",
		)
	})

	test("gitlab.com host prefix with subgroup", () => {
		expect(normalizeRepoDisplayName("gitlab.com/group/subgroup/repo")).toBe(
			"gitlab.com/group/subgroup/repo",
		)
	})

	test("bare group/subgroup/repo without prefix returns null", () => {
		expect(normalizeRepoDisplayName("a/b/c")).toBeNull()
	})
})

describe("parseRepoSpec", () => {
	test("owner/repo@ref parses ref correctly", () => {
		const result = parseRepoSpec("vercel/ai@main")
		expect(result).toEqual({ host: "github.com", owner: "vercel", repo: "ai", ref: "main" })
	})

	test("github: prefix with ref", () => {
		const result = parseRepoSpec("github:vercel/ai@v3.0")
		expect(result).toEqual({ host: "github.com", owner: "vercel", repo: "ai", ref: "v3.0" })
	})

	// Bug 2: ref with slash (e.g. feature/foo)
	test("owner/repo@feature/foo parses ref with slash", () => {
		const result = parseRepoSpec("owner/repo@feature/foo")
		expect(result).toEqual({
			host: "github.com",
			owner: "owner",
			repo: "repo",
			ref: "feature/foo",
		})
	})

	// Bug 5: GitLab subgroups
	test("GitLab subgroup URL", () => {
		const result = parseRepoSpec("https://gitlab.com/group/subgroup/repo")
		expect(result).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
			ref: undefined,
		})
	})

	test("gitlab: prefix with subgroup", () => {
		const result = parseRepoSpec("gitlab:group/subgroup/repo")
		expect(result).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
			ref: undefined,
		})
	})

	test("gitlab: prefix with subgroup and ref", () => {
		const result = parseRepoSpec("gitlab:group/subgroup/repo@main")
		expect(result).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
			ref: "main",
		})
	})

	test("gitlab.com host prefix with subgroup", () => {
		const result = parseRepoSpec("gitlab.com/group/subgroup/repo")
		expect(result).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
			ref: undefined,
		})
	})

	test("bare group/subgroup/repo without prefix returns null", () => {
		expect(parseRepoSpec("group/subgroup/repo")).toBeNull()
	})

	test("GitLab URL with /-/ separator", () => {
		const result = parseRepoSpec("https://gitlab.com/group/subgroup/-/repo")
		expect(result).not.toBeNull()
	})

	test("GitLab URL with tree/branch for subgroup", () => {
		const result = parseRepoSpec("https://gitlab.com/group/subgroup/repo/tree/main")
		expect(result).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
			ref: "main",
		})
	})
})

describe("displayNameToSpec", () => {
	test("standard host/owner/repo", () => {
		expect(displayNameToSpec("github.com/vercel/ai")).toEqual({
			host: "github.com",
			owner: "vercel",
			repo: "ai",
		})
	})

	test("subgroup display name", () => {
		expect(displayNameToSpec("gitlab.com/group/subgroup/repo")).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
		})
	})

	test("too few parts returns null", () => {
		expect(displayNameToSpec("github.com/repo")).toBeNull()
	})
})
