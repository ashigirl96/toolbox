# wt

Interactive worktree/branch manager — navigate, create, delete worktrees and launch Claude Code sessions with a single keybinding.

Built with [Bubble Tea](https://github.com/charmbracelet/bubbletea), [go-git](https://github.com/go-git/go-git), and [Cobra](https://github.com/spf13/cobra).

```
ctrl+q → pick a worktree or branch → done
```

## Install

### Build from source

```bash
cd packages/wt
go build -o wt-bin .
```

### Shell integration

Add to your `.zshrc`:

```bash
# Put wt-bin on PATH (adjust to your build location)
export PATH="$PATH:/path/to/packages/wt"

# Load wt function + ctrl+q keybinding
source /path/to/packages/wt/wt.zsh
```

Restart your shell or run `source ~/.zshrc`.

### Optional dependencies

- [gh](https://cli.github.com/) — PR status badges in the list
- [Claude Code](https://claude.ai/code) — `ctrl+o` launches Claude in a worktree

## Quick Start

Press **ctrl+q** inside a git repo, or run `wt`:

```
 enter select │ C-d delete │ C-o claude │ / filter │ C-n/C-p up/down │ esc quit
┌─────────── List ───────────┬──────────── Preview ────────────┐
│  main              [#42]   │ Worktree: main                  │
│  test                      │ Path: /repo                     │
│  * wt-claude       🤖1    │ Status: 27 untracked            │
│  wt-codex                  │                                 │
│  + New worktree            │ --- Commits ---                 │
│                            │ 1e8ea7f feat(wt): highlight ... │
│                            │ e37b410 chore(wt): add .git ... │
└────────────────────────────┴─────────────────────────────────┘
```

### Color legend

| Color  | Meaning                      |
| ------ | ---------------------------- |
| Yellow | Default branch (main/master) |
| Teal   | Current worktree (your cwd)  |
| White  | Other worktrees              |
| Gray   | Branches (not checked out)   |
| Green  | + New worktree               |

### Keybindings

| Key                 | Action                                               |
| ------------------- | ---------------------------------------------------- |
| `Enter`             | WT → cd, Branch → checkout, New → create worktree    |
| `ctrl+d`            | Delete worktree + branch (async, cannot delete main) |
| `ctrl+o`            | WT → launch Claude, New → create + launch Claude     |
| `/`                 | Fuzzy filter                                         |
| `ctrl+n` / `ctrl+p` | Navigate down / up                                   |
| `esc` / `ctrl+c`    | Quit                                                 |

## CLI

```bash
wt                         # Launch TUI (same as ctrl+q)
wt init [--replace]        # Generate .wt/setup hook template
wt cd [name]               # cd into worktree (no args = repo root)
wt rm [name] [-f]          # Remove worktree + branch
wt merge [name] [--squash] # Merge worktree branch into current checkout
wt completion zsh           # Generate zsh completion script
```

### `wt merge`

```bash
wt merge fix-auth            # regular merge
wt merge fix-auth --squash   # squash into staged changeset
wt merge --squash            # auto-detect branch from cwd
```

With `--squash`, changes are staged but not committed:

```bash
wt merge fix-auth --squash
git commit -m "fix auth token refresh"
wt rm fix-auth -f
```

## Setup Hook

```bash
wt init
```

Creates `.wt/setup` — runs automatically after a new worktree is created:

```bash
#!/bin/bash
REPO_ROOT="$(git rev-parse --git-common-dir | xargs dirname)"
ln -sf "$REPO_ROOT/.env" .env
npm ci
```

## Template

Create `.wt/template` to set an initial Claude prompt. `$WT_NAME` is replaced with the worktree name:

```
Start implementing the feature for branch $WT_NAME
```

When creating a worktree, the post-create menu offers:

| Choice            | Action                                                             |
| ----------------- | ------------------------------------------------------------------ |
| cd                | cd into the worktree                                               |
| claude            | Launch `claude --dangerously-skip-permissions`                     |
| claude (template) | Pipe rendered template into Claude (only if `.wt/template` exists) |

## Architecture

- **TUI**: Bubble Tea v2 with custom item delegate for per-type coloring
- **Git operations**: go-git v6 for branch list/delete, commit log, status; git CLI for worktree add/remove, merge
- **Async deletion**: `tea.Cmd` goroutines with live list refresh
- **Shell integration**: Go binary renders to `/dev/tty`, result string goes to stdout, thin zsh wrapper evals it
- **Data loading**: 4 concurrent goroutines (worktrees, branches, PRs, agents)

## Acknowledgements

Inspired by [cmux](https://github.com/craigsc/cmux).

## License

MIT
