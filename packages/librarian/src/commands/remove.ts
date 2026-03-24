import { defineCommand } from "@bunli/core"
import { removeItems } from "../services/remove.service"

export default defineCommand({
	name: "remove",
	alias: "rm",
	description: "Remove fetched source code for packages or repos",
	handler: async ({ positional, colors }) => {
		if (positional.length === 0) {
			console.log("Usage: librarian remove <packages...>")
			return
		}

		const cwd = process.cwd()
		const { removed, notFound } = await removeItems(positional, cwd)

		for (const item of removed) {
			console.log(colors.green(`  Removed ${item}`))
		}

		for (const item of notFound) {
			console.log(colors.yellow(`  ${item} not found`))
		}

		console.log(
			`\nRemoved ${removed.length} source(s)${notFound.length > 0 ? `, ${notFound.length} not found` : ""}`,
		)
	},
})
