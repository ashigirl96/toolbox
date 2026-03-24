import { defineConfig } from "@bunli/core"

export default defineConfig({
	name: "librarian",
	version: "0.1.0",
	description: "Fetch source code for packages to give coding agents deeper context",
	commands: {
		entry: "./cli.ts",
		directory: "./src/commands",
	},
})
