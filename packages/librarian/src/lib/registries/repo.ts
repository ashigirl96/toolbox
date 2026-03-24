import { Result } from "better-result"
import { RepoNotFoundError, RateLimitError, RegistryFetchError } from "@/lib/errors"
import type { RepoSpec, ResolvedRepo } from "@/lib/types"

const SUPPORTED_HOSTS = ["github.com", "gitlab.com", "bitbucket.org"]
const DEFAULT_HOST = "github.com"

export function parseRepoSpec(spec: string): RepoSpec | null {
	let input = spec.trim()
	let ref: string | undefined
	let host: string = DEFAULT_HOST
	let hasPrefix = false

	if (input.startsWith("github:")) {
		host = "github.com"
		input = input.slice(7)
		hasPrefix = true
	} else if (input.startsWith("gitlab:")) {
		host = "gitlab.com"
		input = input.slice(7)
		hasPrefix = true
	} else if (input.startsWith("bitbucket:")) {
		host = "bitbucket.org"
		input = input.slice(10)
		hasPrefix = true
	} else if (/^https?:\/\//.test(input)) {
		try {
			const url = new URL(input)
			host = url.hostname
			// GitLab uses /-/ as a namespace separator — normalize it away
			const rawPath = url.pathname.slice(1).replace("/-/", "/")
			const pathParts = rawPath.split("/").filter(Boolean)

			if (pathParts.length < 2) return null

			// Look for tree/blob marker to extract ref
			const refMarkerIdx = pathParts.findIndex((p, i) => i >= 2 && (p === "tree" || p === "blob"))
			if (refMarkerIdx >= 0 && refMarkerIdx < pathParts.length - 1) {
				ref = pathParts[refMarkerIdx + 1]
				const repoParts = pathParts.slice(0, refMarkerIdx)
				let repo = repoParts.at(-1)!
				if (repo.endsWith(".git")) repo = repo.slice(0, -4)
				const owner = repoParts.slice(0, -1).join("/")
				return { host, owner, repo, ref }
			}

			// No tree/blob: last part is repo, rest is owner
			let repo = pathParts.at(-1)!
			if (repo.endsWith(".git")) repo = repo.slice(0, -4)
			const owner = pathParts.slice(0, -1).join("/")
			return { host, owner, repo, ref }
		} catch {
			return null
		}
	} else if (SUPPORTED_HOSTS.some((h) => input.startsWith(`${h}/`))) {
		const firstSlash = input.indexOf("/")
		host = input.slice(0, firstSlash)
		input = input.slice(firstSlash + 1)
		hasPrefix = true
	}

	// Extract ref (@ref or #ref) before bare-spec validation,
	// so that refs containing "/" (e.g. feature/foo) don't break the split check.
	const atIndex = input.indexOf("@")
	const hashIndex = input.indexOf("#")

	if (atIndex > 0) {
		ref = input.slice(atIndex + 1)
		input = input.slice(0, atIndex)
	} else if (hashIndex > 0) {
		ref = input.slice(hashIndex + 1)
		input = input.slice(0, hashIndex)
	}

	if (input.startsWith("@")) {
		return null
	}

	const parts = input.split("/")
	// Without a prefix, only owner/repo (2 parts) is allowed to avoid false positives.
	// With a prefix, subgroups (3+ parts) like gitlab:group/subgroup/repo are valid.
	if (parts.length < 2 || parts.some((p) => !p)) return null
	if (!hasPrefix && parts.length !== 2) return null

	const repo = parts.at(-1)!
	const owner = parts.slice(0, -1).join("/")
	return { host, owner, repo, ref }
}

export function isRepoSpec(spec: string): boolean {
	const trimmed = spec.trim()

	if (
		trimmed.startsWith("github:") ||
		trimmed.startsWith("gitlab:") ||
		trimmed.startsWith("bitbucket:")
	) {
		return true
	}

	if (/^https?:\/\/(github\.com|gitlab\.com|bitbucket\.org)\//.test(trimmed)) {
		return true
	}

	if (SUPPORTED_HOSTS.some((h) => trimmed.startsWith(`${h}/`))) {
		return true
	}

	if (trimmed.startsWith("@")) return false

	const parts = trimmed.split("/")
	if (parts.length === 2 && parts[0] && parts[1]) {
		const repoPart = parts[1]!.split("@")[0]!.split("#")[0]!
		const validOwner = /^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(parts[0]!)
		const validRepo = /^[a-zA-Z0-9._-]+$/.test(repoPart)
		return validOwner && validRepo
	}

	return false
}

