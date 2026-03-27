import { defineCommand, option } from "@bunli/core"
import { z } from "zod"
import { join } from "node:path"
import { resolveAll } from "@/services/resolve.service"
import { getDocsDir } from "@/lib/paths"
import { createSpinner, c } from "@/lib/spinner"

export default defineCommand({
	name: "fetch",
	description: "Fetch source code for packages or repositories",
	options: {
		modify: option(z.coerce.boolean().default(false), {
			description: "Allow modifying .gitignore and tsconfig.json",
			short: "m",
		}),
		force: option(z.coerce.boolean().default(false), {
			description: "Re-fetch even if already cached",
			short: "f",
		}),
	},
	handler: async ({ flags, positional }) => {
		if (positional.length === 0) {
			console.error("Usage: librarian [fetch] <packages...>")
			console.error()
			console.error("Examples:")
			console.error("  librarian zod                    # npm package")
			console.error("  librarian pypi:requests           # Python package")
			console.error("  librarian crates:serde            # Rust crate")
			console.error("  librarian vercel/ai               # GitHub repo")
			console.error("  librarian vercel/ai@main          # GitHub repo at ref")
			return
		}

		const cwd = process.cwd()
		const docsDir = getDocsDir(cwd)
		const spin = createSpinner()

		const { succeeded, failed } = await resolveAll(positional, {
			cwd,
			force: flags.force,
			allowModifications: flags.modify || undefined,
			onLog: (msg) => spin.start(msg),
		})

		for (const result of succeeded) {
			if (result.hint) {
				process.stderr.write(`${c.yellow(result.hint)}\n`)
			}
			if (result.action === "cached") {
				spin.succeed(
					c.dim(`${result.identifier}@${result.version} -> docs/${result.path} (cached)`),
				)
			} else {
				spin.succeed(c.green(`${result.identifier}@${result.version} -> docs/${result.path}`))
			}
			// stdout: absolute path only (for $(librarian zod) usage)
			console.log(join(docsDir, result.path))
		}

		for (const { spec, error } of failed) {
			spin.fail(c.red(`${spec}: ${error._tag} - ${error.message}`))
		}

		process.stderr.write(`\nDone: ${succeeded.length} succeeded, ${failed.length} failed\n`)
	},
})
