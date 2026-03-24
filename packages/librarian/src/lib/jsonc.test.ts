import { describe, expect, test } from "bun:test"
import { stripJsonc } from "./jsonc"

describe("stripJsonc", () => {
	test("removes single-line comments", () => {
		const input = `{
  "key": "value" // a comment
}`
		const result = JSON.parse(stripJsonc(input))
		expect(result).toEqual({ key: "value" })
	})

	test("removes multi-line comments", () => {
		const input = `{
  /* this is
     a comment */
  "key": "value"
}`
		const result = JSON.parse(stripJsonc(input))
		expect(result).toEqual({ key: "value" })
	})

	test("removes trailing commas before }", () => {
		const input = `{ "a": 1, "b": 2, }`
		const result = JSON.parse(stripJsonc(input))
		expect(result).toEqual({ a: 1, b: 2 })
	})

	test("removes trailing commas before ]", () => {
		const input = `[1, 2, 3, ]`
		const result = JSON.parse(stripJsonc(input))
		expect(result).toEqual([1, 2, 3])
	})

	test("handles mixed comments and trailing commas", () => {
		const input = `{
  // comment
  "a": 1, /* inline */ "b": 2,
}`
		const result = JSON.parse(stripJsonc(input))
		expect(result).toEqual({ a: 1, b: 2 })
	})

	test("returns valid JSON when input is already valid", () => {
		const input = `{"key": "value"}`
		expect(JSON.parse(stripJsonc(input))).toEqual({ key: "value" })
	})
})
