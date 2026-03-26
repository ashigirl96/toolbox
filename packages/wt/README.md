# wt

Interactive worktree/branch manager for zsh — navigate, create, delete worktrees and launch Claude Code sessions with a single keybinding.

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

| Key      | Action                                                                 |
| -------- | ---------------------------------------------------------------------- |
| `Enter`  | Worktree → cd. Branch → checkout. New → create worktree + action menu  |
| `ctrl+d` | Force delete worktree + branch                                         |
| `ctrl+o` | New → create worktree + action menu. Existing worktree → launch Claude |
| `Esc`    | Cancel (if you deleted the current worktree, returns to repo root)     |

`ctrl+d` cannot remove the main worktree (repo root). Checkout another branch/worktree first, then delete.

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

### Post-Create Action Menu

When a new worktree is created, you'll see a menu to choose how to open it:

```
Open worktree
  1) claude (template)   ← only shown when .wt/template exists
  2) claude
  3) cd
```

| Choice              | Action                                                              |
| ------------------- | ------------------------------------------------------------------- |
| `claude (template)` | Pipe rendered template into `claude --dangerously-skip-permissions` |
| `claude`            | Launch `claude --dangerously-skip-permissions`                      |
| `cd`                | Just cd into the worktree                                           |

## Template

Create `.wt/template` to define an initial prompt for Claude sessions. Use `$WT_NAME` as a placeholder for the worktree/branch name:

```
Start implementing the feature for branch $WT_NAME
```

When "claude (template)" is selected, `$WT_NAME` is replaced with the actual worktree name and piped into Claude:

```bash
echo 'Start implementing the feature for branch fix-auth' | claude --dangerously-skip-permissions
```

## CLI

```
wt init [--replace]        Generate .wt/setup hook template
wt cd [name]               cd into worktree (no args = repo root)
wt merge [name] [--squash] Merge worktree branch into main checkout
wt rm [name] [-f]          Remove worktree + branch
```

### `wt merge`

Merge a worktree branch into the currently checked-out branch in the main repo:

```bash
wt merge fix-auth            # regular merge
wt merge fix-auth --squash   # squash all commits into one staged changeset
wt merge --squash            # auto-detect branch from current worktree
```

With `--squash`, changes are staged but not committed, so you can review and write a clean commit message. A typical workflow:

```bash
wt merge fix-auth --squash
git commit -m "fix auth token refresh"
wt rm fix-auth
```

## How It Works

- Worktrees live under `.worktrees/<branch>/` in the repo root
- fzf handles the interactive list with `--expect` for per-key actions
- gum provides rich input (new worktree name) and spinner (deletion)
- Result is passed to a zle widget via fd3 + tmpfile to avoid zsh xtrace pollution

## Acknowledgements

Inspired by [cmux](https://github.com/craigsc/cmux).

## License

MIT
