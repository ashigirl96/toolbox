/**
 * Strip JSONC features (comments + trailing commas) so the result is valid JSON.
 * Intentionally simple — does NOT handle comments inside string literals,
 * which is fine for machine-generated files like tsconfig.json and bun.lock.
 */
export function stripJsonc(text: string): string {
	let result = text
	// Remove single-line comments
	result = result.replaceAll(/\/\/.*$/gm, "")
	// Remove multi-line comments
	result = result.replaceAll(/\/\*[\s\S]*?\*\//g, "")
	// Remove trailing commas before } or ]
	result = result.replaceAll(/,\s*([\]}])/g, "$1")
	return result
}
