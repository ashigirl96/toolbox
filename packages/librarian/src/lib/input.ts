import type { Registry, PackageSpec, InputType } from "./types"
import { isRepoSpec } from "./registries/repo"
import { parseNpmSpec } from "./registries/npm"
import { parsePyPISpec } from "./registries/pypi"
import { parseCratesSpec } from "./registries/crates"

const REGISTRY_PREFIXES: Record<string, Registry> = {
	"npm:": "npm",
	"pypi:": "pypi",
	"pip:": "pypi",
	"python:": "pypi",
	"crates:": "crates",
	"cargo:": "crates",
	"rust:": "crates",
}

export function detectRegistry(spec: string): {
	registry: Registry
	cleanSpec: string
} {
	const trimmed = spec.trim()

	for (const [prefix, registry] of Object.entries(REGISTRY_PREFIXES)) {
		if (trimmed.toLowerCase().startsWith(prefix)) {
			return { registry, cleanSpec: trimmed.slice(prefix.length) }
		}
	}

	return { registry: "npm", cleanSpec: trimmed }
}

export function parsePackageSpec(spec: string): PackageSpec {
	const { registry, cleanSpec } = detectRegistry(spec)

	let name: string
	let version: string | undefined

	switch (registry) {
		case "npm":
			;({ name, version } = parseNpmSpec(cleanSpec))
			break
		case "pypi":
			;({ name, version } = parsePyPISpec(cleanSpec))
			break
		case "crates":
			;({ name, version } = parseCratesSpec(cleanSpec))
			break
	}

	return { registry, name, version }
}

/** Check whether the user wrote an explicit registry prefix like npm: or pypi: */
export function hasExplicitRegistryPrefix(spec: string): boolean {
	return /^(npm|pypi|pip|python|crates|cargo|rust):/i.test(spec.trim())
}

export function detectInputType(spec: string): InputType {
	const trimmed = spec.trim()

	for (const prefix of Object.keys(REGISTRY_PREFIXES)) {
		if (trimmed.toLowerCase().startsWith(prefix)) {
			return "package"
		}
	}

	if (isRepoSpec(trimmed)) {
		return "repo"
	}

	return "package"
}
