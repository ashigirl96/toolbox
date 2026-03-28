## Monorepo Structure

- Runtime: Bun
- Workspace manager: Bun workspaces

| Package   | Path                 | Description                                                                                         |
| --------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| hx        | `packages/hx`        | Claude Code hooks toolkit — write hook definitions in TypeScript and compile to settings.local.json |
| librarian | `packages/librarian` | CLI to fetch package source code and provide context to AI coding agents                            |
| wt        | `packages/wt`        | Interactive worktree/branch manager using fzf + gum                                                 |

## Directory Roles

- **`packages/`** — Production tools that are actively used.
- **`experiments/`** — Prototypes, investigations, and experimental ideas. Same structure as `packages/` (each subdirectory is independent), but not necessarily stable or published.

## Working Directory Context

Developers work inside individual package or experiment directories (e.g. `packages/hx`, `experiments/foo`), not the repository root. Determine the current working directory and scope your understanding — file reads, searches, and suggestions — to that directory.

- **cwd is a package/experiment directory** → Focus on that directory only. Treat it as the primary context.
- **cwd is the repository root** → The task likely involves cross-cutting concerns: CI/CD, workspace config, dependency management, or changes that affect multiple packages.

## Package Isolation

Packages and experiments have no dependencies on each other. When working inside a specific directory, do NOT read or reference code from other directories. Only cross-reference when explicitly asked.
