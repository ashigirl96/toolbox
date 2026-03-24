import { Result } from "better-result"
import type { PackageSpec, ResolvedPackage } from "@/lib/types"
import type {
	PackageNotFoundError,
	VersionNotFoundError,
	NoRepoUrlError,
	RegistryFetchError,
} from "@/lib/errors"
import { resolveNpmPackage } from "./npm"
import { resolvePyPIPackage } from "./pypi"
import { resolveCrate } from "./crates"

type ResolveError =
	| PackageNotFoundError
	| VersionNotFoundError
	| NoRepoUrlError
	| RegistryFetchError

export function resolvePackage(spec: PackageSpec): Promise<Result<ResolvedPackage, ResolveError>> {
	const { registry, name, version } = spec

	switch (registry) {
		case "npm":
			return resolveNpmPackage(name, version)
		case "pypi":
			return resolvePyPIPackage(name, version)
		case "crates":
			return resolveCrate(name, version)
	}
}

export { resolveNpmPackage } from "./npm"
export { resolvePyPIPackage } from "./pypi"
export { resolveCrate } from "./crates"
