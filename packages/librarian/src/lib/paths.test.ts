import { describe, expect, test } from "bun:test"
import {
	getDocsDir,
	getReposDir,
	getSourcesPath,
	getSettingsPath,
	getRepoPath,
	getRepoRelativePath,
	parseRepoUrl,
	getRepoDisplayName,
} from "./paths"

describe("path utilities", () => {
	const cwd = "/project"

	test("getDocsDir returns docs/ under cwd", () => {
		expect(getDocsDir(cwd)).toBe("/project/docs")
	})

	test("getReposDir returns docs/repos/ under cwd", () => {
		expect(getReposDir(cwd)).toBe("/project/docs/repos")
	})

	test("getSourcesPath returns docs/sources.json", () => {
		expect(getSourcesPath(cwd)).toBe("/project/docs/sources.json")
	})

	test("getSettingsPath returns docs/settings.json", () => {
		expect(getSettingsPath(cwd)).toBe("/project/docs/settings.json")
	})

	test("getRepoPath returns full path for display name", () => {
		expect(getRepoPath("github.com/vercel/ai", cwd)).toBe(
			"/project/docs/repos/github.com/vercel/ai",
		)
	})

	test("getRepoRelativePath returns repos/<displayName>", () => {
		expect(getRepoRelativePath("github.com/vercel/ai")).toBe("repos/github.com/vercel/ai")
	})
})

describe("parseRepoUrl", () => {
	test("parses HTTPS GitHub URL", () => {
		expect(parseRepoUrl("https://github.com/vercel/ai")).toEqual({
			host: "github.com",
			owner: "vercel",
			repo: "ai",
		})
	})

	test("parses HTTPS URL with .git suffix", () => {
		expect(parseRepoUrl("https://github.com/vercel/ai.git")).toEqual({
			host: "github.com",
			owner: "vercel",
			repo: "ai",
		})
	})

	test("parses SSH URL", () => {
		expect(parseRepoUrl("git@github.com:vercel/ai.git")).toEqual({
			host: "github.com",
			owner: "vercel",
			repo: "ai",
		})
	})

	test("parses SSH URL without .git suffix", () => {
		expect(parseRepoUrl("git@gitlab.com:group/repo")).toEqual({
			host: "gitlab.com",
			owner: "group",
			repo: "repo",
		})
	})

	test("parses HTTP URL", () => {
		expect(parseRepoUrl("http://github.com/owner/repo")).toEqual({
			host: "github.com",
			owner: "owner",
			repo: "repo",
		})
	})

	test("returns null for invalid URL", () => {
		expect(parseRepoUrl("not-a-url")).toBeNull()
		expect(parseRepoUrl("")).toBeNull()
	})

	test("parses GitLab subgroup HTTPS URL", () => {
		expect(parseRepoUrl("https://gitlab.com/group/subgroup/repo")).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
		})
	})

	test("parses GitLab subgroup SSH URL", () => {
		expect(parseRepoUrl("git@gitlab.com:group/subgroup/repo")).toEqual({
			host: "gitlab.com",
			owner: "group/subgroup",
			repo: "repo",
		})
	})
})

describe("getRepoDisplayName", () => {
	test("returns host/owner/repo for HTTPS URL", () => {
		expect(getRepoDisplayName("https://github.com/vercel/ai")).toBe("github.com/vercel/ai")
	})

	test("returns host/owner/repo for SSH URL", () => {
		expect(getRepoDisplayName("git@github.com:vercel/ai.git")).toBe("github.com/vercel/ai")
	})

	test("returns null for invalid URL", () => {
		expect(getRepoDisplayName("not-a-url")).toBeNull()
	})
})
