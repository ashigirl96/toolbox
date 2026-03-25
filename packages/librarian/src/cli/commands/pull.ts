import { defineCommand } from "@bunli/core"
import { pullMissing } from "@/services/fetch.service"
import { createSpinner, c } from "@/lib/spinner"

export default defineCommand({
	name: "pull",
	description: "Re-fetch sources listed in sources.json whose directories are missing",
	handler: async () => {
		const cwd = process.cwd()
		const spin = createSpinner()

		const { succeeded, failed, skipped } = await pullMissing({
			cwd,
			onLog: (msg) => spin.start(msg),
		})

		for (const source of succeeded) {
			spin.succeed(c.green(`${source.identifier}@${source.version} -> docs/${source.path}`))
		}

		for (const { spec, error } of failed) {
			spin.fail(c.red(`${spec}: ${error._tag} - ${error.message}`))
		}

		if (succeeded.length === 0 && failed.length === 0) {
			spin.stop()
			console.log("All sources are already present on disk.")
		} else {
			console.log(
				`\nDone: ${succeeded.length} fetched, ${failed.length} failed, ${skipped} already present`,
			)
		}
	},
})
