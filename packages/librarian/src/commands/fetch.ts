import { defineCommand, option } from "@bunli/core"
import { z } from "zod"
import { fetchAll } from "../services/fetch.service"
import { createSpinner, c } from "../lib/spinner"

export default defineCommand({
	name: "fetch",
	description: "Fetch source code for packages or repositories",
	options: {
		modify: option(z.coerce.boolean().default(false), {
			description: "Allow modifying .gitignore and tsconfig.json",
			short: "m",
		}),
	},
	handler: async ({ flags, positional }) => {
		if (positional.length === 0) {
			console.log("Usage: librarian [fetch] <packages...>")
			console.log()
			console.log("Examples:")
			console.log("  librarian zod                    # npm package")
			console.log("  librarian pypi:requests           # Python package")
			console.log("  librarian crates:serde            # Rust crate")
			console.log("  librarian vercel/ai               # GitHub repo")
			console.log("  librarian vercel/ai@main          # GitHub repo at ref")
			return
		}

		const cwd = process.cwd()
		const spin = createSpinner()

		const { succeeded, failed } = await fetchAll(positional, {
			cwd,
			allowModifications: flags.modify || undefined,
			onLog: (msg) => spin.start(msg),
		})

		for (const source of succeeded) {
			spin.succeed(c.green(`${source.identifier}@${source.version} -> docs/${source.path}`))
		}

		for (const { spec, error } of failed) {
			spin.fail(c.red(`${spec}: ${error._tag} - ${error.message}`))
		}

		console.log(`\nDone: ${succeeded.length} succeeded, ${failed.length} failed`)
	},
})
