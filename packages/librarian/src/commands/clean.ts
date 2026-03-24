import { defineCommand, option } from "@bunli/core"
import { z } from "zod"
import { cleanSources } from "../services/clean.service"
import type { Registry } from "../lib/types"

export default defineCommand({
	name: "clean",
	description: "Remove all fetched packages and/or repos",
	options: {
		packages: option(z.coerce.boolean().default(false), {
			description: "Only remove packages (all registries)",
		}),
		repos: option(z.coerce.boolean().default(false), {
			description: "Only remove repos",
		}),
		npm: option(z.coerce.boolean().default(false), {
			description: "Only remove npm packages",
		}),
		pypi: option(z.coerce.boolean().default(false), {
			description: "Only remove PyPI packages",
		}),
		crates: option(z.coerce.boolean().default(false), {
			description: "Only remove crates.io packages",
		}),
	},
	handler: async ({ flags, colors }) => {
		const cwd = process.cwd()

		let registry: Registry | undefined
		if (flags.npm) registry = "npm"
		else if (flags.pypi) registry = "pypi"
		else if (flags.crates) registry = "crates"

		const result = await cleanSources({
			cwd,
			packages: flags.packages || !!registry,
			repos: flags.repos,
			registry,
		})

		if (result.packagesRemoved > 0) {
			const label = registry ? `${registry} ` : ""
			console.log(colors.green(`Removed ${result.packagesRemoved} ${label}package(s)`))
		}

		if (result.reposRemoved > 0) {
			console.log(colors.green(`Removed ${result.reposRemoved} repo(s)`))
		}

		const total = result.packagesRemoved + result.reposRemoved
		if (total === 0) {
			console.log("Nothing to clean")
		} else {
			console.log(`\nCleaned ${total} source(s)`)
		}
	},
})
