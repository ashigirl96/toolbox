import { describe, expect, test, beforeEach, afterEach } from "bun:test"
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { detectInstalledVersion } from "./version"

describe("detectInstalledVersion", () => {
	let tmpDir: string

	beforeEach(async () => {
		tmpDir = await mkdtemp(join(tmpdir(), "librarian-test-"))
	})

	afterEach(async () => {
		await rm(tmpDir, { recursive: true, force: true })
	})

	test("returns null when no lock files exist", async () => {
		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBeNull()
	})

	test("detects version from node_modules/package.json", async () => {
		const pkgDir = join(tmpDir, "node_modules", "lodash")
		await mkdir(pkgDir, { recursive: true })
		await writeFile(join(pkgDir, "package.json"), JSON.stringify({ version: "4.17.21" }))

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("detects version from package-lock.json (v2 packages format)", async () => {
		const lock = {
			packages: {
				"node_modules/lodash": { version: "4.17.21" },
			},
		}
		await writeFile(join(tmpDir, "package-lock.json"), JSON.stringify(lock))

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("detects version from package-lock.json (v1 dependencies format)", async () => {
		const lock = {
			dependencies: {
				lodash: { version: "4.17.21" },
			},
		}
		await writeFile(join(tmpDir, "package-lock.json"), JSON.stringify(lock))

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("detects version from pnpm-lock.yaml", async () => {
		const yaml = `dependencies:
  lodash:
    specifier: ^4.17.21
    version: 4.17.21
packages:
  'lodash@4.17.21':
    resolution: {integrity: sha512-abc}
`
		await writeFile(join(tmpDir, "pnpm-lock.yaml"), yaml)

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("detects version from yarn.lock", async () => {
		const yarnLock = `lodash@^4.17.21:
  version "4.17.21"
  resolved "https://registry.yarnpkg.com/lodash/-/lodash-4.17.21.tgz"
`
		await writeFile(join(tmpDir, "yarn.lock"), yarnLock)

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("detects version from bun.lock (JSONC format)", async () => {
		const bunLock = `{
  "lockfileVersion": 0,
  "packages": {
    "lodash": ["lodash@4.17.21", "", {}, "sha512-abc"],
  },
}`
		await writeFile(join(tmpDir, "bun.lock"), bunLock)

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("detects version from package.json (fallback)", async () => {
		const pkg = { dependencies: { lodash: "^4.17.21" } }
		await writeFile(join(tmpDir, "package.json"), JSON.stringify(pkg))

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})

	test("strips ^ and ~ prefixes from package.json version", async () => {
		const pkg = { devDependencies: { typescript: "~5.4.0" } }
		await writeFile(join(tmpDir, "package.json"), JSON.stringify(pkg))

		const result = await detectInstalledVersion("typescript", tmpDir)
		expect(result).toBe("5.4.0")
	})

	test("node_modules takes priority over lock files", async () => {
		// node_modules says 4.17.21
		const pkgDir = join(tmpDir, "node_modules", "lodash")
		await mkdir(pkgDir, { recursive: true })
		await writeFile(join(pkgDir, "package.json"), JSON.stringify({ version: "4.17.21" }))

		// package.json says ^4.17.20
		await writeFile(
			join(tmpDir, "package.json"),
			JSON.stringify({ dependencies: { lodash: "^4.17.20" } }),
		)

		const result = await detectInstalledVersion("lodash", tmpDir)
		expect(result).toBe("4.17.21")
	})
})
