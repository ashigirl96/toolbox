import { readSources } from "../lib/sources"
import type { Sources } from "../lib/types"

export async function listAll(cwd: string): Promise<Sources> {
	const result = await readSources(cwd)
	if (result.isErr()) {
		return { packages: [], repos: [] }
	}
	return result.unwrap()
}
