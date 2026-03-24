import { execSync } from "node:child_process"
import { readdirSync } from "node:fs"
import { join } from "node:path"
import { defineExtension, deny, addContext } from "@dawkinsuke/hooks"

// ── Helpers ─────────────────────────────────────

function getPackageNames(): string[] {
	const packagesDir = join(process.cwd(), "packages")
	try {
		return readdirSync(packagesDir, { withFileTypes: true })
			.filter((d) => d.isDirectory())
			.map((d) => d.name)
	} catch {
		return []
	}
}

function classifyFile(filePath: string, packages: string[]): string {
	for (const pkg of packages) {
		if (filePath.startsWith(`packages/${pkg}/`)) return pkg
	}
	return "root"
}

function groupStagedFiles(): Map<string, string[]> {
	const staged = execSync("git diff --cached --name-only", {
		encoding: "utf-8",
	})
	const packages = getPackageNames()
	const groups = new Map<string, string[]>()

	for (const file of staged.split("\n").filter(Boolean)) {
		const scope = classifyFile(file, packages)
		if (!groups.has(scope)) groups.set(scope, [])
		groups.get(scope)!.push(file)
	}

	return groups
}

function formatFileList(groups: Map<string, string[]>): string {
	const lines: string[] = []
	for (const [scope, files] of groups) {
		const label = scope === "root" ? "root" : `packages/${scope}`
		lines.push(`- **${label}**: ${files.join(", ")}`)
	}
	return lines.join("\n")
}

// ── Extension ───────────────────────────────────

export default defineExtension((cc) => {
	cc.on("PreToolUse", "Bash", async (input) => {
		const command = input.tool_input.command as string | undefined
		if (!command || !/git\s+commit/.test(command)) return

		const groups = groupStagedFiles()

		if (groups.size === 0) return

		// Multiple scopes staged → deny and request split
		if (groups.size > 1) {
			const scopes = [...groups.keys()]
			return deny(
				[
					`複数スコープのファイルがステージされています: ${scopes.join(", ")}`,
					"",
					"パッケージ/rootごとに分割してコミットしてください。",
					"各コミットは `type(scope): description` 形式で、scopeにはパッケージ名またはrootを使ってください。",
					"",
					"ステージ済みファイル:",
					formatFileList(groups),
					"",
					"手順: 一旦 `git reset HEAD` でアンステージし、スコープごとに `git add` → `git commit` を繰り返してください。",
				].join("\n"),
			)
		}

		// Single scope → add context with the proper commit format
		const [scope, files] = [...groups.entries()][0]
		const scopeLabel = scope === "root" ? "root" : scope
		return addContext(
			[
				`コミット対象はすべて **${scopeLabel}** スコープです。`,
				`コミットメッセージは \`type(${scopeLabel}): description\` 形式にしてください。`,
				"(例: feat(hx): add new guard pattern, fix(root): update biome config)",
				"",
				"ステージ済みファイル:",
				files.map((f) => `- ${f}`).join("\n"),
			].join("\n"),
		)
	})
})
