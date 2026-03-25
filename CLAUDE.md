## Monorepo Structure

- Runtime: Bun
- Workspace manager: Bun workspaces

| Package   | Path                 | Description                                                                                         |
| --------- | -------------------- | --------------------------------------------------------------------------------------------------- |
| hx        | `packages/hx`        | Claude Code hooks toolkit — write hook definitions in TypeScript and compile to settings.local.json |
| librarian | `packages/librarian` | CLI to fetch package source code and provide context to AI coding agents                            |
| wt        | `packages/wt`        | Interactive worktree/branch manager using fzf + gum                                                 |

## Working Directory Context

Developers work inside individual package directories (e.g. `packages/hx`), not the repository root. Determine the current working directory and scope your understanding — file reads, searches, and suggestions — to that package.

- **cwd is a package directory** → Focus on that package only. Treat it as the primary context.
- **cwd is the repository root** → The task likely involves cross-cutting concerns: CI/CD, workspace config, dependency management, or changes that affect multiple packages.

## Package Isolation

Packages have no dependencies on each other. When working inside a specific package, do NOT read or reference code from other packages. Only cross-reference when explicitly asked.
