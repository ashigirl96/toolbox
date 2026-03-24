# wt

Interactive worktree/branch manager for zsh — navigate, create, delete worktrees and launch Claude Code sessions with a single keybinding.

Inspired by [cmux](https://github.com/craigsc/cmux).

```
ctrl+q → pick a worktree or branch → done
```

## Prerequisites

- [fzf](https://github.com/junegunn/fzf)
- [gum](https://github.com/charmbracelet/gum) (optional — richer input/spinner UX)

## Install

Source `wt.sh` in your `.zshrc` or zsh plugin:

```bash
source /path/to/wt.sh
```

## Quick Start

Press `ctrl+q` anywhere inside a git repo. You'll see an interactive list:

```
┌ enter:select  C-d:delete  C-o:claude  esc:cancel ┐
│ * main        ~/repo                    a3f2c1d   │ ← worktree (current)
│   feature-x   ~/repo/.worktrees/...     1b4e8f7   │ ← worktree
│   develop                                          │ ← branch
│ + New worktree                                     │
└───────────────────────────────────────────────────┘
```

| Key | Action |
|-----|--------|
| `Enter` | Worktree → cd. Branch → checkout. New → create worktree |
| `ctrl+d` | Force delete worktree + branch |
| `ctrl+o` | cd into worktree and launch `claude --dangerously-skip-permissions` |
| `Esc` | Cancel (if you deleted the current worktree, returns to repo root) |

Right pane shows `git status` and recent commits for the focused item.

## Setup Hook

```bash
wt init
```

Creates `.wt/setup` — a script that runs automatically when a new worktree is created (symlink secrets, install deps, etc.). Edit it to fit your project:

```bash
#!/bin/bash
REPO_ROOT="$(git rev-parse --git-common-dir | xargs dirname)"
ln -sf "$REPO_ROOT/.env" .env
npm ci
```

## CLI

```
wt init [--replace]   Generate .wt/setup hook template
wt cd [name]          cd into worktree (no args = repo root)
wt rm [name] [-f]     Remove worktree + branch
```

## How It Works

- Worktrees live under `.worktrees/<branch>/` in the repo root
- fzf handles the interactive list with `--expect` for per-key actions
- gum provides rich input (new worktree name) and spinner (deletion)
- Result is passed to a zle widget via fd3 + tmpfile to avoid zsh xtrace pollution

## License

MIT
