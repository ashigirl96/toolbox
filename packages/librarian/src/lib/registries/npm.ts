import { Result } from "better-result"
import {
	PackageNotFoundError,
	VersionNotFoundError,
	NoRepoUrlError,
	RegistryFetchError,
} from "@/lib/errors"
import type { RegistryResponse, ResolvedPackage } from "@/lib/types"

const NPM_REGISTRY = "https://registry.npmjs.org"

export function parseNpmSpec(spec: string): {
	name: string
	version?: string
} {
	if (spec.startsWith("@")) {
		const match = spec.match(/^(@[^/]+\/[^@]+)(?:@(.+))?$/)
		if (match) {
			return { name: match[1]!, version: match[2] }
		}
	}

	const atIndex = spec.lastIndexOf("@")
	if (atIndex > 0) {
		return { name: spec.slice(0, atIndex), version: spec.slice(atIndex + 1) }
	}

	return { name: spec }
}

async function fetchNpmPackageInfo(packageName: string): Promise<RegistryResponse> {
	const url = `${NPM_REGISTRY}/${encodeURIComponent(packageName).replace("%40", "@")}`

	const response = await fetch(url, {
		headers: { Accept: "application/json" },
	})

	if (!response.ok) {
		if (response.status === 404) {
			throw new Error(`Package "${packageName}" not found on npm`)
		}
		throw new Error(`Failed to fetch package info: ${response.status} ${response.statusText}`)
	}

	return response.json() as Promise<RegistryResponse>
}

function extractRepoUrl(
	info: RegistryResponse,
	version?: string,
): { url: string; directory?: string } | null {
	const versionInfo = version ? info.versions[version] : null
	const repo = versionInfo?.repository ?? info.repository

	if (!repo?.url) return null

	let url = repo.url
		.replace(/^git\+/, "")
		.replace(/^git:\/\//, "https://")
		.replace(/^git\+ssh:\/\/git@/, "https://")
		.replace(/^ssh:\/\/git@/, "https://")
		.replace(/\.git$/, "")

	if (url.startsWith("github:")) {
		url = `https://github.com/${url.slice(7)}`
	}

	return { url, directory: repo.directory }
}

function getLatestVersion(info: RegistryResponse): string {
	return info["dist-tags"].latest
}

export function resolveNpmPackage(
	packageName: string,
	version?: string,
): Promise<
	Result<
		ResolvedPackage,
		PackageNotFoundError | VersionNotFoundError | NoRepoUrlError | RegistryFetchError
	>
> {
	return Result.tryPromise({
		try: async () => {
			const info = await fetchNpmPackageInfo(packageName)
			const resolvedVersion = version ?? getLatestVersion(info)

			if (!info.versions[resolvedVersion]) {
				const availableVersions = Object.keys(info.versions).slice(-5)
				throw new VersionNotFoundError({
					name: packageName,
					version: resolvedVersion,
					registry: "npm",
					availableVersions,
					message: `Version "${resolvedVersion}" not found for "${packageName}". Recent versions: ${availableVersions.join(", ")}`,
				})
			}

			const repo = extractRepoUrl(info, resolvedVersion)
			if (!repo) {
				throw new NoRepoUrlError({
					name: packageName,
					version: resolvedVersion,
					registry: "npm",
					message: `No repository URL found for "${packageName}@${resolvedVersion}"`,
				})
			}

			return {
				registry: "npm" as const,
				name: packageName,
				version: resolvedVersion,
				repoUrl: repo.url,
				repoDirectory: repo.directory,
				gitTag: `v${resolvedVersion}`,
			}
		},
		catch: (e) => {
			if (
				e instanceof PackageNotFoundError ||
				e instanceof VersionNotFoundError ||
				e instanceof NoRepoUrlError
			) {
				return e
			}
			const msg = e instanceof Error ? e.message : String(e)
			return new RegistryFetchError({ registry: "npm", cause: msg, message: msg })
		},
	})
}
