import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { existsSync } from "node:fs"
import { Result } from "better-result"
import { stripJsonc } from "./jsonc"

const DOCS_REPOS_DIR = "docs/repos"

interface TsConfig {
	exclude?: string[]
	[key: string]: unknown
}

export function hasTsConfig(cwd: string = process.cwd()): boolean {
	return existsSync(join(cwd, "tsconfig.json"))
}

export async function hasDocsReposExclude(cwd: string = process.cwd()): Promise<boolean> {
	const tsconfigPath = join(cwd, "tsconfig.json")
	if (!existsSync(tsconfigPath)) return false

	try {
		const content = await readFile(tsconfigPath, "utf-8")
		const config = JSON.parse(stripJsonc(content)) as TsConfig
		if (!config.exclude) return false

		return config.exclude.some(
			(entry) =>
				entry === DOCS_REPOS_DIR ||
				entry === `${DOCS_REPOS_DIR}/` ||
				entry === `./${DOCS_REPOS_DIR}`,
		)
	} catch {
		return false
	}
}

export function ensureTsconfigExclude(
	cwd: string = process.cwd(),
): Promise<Result<boolean, Error>> {
	return Result.tryPromise({
		try: async () => {
			const tsconfigPath = join(cwd, "tsconfig.json")
			if (!existsSync(tsconfigPath)) return false
			if (await hasDocsReposExclude(cwd)) return false

			const content = await readFile(tsconfigPath, "utf-8")
			const config = JSON.parse(stripJsonc(content)) as TsConfig

			if (!config.exclude) {
				config.exclude = []
			}
			config.exclude.push(DOCS_REPOS_DIR)

			await writeFile(tsconfigPath, JSON.stringify(config, null, 2) + "\n", "utf-8")
			return true
		},
		catch: (e) => new Error(`Failed to update tsconfig.json: ${e}`),
	})
}
