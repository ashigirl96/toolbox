import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { existsSync } from "node:fs"
import type { InstalledPackage } from "./types"
import { stripJsonc } from "./jsonc"

interface PackageJson {
	dependencies?: Record<string, string>
	devDependencies?: Record<string, string>
	peerDependencies?: Record<string, string>
}

interface PackageLockJson {
	packages?: Record<string, { version?: string }>
	dependencies?: Record<string, { version: string }>
}

function stripVersionPrefix(version: string): string {
	return version.replace(/^[\^~>=<]+/, "")
}

async function getVersionFromNodeModules(packageName: string, cwd: string): Promise<string | null> {
	const packageJsonPath = join(cwd, "node_modules", packageName, "package.json")
	if (!existsSync(packageJsonPath)) return null

	try {
		const content = await readFile(packageJsonPath, "utf-8")
		const pkg = JSON.parse(content) as { version?: string }
		return pkg.version ?? null
	} catch {
		return null
	}
}

async function getVersionFromPackageLock(packageName: string, cwd: string): Promise<string | null> {
	const lockPath = join(cwd, "package-lock.json")
	if (!existsSync(lockPath)) return null

	try {
		const content = await readFile(lockPath, "utf-8")
		const lock = JSON.parse(content) as PackageLockJson

		if (lock.packages) {
			const key = `node_modules/${packageName}`
			if (lock.packages[key]?.version) {
				return lock.packages[key].version
			}
		}

		if (lock.dependencies?.[packageName]?.version) {
			return lock.dependencies[packageName].version
		}

		return null
	} catch {
		return null
	}
}

async function getVersionFromPnpmLock(packageName: string, cwd: string): Promise<string | null> {
	const lockPath = join(cwd, "pnpm-lock.yaml")
	if (!existsSync(lockPath)) return null

	try {
		const content = await readFile(lockPath, "utf-8")
		const escapedName = packageName.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")
		const regex = new RegExp(`['"]?${escapedName}@([^(':"\\s)]+)`, "g")
		const matches = [...content.matchAll(regex)]
		return matches.length > 0 ? matches[0]![1]! : null
	} catch {
		return null
	}
}

async function getVersionFromYarnLock(packageName: string, cwd: string): Promise<string | null> {
	const lockPath = join(cwd, "yarn.lock")
	if (!existsSync(lockPath)) return null

	try {
		const content = await readFile(lockPath, "utf-8")
		const escapedName = packageName.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&")
		const regex = new RegExp(
			`"?${escapedName}@[^":\\n]+[":]?\\s*\\n\\s*version\\s+["']?([^"'\\n]+)`,
			"g",
		)
		const matches = [...content.matchAll(regex)]
		return matches.length > 0 ? matches[0]![1]! : null
	} catch {
		return null
	}
}

/**
 * bun.lock is JSONC format. The `packages` record maps
 * package names to tuples where the first element is `name@version`.
 */
async function getVersionFromBunLock(packageName: string, cwd: string): Promise<string | null> {
	const lockPath = join(cwd, "bun.lock")
	if (!existsSync(lockPath)) return null

	try {
		const content = await readFile(lockPath, "utf-8")
		const lock = JSON.parse(stripJsonc(content)) as {
			packages?: Record<string, [string, ...unknown[]]>
		}

		if (!lock.packages) return null

		// Search for the package in the packages record
		for (const [key, value] of Object.entries(lock.packages)) {
			if (!Array.isArray(value) || value.length === 0) continue
			const specifier = value[0]
			if (typeof specifier !== "string") continue

			// key might be the package name, value[0] is "name@version" or just "version"
			if (key === packageName || key.startsWith(`${packageName}/`)) {
				// Extract version from the specifier
				const atIdx = specifier.lastIndexOf("@")
				if (atIdx > 0) {
					return specifier.slice(atIdx + 1)
				}
				return specifier
			}
		}

		return null
	} catch {
		return null
	}
}

async function getVersionFromPackageJson(packageName: string, cwd: string): Promise<string | null> {
	const packageJsonPath = join(cwd, "package.json")
	if (!existsSync(packageJsonPath)) return null

	try {
		const content = await readFile(packageJsonPath, "utf-8")
		const pkg = JSON.parse(content) as PackageJson

		const version =
			pkg.dependencies?.[packageName] ??
			pkg.devDependencies?.[packageName] ??
			pkg.peerDependencies?.[packageName]

		return version ? stripVersionPrefix(version) : null
	} catch {
		return null
	}
}

/**
 * Detect installed version.
 * Priority: node_modules > package-lock.json > pnpm-lock.yaml > yarn.lock > bun.lock > package.json
 */
export async function detectInstalledVersion(
	packageName: string,
	cwd: string = process.cwd(),
): Promise<string | null> {
	return (
		(await getVersionFromNodeModules(packageName, cwd)) ??
		(await getVersionFromPackageLock(packageName, cwd)) ??
		(await getVersionFromPnpmLock(packageName, cwd)) ??
		(await getVersionFromYarnLock(packageName, cwd)) ??
		(await getVersionFromBunLock(packageName, cwd)) ??
		(await getVersionFromPackageJson(packageName, cwd))
	)
}

export async function listDependencies(cwd: string = process.cwd()): Promise<InstalledPackage[]> {
	const packageJsonPath = join(cwd, "package.json")
	if (!existsSync(packageJsonPath)) return []

	try {
		const content = await readFile(packageJsonPath, "utf-8")
		const pkg = JSON.parse(content) as PackageJson

		const allDeps = { ...pkg.dependencies, ...pkg.devDependencies }
		return Object.entries(allDeps).map(([name, version]) => ({
			name,
			version: stripVersionPrefix(version),
		}))
	} catch {
		return []
	}
}
