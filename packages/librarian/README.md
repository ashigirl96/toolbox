# librarian

Fetch source code for packages and repositories to give AI coding agents deeper context.

## Install

Requires [Bun](https://bun.sh).

```bash
bun install
cd packages/librarian && bun link
```

## Usage

```bash
# Fetch source code (fetch is the default command)
librarian zod                       # npm package (auto-detects installed version)
librarian zod@3.22.0                # npm package at specific version
librarian @babel/core               # scoped npm package
librarian pypi:requests             # Python package from PyPI
librarian crates:serde              # Rust crate from crates.io
librarian vercel/ai                 # GitHub repository (default branch)
librarian vercel/ai@main            # GitHub repository at specific ref

# Get the absolute path (auto-fetches if missing)
librarian path zod
# /Users/you/project/docs/repos/github.com/colinhacks/zod

librarian path --install=false zod  # don't fetch, error if missing

# List all fetched sources
librarian list
librarian list --json

# Remove specific sources
librarian remove zod
librarian remove vercel/ai

# Clean all fetched sources
librarian clean
librarian clean --packages          # only packages
librarian clean --repos             # only repos
librarian clean --npm               # only npm packages
librarian clean --pypi              # only PyPI packages
librarian clean --crates            # only crates.io packages
```

## Where sources are stored

```
docs/
├── repos/
│   └── github.com/
│       └── colinhacks/
│           └── zod/            # cloned source code
├── sources.json                # index of fetched sources
└── settings.json               # user preferences
```

## Shell completions

```bash
# zsh
librarian completions zsh > ~/.zfunc/_librarian

# bash
librarian completions bash > /etc/bash_completion.d/librarian

# fish
librarian completions fish > ~/.config/fish/completions/librarian.fish
```

## Supported registries

| Registry  | Prefix                | Example                                |
| --------- | --------------------- | -------------------------------------- |
| npm       | _(default)_ or `npm:` | `librarian zod`, `librarian npm:react` |
| PyPI      | `pypi:` or `pip:`     | `librarian pypi:requests`              |
| crates.io | `crates:` or `cargo:` | `librarian crates:serde`               |
| Git repo  | `owner/repo` or URL   | `librarian vercel/ai`                  |

## Design decisions

- **No fallback on missing tags**: When a version or ref is specified and the corresponding git tag doesn't exist, librarian returns an error instead of silently cloning the default branch. This prevents AI agents from receiving incorrect source code.
- **Shared repos are always overwritten**: When multiple packages share the same repository, re-fetching always overwrites with the latest version and updates all entries in `sources.json`.
- **Clone-then-swap**: Clones to a temporary directory first, then swaps into place on success. If the clone fails, the existing checkout is preserved.
- **bun.lock support**: Version detection includes bun.lock (JSONC format) in addition to package-lock.json, pnpm-lock.yaml, and yarn.lock.

## Tech stack

- [Bun](https://bun.sh) — runtime
- [@bunli/core](https://bunli.dev) — CLI framework
- [better-result](https://better-result.dev) — Railway-oriented error handling (`Result.gen`)
- [simple-git](https://github.com/steveukx/git-js) — git operations
- [tsgo](https://github.com/nicolo-ribaudo/tc39-proposal-type-annotations) — type checking (`@typescript/native-preview`)
- [oxlint](https://oxc.rs) / [oxfmt](https://oxc.rs) — linting and formatting