/**
 * Normalize any repo spec format to canonical "host/owner/repo" display name.
 * Strips ref/branch info and resolves shorthand prefixes (github:, gitlab:, etc.).
 */
export function normalizeRepoDisplayName(spec: string): string | null {
	const parsed = parseRepoSpec(spec)
	if (!parsed) return null
	return `${parsed.host}/${parsed.owner}/${parsed.repo}`
}

export function displayNameToSpec(displayName: string): {
	host: string
	owner: string
	repo: string
} | null {
	const parts = displayName.split("/")
	if (parts.length < 3) return null
	return { host: parts[0]!, owner: parts.slice(1, -1).join("/"), repo: parts.at(-1)! }
}

interface GitHubApiResponse {
	default_branch: string
	clone_url: string
	html_url: string
}

interface GitLabApiResponse {
	default_branch: string
	http_url_to_repo: string
	web_url: string
}

export function resolveRepo(
	spec: RepoSpec,
): Promise<Result<ResolvedRepo, RepoNotFoundError | RateLimitError | RegistryFetchError>> {
	const { host, owner, repo, ref } = spec

	if (host === "github.com") {
		return resolveGitHubRepo(host, owner, repo, ref)
	} else if (host === "gitlab.com") {
		return resolveGitLabRepo(host, owner, repo, ref)
	}

	return Promise.resolve(
		Result.ok({
			host,
			owner,
			repo,
			ref: ref ?? "main",
			repoUrl: `https://${host}/${owner}/${repo}`,
			displayName: `${host}/${owner}/${repo}`,
		}),
	)
}

function resolveGitHubRepo(
	host: string,
	owner: string,
	repo: string,
	ref?: string,
): Promise<Result<ResolvedRepo, RepoNotFoundError | RateLimitError | RegistryFetchError>> {
	return Result.tryPromise({
		try: async () => {
			const apiUrl = `https://api.github.com/repos/${owner}/${repo}`
			const response = await fetch(apiUrl, {
				headers: {
					Accept: "application/vnd.github.v3+json",
					"User-Agent": "librarian-cli",
				},
			})

			if (!response.ok) {
				if (response.status === 404) {
					throw new RepoNotFoundError({
						host,
						owner,
						repo,
						message: `Repository "${owner}/${repo}" not found on GitHub`,
					})
				}
				if (response.status === 403) {
					throw new RateLimitError({
						host,
						message: "GitHub API rate limit exceeded",
					})
				}
				throw new Error(
					`Failed to fetch repository info: ${response.status} ${response.statusText}`,
				)
			}

			const data = (await response.json()) as GitHubApiResponse
			return {
				host,
				owner,
				repo,
				ref: ref ?? data.default_branch,
				repoUrl: `https://github.com/${owner}/${repo}`,
				displayName: `${host}/${owner}/${repo}`,
			}
		},
		catch: (e) => {
			if (e instanceof RepoNotFoundError) return e
			if (e instanceof RateLimitError) return e
			const msg = e instanceof Error ? e.message : String(e)
			return new RegistryFetchError({ registry: "github", cause: msg, message: msg })
		},
	})
}

function resolveGitLabRepo(
	host: string,
	owner: string,
	repo: string,
	ref?: string,
): Promise<Result<ResolvedRepo, RepoNotFoundError | RegistryFetchError>> {
	return Result.tryPromise({
		try: async () => {
			const projectPath = encodeURIComponent(`${owner}/${repo}`)
			const apiUrl = `https://gitlab.com/api/v4/projects/${projectPath}`
			const response = await fetch(apiUrl, {
				headers: { "User-Agent": "librarian-cli" },
			})

			if (!response.ok) {
				if (response.status === 404) {
					throw new RepoNotFoundError({
						host,
						owner,
						repo,
						message: `Repository "${owner}/${repo}" not found on GitLab`,
					})
				}
				throw new Error(
					`Failed to fetch repository info: ${response.status} ${response.statusText}`,
				)
			}

			const data = (await response.json()) as GitLabApiResponse
			return {
				host,
				owner,
				repo,
				ref: ref ?? data.default_branch,
				repoUrl: `https://gitlab.com/${owner}/${repo}`,
				displayName: `${host}/${owner}/${repo}`,
			}
		},
		catch: (e) => {
			if (e instanceof RepoNotFoundError) return e
			const msg = e instanceof Error ? e.message : String(e)
			return new RegistryFetchError({ registry: "gitlab", cause: msg, message: msg })
		},
	})
}
