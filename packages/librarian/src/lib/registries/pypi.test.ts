import { describe, expect, test } from "bun:test"
import { parsePyPISpec } from "./pypi"

describe("parsePyPISpec", () => {
	test("parses simple package name", () => {
		expect(parsePyPISpec("requests")).toEqual({ name: "requests" })
	})

	test("parses package with == version", () => {
		expect(parsePyPISpec("requests==2.31.0")).toEqual({ name: "requests", version: "2.31.0" })
	})

	test("parses package with @ version", () => {
		expect(parsePyPISpec("flask@2.3.0")).toEqual({ name: "flask", version: "2.3.0" })
	})

	test("trims whitespace around name", () => {
		expect(parsePyPISpec("  django  ")).toEqual({ name: "django" })
	})

	test("trims whitespace around name and version with ==", () => {
		expect(parsePyPISpec(" requests == 2.31.0 ")).toEqual({ name: "requests", version: "2.31.0" })
	})
})
