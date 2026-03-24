import { describe, expect, test } from "bun:test"
import { parseNpmSpec } from "./npm"

describe("parseNpmSpec", () => {
	test("parses simple package name", () => {
		expect(parseNpmSpec("lodash")).toEqual({ name: "lodash" })
	})

	test("parses package with version", () => {
		expect(parseNpmSpec("lodash@4.17.21")).toEqual({ name: "lodash", version: "4.17.21" })
	})

	test("parses scoped package without version", () => {
		expect(parseNpmSpec("@types/node")).toEqual({ name: "@types/node" })
	})

	test("parses scoped package with version", () => {
		expect(parseNpmSpec("@types/node@20.0.0")).toEqual({ name: "@types/node", version: "20.0.0" })
	})

	test("parses scoped package with complex version", () => {
		expect(parseNpmSpec("@anthropic-ai/sdk@0.30.1")).toEqual({
			name: "@anthropic-ai/sdk",
			version: "0.30.1",
		})
	})

	test("handles package name with no @ version separator", () => {
		expect(parseNpmSpec("react")).toEqual({ name: "react" })
	})
})
