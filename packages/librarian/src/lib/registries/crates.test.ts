import { describe, expect, test } from "bun:test"
import { parseCratesSpec } from "./crates"

describe("parseCratesSpec", () => {
	test("parses simple crate name", () => {
		expect(parseCratesSpec("serde")).toEqual({ name: "serde" })
	})

	test("parses crate with @ version", () => {
		expect(parseCratesSpec("serde@1.0.197")).toEqual({ name: "serde", version: "1.0.197" })
	})

	test("parses crate with hyphens", () => {
		expect(parseCratesSpec("serde-json@1.0.0")).toEqual({ name: "serde-json", version: "1.0.0" })
	})

	test("trims whitespace", () => {
		expect(parseCratesSpec("  tokio  ")).toEqual({ name: "tokio" })
	})

	test("trims whitespace around version", () => {
		expect(parseCratesSpec(" tokio @ 1.37.0 ")).toEqual({ name: "tokio", version: "1.37.0" })
	})
})
