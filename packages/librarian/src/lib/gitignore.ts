import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { existsSync } from "node:fs"
import { Result } from "better-result"

const DOCS_REPOS_ENTRY = "docs/repos/"
const MARKER_COMMENT = "# librarian - source code for packages"

export async function hasDocsReposEntry(cwd: string = process.cwd()): Promise<boolean> {
	const gitignorePath = join(cwd, ".gitignore")
	if (!existsSync(gitignorePath)) return false

	try {
		const content = await readFile(gitignorePath, "utf-8")
		return content.split("\n").some((line) => {
			const trimmed = line.trim()
			return trimmed === DOCS_REPOS_ENTRY || trimmed === "docs/repos"
		})
	} catch {
		return false
	}
}

export function ensureGitignore(cwd: string = process.cwd()): Promise<Result<boolean, Error>> {
	return Result.tryPromise({
		try: async () => {
			const gitignorePath = join(cwd, ".gitignore")

			if (await hasDocsReposEntry(cwd)) {
				return false
			}

			let content = ""
			if (existsSync(gitignorePath)) {
				content = await readFile(gitignorePath, "utf-8")
				if (content.length > 0 && !content.endsWith("\n")) {
					content += "\n"
				}
				if (content.trim().length > 0) {
					content += "\n"
				}
			}

			content += `${MARKER_COMMENT}\n${DOCS_REPOS_ENTRY}\n`
			await writeFile(gitignorePath, content, "utf-8")
			return true
		},
		catch: (e) => new Error(`Failed to update .gitignore: ${e}`),
	})
}

export function removeFromGitignore(cwd: string = process.cwd()): Promise<Result<boolean, Error>> {
	return Result.tryPromise({
		try: async () => {
			const gitignorePath = join(cwd, ".gitignore")
			if (!existsSync(gitignorePath)) return false

			const content = await readFile(gitignorePath, "utf-8")
			const lines = content.split("\n")

			const newLines = lines.filter((line) => {
				const trimmed = line.trim()
				return (
					trimmed !== DOCS_REPOS_ENTRY && trimmed !== "docs/repos" && trimmed !== MARKER_COMMENT
				)
			})

			const cleanedLines: string[] = []
			let prevWasBlank = false
			for (const line of newLines) {
				const isBlank = line.trim() === ""
				if (isBlank && prevWasBlank) continue
				cleanedLines.push(line)
				prevWasBlank = isBlank
			}

			const newContent = cleanedLines.join("\n")
			if (newContent !== content) {
				await writeFile(gitignorePath, newContent, "utf-8")
				return true
			}
			return false
		},
		catch: (e) => new Error(`Failed to update .gitignore: ${e}`),
	})
}
