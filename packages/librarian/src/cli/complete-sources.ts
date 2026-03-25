/**
 * Handle the tab-completion protocol for commands that accept source names
 * (e.g. `librarian rm [tab]`).
 *
 * The completion protocol sends: `librarian complete -- <args...>`
 * where the last element is "" when the user pressed tab after a space.
 *
 * Output format (tab protocol):
 *   value\tdescription
 *   :directive   (4 = NoFileComp)
 */

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const COMMANDS_WITH_SOURCE_COMPLETIONS = new Set(["rm", "remove"])

/**
 * If the current invocation is a `complete --` protocol call for a command
 * that accepts source names, output completions and exit.
 * Returns without side-effects for all other invocations.
 */
export function tryCompleteSourceNames(cwd: string): void {
	// Must be: librarian complete -- <cmd> [args...]
	if (process.argv[2] !== "complete" || process.argv[3] !== "--") return

	const args = process.argv.slice(4)
	if (args.length < 1) return

	const cmdName = args[0]!
	if (!COMMANDS_WITH_SOURCE_COMPLETIONS.has(cmdName)) return

	// If the current word starts with "-", let the plugin handle flag completion
	const lastArg = args[args.length - 1]
	if (lastArg?.startsWith("-")) return

	// Determine the partial word being typed and already-selected items
	const isNewWord = lastArg === ""
	const partial = isNewWord ? "" : (args.length > 1 ? lastArg ?? "" : "")
	const alreadySelected = new Set(
		args.slice(1, isNewWord ? -1 : args.length - 1),
	)

	const sourcesPath = join(cwd, "docs", "sources.json")
	if (existsSync(sourcesPath)) {
		try {
			const data = JSON.parse(readFileSync(sourcesPath, "utf-8"))

			for (const pkg of data.packages ?? []) {
				const prefix = pkg.registry !== "npm" ? `${pkg.registry}:` : ""
				const name = `${prefix}${pkg.name}`
				if (!alreadySelected.has(name) && name.startsWith(partial)) {
					console.log(`${name}\t${pkg.registry} ${pkg.version}`)
				}
			}

			for (const repo of data.repos ?? []) {
				if (!alreadySelected.has(repo.name) && repo.name.startsWith(partial)) {
					console.log(`${repo.name}\trepo ${repo.version}`)
				}
			}
		} catch {
			// Ignore parse errors during completion
		}
	}

	console.log(":4") // NoFileComp directive
	process.exit(0)
}
