import { readFile, writeFile } from "node:fs/promises"
import { join, dirname } from "node:path"
import { existsSync } from "node:fs"
import { mkdir } from "node:fs/promises"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { homedir } from "node:os"
import { Result } from "better-result"

const execFileAsync = promisify(execFile)

const DOCS_REPOS_ENTRY = "docs/repos/"
const GLOBAL_DOCS_REPOS_ENTRY = "**/docs/repos/"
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

async function getGlobalGitignorePath(): Promise<string> {
	try {
		const { stdout } = await execFileAsync("git", ["config", "--global", "core.excludesFile"])
		const configured = stdout.trim()
		if (configured) {
			// Expand ~ to home directory
			return configured.startsWith("~") ? join(homedir(), configured.slice(1)) : configured
		}
	} catch {
		// Not configured — use default
	}
	const xdgConfig = process.env.XDG_CONFIG_HOME || join(homedir(), ".config")
	return join(xdgConfig, "git", "ignore")
}

export async function ensureGlobalGitignore(): Promise<boolean> {
	const globalIgnorePath = await getGlobalGitignorePath()

	if (existsSync(globalIgnorePath)) {
		const content = await readFile(globalIgnorePath, "utf-8")
		const hasEntry = content.split("\n").some((line) => {
			const trimmed = line.trim()
			return (
				trimmed === GLOBAL_DOCS_REPOS_ENTRY ||
				trimmed === DOCS_REPOS_ENTRY ||
				trimmed === "docs/repos"
			)
		})
		if (hasEntry) return false

		let updated = content
		if (updated.length > 0 && !updated.endsWith("\n")) {
			updated += "\n"
		}
		if (updated.trim().length > 0) {
			updated += "\n"
		}
		updated += `${MARKER_COMMENT}\n${GLOBAL_DOCS_REPOS_ENTRY}\n`
		await writeFile(globalIgnorePath, updated, "utf-8")
		return true
	}

	// File doesn't exist — create it with parent directories
	await mkdir(dirname(globalIgnorePath), { recursive: true })
	await writeFile(globalIgnorePath, `${MARKER_COMMENT}\n${GLOBAL_DOCS_REPOS_ENTRY}\n`, "utf-8")
	return true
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
