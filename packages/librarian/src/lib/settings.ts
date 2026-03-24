import { readFile, writeFile, mkdir } from "node:fs/promises"
import { existsSync } from "node:fs"
import { Result } from "better-result"
import { getDocsDir, getSettingsPath } from "./paths"
import type { Settings } from "./types"

export function readSettings(cwd: string = process.cwd()): Promise<Result<Settings, Error>> {
	return Result.tryPromise({
		try: async () => {
			const settingsPath = getSettingsPath(cwd)
			if (!existsSync(settingsPath)) {
				return {}
			}
			const content = await readFile(settingsPath, "utf-8")
			return JSON.parse(content) as Settings
		},
		catch: (e) => new Error(`Failed to read settings: ${e}`),
	})
}

export function writeSettings(
	settings: Settings,
	cwd: string = process.cwd(),
): Promise<Result<void, Error>> {
	return Result.tryPromise({
		try: async () => {
			const docsDir = getDocsDir(cwd)
			if (!existsSync(docsDir)) {
				await mkdir(docsDir, { recursive: true })
			}
			const settingsPath = getSettingsPath(cwd)
			await writeFile(settingsPath, JSON.stringify(settings, null, 2) + "\n", "utf-8")
		},
		catch: (e) => new Error(`Failed to write settings: ${e}`),
	})
}

export async function getFileModificationPermission(
	cwd: string = process.cwd(),
): Promise<boolean | undefined> {
	const result = await readSettings(cwd)
	if (result.isErr()) return undefined
	return result.unwrap().allowFileModifications
}

export async function setFileModificationPermission(
	allowed: boolean,
	cwd: string = process.cwd(),
): Promise<void> {
	const settingsResult = await readSettings(cwd)
	const settings = settingsResult.isOk() ? settingsResult.unwrap() : {}
	settings.allowFileModifications = allowed
	await writeSettings(settings, cwd)
}
