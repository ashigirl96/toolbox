import { join } from "node:path"

const DOCS_DIR = "docs"
const REPOS_DIR = "repos"
const SOURCES_FILE = "sources.json"
const SETTINGS_FILE = "settings.json"

export function getDocsDir(cwd: string = process.cwd()): string {
	return join(cwd, DOCS_DIR)
}

export function getReposDir(cwd: string = process.cwd()): string {
	return join(getDocsDir(cwd), REPOS_DIR)
}

export function getSourcesPath(cwd: string = process.cwd()): string {
	return join(getDocsDir(cwd), SOURCES_FILE)
}

export function getSettingsPath(cwd: string = process.cwd()): string {
	return join(getDocsDir(cwd), SETTINGS_FILE)
}

export function getRepoPath(displayName: string, cwd: string = process.cwd()): string {
	return join(getReposDir(cwd), displayName)
}

export function getRepoRelativePath(displayName: string): string {
	return `${REPOS_DIR}/${displayName}`
}

export function parseRepoUrl(url: string): { host: string; owner: string; repo: string } | null {
	const httpsMatch = url.match(/^https?:\/\/([^/]+)\/(.+?)(?:\.git)?$/)
	if (httpsMatch) {
		const pathParts = httpsMatch[2]!.split("/")
		if (pathParts.length < 2) return null
		return {
			host: httpsMatch[1]!,
			owner: pathParts.slice(0, -1).join("/"),
			repo: pathParts.at(-1)!,
		}
	}

	const sshMatch = url.match(/^git@([^:]+):(.+?)(?:\.git)?$/)
	if (sshMatch) {
		const pathParts = sshMatch[2]!.split("/")
		if (pathParts.length < 2) return null
		return {
			host: sshMatch[1]!,
			owner: pathParts.slice(0, -1).join("/"),
			repo: pathParts.at(-1)!,
		}
	}

	return null
}

export function getRepoDisplayName(repoUrl: string): string | null {
	const parsed = parseRepoUrl(repoUrl)
	if (!parsed) return null
	return `${parsed.host}/${parsed.owner}/${parsed.repo}`
}
