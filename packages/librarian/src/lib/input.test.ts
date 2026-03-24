import { describe, expect, test } from "bun:test"
import { detectRegistry, parsePackageSpec, detectInputType } from "./input"

describe("detectRegistry", () => {
	test("defaults to npm when no prefix", () => {
		expect(detectRegistry("lodash")).toEqual({ registry: "npm", cleanSpec: "lodash" })
	})

	test("detects npm: prefix", () => {
		expect(detectRegistry("npm:lodash")).toEqual({ registry: "npm", cleanSpec: "lodash" })
	})

	test("detects pypi: prefix", () => {
		expect(detectRegistry("pypi:requests")).toEqual({ registry: "pypi", cleanSpec: "requests" })
	})

	test("detects pip: prefix as pypi", () => {
		expect(detectRegistry("pip:flask")).toEqual({ registry: "pypi", cleanSpec: "flask" })
	})

	test("detects python: prefix as pypi", () => {
		expect(detectRegistry("python:django")).toEqual({ registry: "pypi", cleanSpec: "django" })
	})

	test("detects crates: prefix", () => {
		expect(detectRegistry("crates:serde")).toEqual({ registry: "crates", cleanSpec: "serde" })
	})

	test("detects cargo: prefix as crates", () => {
		expect(detectRegistry("cargo:tokio")).toEqual({ registry: "crates", cleanSpec: "tokio" })
	})

	test("detects rust: prefix as crates", () => {
		expect(detectRegistry("rust:axum")).toEqual({ registry: "crates", cleanSpec: "axum" })
	})

	test("is case-insensitive for prefix", () => {
		expect(detectRegistry("NPM:lodash")).toEqual({ registry: "npm", cleanSpec: "lodash" })
		expect(detectRegistry("PyPI:requests")).toEqual({ registry: "pypi", cleanSpec: "requests" })
	})

	test("trims whitespace", () => {
		expect(detectRegistry("  npm:lodash  ")).toEqual({ registry: "npm", cleanSpec: "lodash" })
	})
})

describe("parsePackageSpec", () => {
	test("parses simple npm package", () => {
		expect(parsePackageSpec("lodash")).toEqual({
			registry: "npm",
			name: "lodash",
			version: undefined,
		})
	})

	test("parses npm package with version", () => {
		expect(parsePackageSpec("lodash@4.17.21")).toEqual({
			registry: "npm",
			name: "lodash",
			version: "4.17.21",
		})
	})

	test("parses scoped npm package", () => {
		expect(parsePackageSpec("@types/node")).toEqual({
			registry: "npm",
			name: "@types/node",
			version: undefined,
		})
	})

	test("parses scoped npm package with version", () => {
		expect(parsePackageSpec("@types/node@20.0.0")).toEqual({
			registry: "npm",
			name: "@types/node",
			version: "20.0.0",
		})
	})

	test("parses pypi package with == version", () => {
		expect(parsePackageSpec("pypi:requests==2.31.0")).toEqual({
			registry: "pypi",
			name: "requests",
			version: "2.31.0",
		})
	})

	test("parses crates package with @ version", () => {
		expect(parsePackageSpec("crates:serde@1.0.0")).toEqual({
			registry: "crates",
			name: "serde",
			version: "1.0.0",
		})
	})
})

describe("detectInputType", () => {
	test("detects package when registry prefix present", () => {
		expect(detectInputType("npm:lodash")).toBe("package")
		expect(detectInputType("pypi:requests")).toBe("package")
		expect(detectInputType("crates:serde")).toBe("package")
	})

	test("detects repo for owner/repo format", () => {
		expect(detectInputType("vercel/ai")).toBe("repo")
	})

	test("detects repo for github: prefix", () => {
		expect(detectInputType("github:vercel/ai")).toBe("repo")
	})

	test("detects repo for full URL", () => {
		expect(detectInputType("https://github.com/vercel/ai")).toBe("repo")
	})

	test("defaults to package for simple names", () => {
		expect(detectInputType("lodash")).toBe("package")
		expect(detectInputType("react")).toBe("package")
	})
})
