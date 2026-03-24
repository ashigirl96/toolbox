## Monorepo Structure

- Runtime: Bun
- Workspace manager: Bun workspaces

| Package   | Path                 | Description                                                                                         |
| --------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| hx        | `packages/hx`        | Claude Code hooks toolkit — write hook definitions in TypeScript and compile to settings.local.json |
| librarian | `packages/librarian` | CLI to fetch package source code and provide context to AI coding agents                            |
| wt        | `packages/wt`        | Interactive worktree/branch manager using fzf + gum                                                 |

## Package Isolation

Packages have no dependencies on each other. When working inside a specific package, do NOT read or reference code from other packages. Only cross-reference when explicitly asked.
