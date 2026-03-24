import { Result } from "better-result"
import { PackageNotFoundError, NoRepoUrlError, RegistryFetchError } from "@/lib/errors"
import type { ResolvedPackage } from "@/lib/types"

const PYPI_API = "https://pypi.org/pypi"

interface PyPIRelease {
	upload_time: string
	yanked: boolean
}

interface PyPIResponse {
	info: {
		name: string
		version: string
		home_page?: string
		project_urls?: Record<string, string>
	}
	releases: Record<string, PyPIRelease[]>
}

export function parsePyPISpec(spec: string): {
	name: string
	version?: string
} {
	const eqMatch = spec.match(/^([^=<>!~]+)==(.+)$/)
	if (eqMatch) {
		return { name: eqMatch[1]!.trim(), version: eqMatch[2]!.trim() }
	}

	const atIndex = spec.lastIndexOf("@")
	if (atIndex > 0) {
		return {
			name: spec.slice(0, atIndex).trim(),
			version: spec.slice(atIndex + 1).trim(),
		}
	}

	return { name: spec.trim() }
}

async function fetchPyPIPackageInfo(packageName: string, version?: string): Promise<PyPIResponse> {
	const url = version
		? `${PYPI_API}/${packageName}/${version}/json`
		: `${PYPI_API}/${packageName}/json`

	const response = await fetch(url, {
		headers: { Accept: "application/json" },
	})

	if (!response.ok) {
		if (response.status === 404) {
			throw new Error(`Package "${packageName}" not found on PyPI`)
		}
		throw new Error(`Failed to fetch package info: ${response.status} ${response.statusText}`)
	}

	return response.json() as Promise<PyPIResponse>
}

function extractRepoUrl(info: PyPIResponse["info"]): string | null {
	const projectUrls = info.project_urls ?? {}
	const repoKeys = ["Source", "Source Code", "Repository", "GitHub", "Code", "Homepage"]

	for (const key of repoKeys) {
		const url = projectUrls[key]
		if (url && isGitRepoUrl(url)) {
			return normalizeRepoUrl(url)
		}
	}

	if (info.home_page && isGitRepoUrl(info.home_page)) {
		return normalizeRepoUrl(info.home_page)
	}

	for (const url of Object.values(projectUrls)) {
		if (isGitRepoUrl(url)) {
			return normalizeRepoUrl(url)
		}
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

export function resolvePyPIPackage(
	packageName: string,
	version?: string,
): Promise<Result<ResolvedPackage, PackageNotFoundError | NoRepoUrlError | RegistryFetchError>> {
	return Result.tryPromise({
		try: async () => {
			const info = await fetchPyPIPackageInfo(packageName, version)
			const resolvedVersion = info.info.version

			const repoUrl = extractRepoUrl(info.info)
			if (!repoUrl) {
				throw new NoRepoUrlError({
					name: packageName,
					version: resolvedVersion,
					registry: "pypi",
					message: `No repository URL found for "${packageName}@${resolvedVersion}"`,
				})
			}

			return {
				registry: "pypi" as const,
				name: packageName,
				version: resolvedVersion,
				repoUrl,
				gitTag: `v${resolvedVersion}`,
			}
		},
		catch: (e) => {
			if (e instanceof NoRepoUrlError) return e
			const msg = e instanceof Error ? e.message : String(e)
			return new RegistryFetchError({ registry: "pypi", cause: msg, message: msg })
		},
	})
}
