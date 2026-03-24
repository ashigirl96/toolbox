import { defineCommand, option } from "@bunli/core"
import { z } from "zod"
import { listAll } from "../services/list.service"
import type { Registry } from "../lib/types"

const REGISTRY_LABELS: Record<Registry, string> = {
	npm: "npm",
	pypi: "PyPI",
	crates: "crates.io",
}

export default defineCommand({
	name: "list",
	description: "List all fetched package sources",
	options: {
		json: option(z.coerce.boolean().default(false), {
			description: "Output as JSON",
		}),
	},
	handler: async ({ flags }) => {
		const cwd = process.cwd()
		const sources = await listAll(cwd)

		const totalCount = sources.packages.length + sources.repos.length

		if (flags.json) {
			console.log(JSON.stringify(sources, null, 2))
			return
		}

		if (totalCount === 0) {
			console.log("No sources fetched yet.")
			console.log("\nUse `librarian <package>` to fetch source code.")
			console.log("Use `librarian <owner>/<repo>` to fetch a GitHub repository.")
			console.log("\nSupported registries:")
			console.log("  npm:      librarian zod, librarian npm:react")
			console.log("  PyPI:     librarian pypi:requests")
			console.log("  crates:   librarian crates:serde")
			return
		}

		const packagesByRegistry: Record<Registry, typeof sources.packages> = {
			npm: [],
			pypi: [],
			crates: [],
		}

		for (const pkg of sources.packages) {
			packagesByRegistry[pkg.registry].push(pkg)
		}

		const registries: Registry[] = ["npm", "pypi", "crates"]
		let hasDisplayedPackages = false

		for (const registry of registries) {
			const packages = packagesByRegistry[registry]
			if (packages.length === 0) continue

			if (hasDisplayedPackages) console.log("")
			console.log(`${REGISTRY_LABELS[registry]} Packages:\n`)
			hasDisplayedPackages = true

			for (const source of packages) {
				const date = new Date(source.fetchedAt)
				const formattedDate = date.toLocaleDateString("en-US", {
					year: "numeric",
					month: "short",
					day: "numeric",
				})

				console.log(`  ${source.name}@${source.version}`)
				console.log(`    Path: docs/${source.path}`)
				console.log(`    Fetched: ${formattedDate}`)
				console.log("")
			}
		}

		if (sources.repos.length > 0) {
			if (hasDisplayedPackages) console.log("")
			console.log("Repositories:\n")

			for (const source of sources.repos) {
				const date = new Date(source.fetchedAt)
				const formattedDate = date.toLocaleDateString("en-US", {
					year: "numeric",
					month: "short",
					day: "numeric",
				})

				console.log(`  ${source.name}@${source.version}`)
				console.log(`    Path: docs/${source.path}`)
				console.log(`    Fetched: ${formattedDate}`)
				console.log("")
			}
		}

		const registryCounts = registries
			.map((reg) => {
				const count = packagesByRegistry[reg].length
				return count > 0 ? `${count} ${REGISTRY_LABELS[reg]}` : null
			})
			.filter(Boolean)
			.join(", ")

		const summary = [
			registryCounts ? `${sources.packages.length} package(s) (${registryCounts})` : null,
			sources.repos.length > 0 ? `${sources.repos.length} repo(s)` : null,
		]
			.filter(Boolean)
			.join(", ")

		console.log(`Total: ${summary}`)
	},
})
