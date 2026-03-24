export type Registry = "npm" | "pypi" | "crates"

export interface PackageInfo {
	name: string
	version: string
	repository?: {
		type: string
		url: string
		directory?: string
	}
}

export interface RegistryResponse {
	name: string
	"dist-tags": {
		latest: string
		[key: string]: string
	}
	versions: {
		[version: string]: PackageInfo
	}
	repository?: {
		type: string
		url: string
		directory?: string
	}
}

export interface ResolvedPackage {
	registry: Registry
	name: string
	version: string
	repoUrl: string
	repoDirectory?: string
	gitTag: string
}

export interface InstalledPackage {
	name: string
	version: string
}

export interface RepoSpec {
	host: string
	owner: string
	repo: string
	ref?: string
}

export type InputType = "package" | "repo"

export interface PackageSpec {
	registry: Registry
	name: string
	version?: string
}

export interface ResolvedRepo {
	host: string
	owner: string
	repo: string
	ref: string
	repoUrl: string
	displayName: string
}

export interface PackageEntry {
	name: string
	version: string
	registry: Registry
	path: string
	fetchedAt: string
}

export interface RepoEntry {
	name: string
	version: string
	path: string
	fetchedAt: string
}

export interface Sources {
	packages: PackageEntry[]
	repos: RepoEntry[]
	updatedAt?: string
}

export interface FetchedSource {
	identifier: string
	version: string
	path: string
	registry?: Registry
	/** Base repo checkout path (e.g. "repos/github.com/owner/repo"), set at fetch time. */
	repoBasePath?: string
}

export interface Settings {
	allowFileModifications?: boolean
}
