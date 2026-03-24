import { Result } from "better-result"
import {
	PackageNotFoundError,
	VersionNotFoundError,
	NoRepoUrlError,
	RegistryFetchError,
} from "@/lib/errors"
import type { ResolvedPackage } from "@/lib/types"

const CRATES_API = "https://crates.io/api/v1"
const USER_AGENT = "librarian-cli (https://github.com/ashigirl96/wabisuke-v2)"

interface CrateVersion {
	num: string
	yanked: boolean
	created_at: string
}

interface CrateResponse {
	crate: {
		id: string
		name: string
		max_version: string
		repository?: string
		homepage?: string
	}
	versions: CrateVersion[]
}

interface CrateVersionResponse {
	version: {
		num: string
		crate: string
		yanked: boolean
	}
}

export function parseCratesSpec(spec: string): {
	name: string
	version?: string
} {
	const atIndex = spec.lastIndexOf("@")
	if (atIndex > 0) {
		return {
			name: spec.slice(0, atIndex).trim(),
			version: spec.slice(atIndex + 1).trim(),
		}
	}
	return { name: spec.trim() }
}

async function fetchCrateInfo(crateName: string): Promise<CrateResponse> {
	const url = `${CRATES_API}/crates/${crateName}`
	const response = await fetch(url, {
		headers: {
			Accept: "application/json",
			"User-Agent": USER_AGENT,
		},
	})

	if (!response.ok) {
		if (response.status === 404) {
			throw new Error(`Crate "${crateName}" not found on crates.io`)
		}
		throw new Error(`Failed to fetch crate info: ${response.status} ${response.statusText}`)
	}

	return response.json() as Promise<CrateResponse>
}

async function fetchCrateVersionInfo(
	crateName: string,
	version: string,
): Promise<CrateVersionResponse> {
	const url = `${CRATES_API}/crates/${crateName}/${version}`
	const response = await fetch(url, {
		headers: {
			Accept: "application/json",
			"User-Agent": USER_AGENT,
		},
	})

	if (!response.ok) {
		if (response.status === 404) {
			throw new Error(`Version "${version}" not found for crate "${crateName}"`)
		}
		throw new Error(`Failed to fetch crate version info: ${response.status} ${response.statusText}`)
	}

	return response.json() as Promise<CrateVersionResponse>
}

function extractRepoUrl(crate: CrateResponse["crate"]): string | null {
	if (crate.repository && isGitRepoUrl(crate.repository)) {
		return normalizeRepoUrl(crate.repository)
	}
	if (crate.homepage && isGitRepoUrl(crate.homepage)) {
		return normalizeRepoUrl(crate.homepage)
	}
	return null
}

function isGitRepoUrl(url: string): boolean {
	return url.includes("github.com") || url.includes("gitlab.com") || url.includes("bitbucket.org")
}

function normalizeRepoUrl(url: string): string {
	return url
		.replace(/\/+$/, "")
		.replace(/\.git$/, "")
		.replace(/\/tree\/.*$/, "")
		.replace(/\/blob\/.*$/, "")
}

export function resolveCrate(
	crateName: string,
	version?: string,
): Promise<
	Result<
		ResolvedPackage,
		PackageNotFoundError | VersionNotFoundError | NoRepoUrlError | RegistryFetchError
	>
> {
	return Result.tryPromise({
		try: async () => {
			const info = await fetchCrateInfo(crateName)
			let resolvedVersion = version ?? info.crate.max_version

			if (version) {
				await fetchCrateVersionInfo(crateName, version)
				resolvedVersion = version
			}

			const repoUrl = extractRepoUrl(info.crate)
			if (!repoUrl) {
				throw new NoRepoUrlError({
					name: crateName,
					version: resolvedVersion,
					registry: "crates",
					message: `No repository URL found for "${crateName}@${resolvedVersion}"`,
				})
			}

			return {
				registry: "crates" as const,
				name: crateName,
				version: resolvedVersion,
				repoUrl,
				gitTag: `v${resolvedVersion}`,
			}
		},
		catch: (e) => {
			if (e instanceof NoRepoUrlError) return e
			const msg = e instanceof Error ? e.message : String(e)
			return new RegistryFetchError({ registry: "crates", cause: msg, message: msg })
		},
	})
}
