#!/usr/bin/env bun

import { createCLI } from "@bunli/core"
import { completionsPlugin } from "@bunli/plugin-completions"
import { join } from "node:path"
import fetchCommand from "./commands/fetch"
import listCommand from "./commands/list"
import removeCommand from "./commands/remove"
import cleanCommand from "./commands/clean"
import pathCommand from "./commands/path"

// Make `librarian zod` work as `librarian fetch zod`
const subcommands = new Set([
	"fetch",
	"list",
	"remove",
	"rm",
	"clean",
	"path",
	"completions",
	"complete",
	"help",
	"--help",
	"-h",
	"--version",
	"-v",
])
const firstArg = process.argv[2]
if (firstArg && !subcommands.has(firstArg) && !firstArg.startsWith("-")) {
	process.argv.splice(2, 0, "fetch")
}

// @bunli/core always loads bunli.config.ts from process.cwd().
// When run from a directory with a foreign bunli.config.ts (e.g. hx-cli),
// this causes ConfigLoadError. Temporarily switch to our own package dir.
const packageRoot = join(import.meta.dir, "../..")
const userCwd = process.cwd()
process.chdir(packageRoot)

const cli = await createCLI({
	name: "librarian",
	version: "0.1.0",
	description: "Fetch source code for packages to give coding agents deeper context",
	plugins: [
		completionsPlugin({
			commandName: "librarian",
			generatedPath: join(packageRoot, ".bunli/commands.gen.ts"),
		}),
	],
})

// Restore original CWD so commands can resolve paths correctly
process.chdir(userCwd)

cli.command(fetchCommand)
cli.command(listCommand)
cli.command(removeCommand)
cli.command(cleanCommand)
cli.command(pathCommand)

await cli.run()
