package shell

// SetupTemplate is the default .wt/setup hook content.
const SetupTemplate = `#!/bin/bash
# This script runs after a new worktree is created.
# Working directory is set to the new worktree.
# Environment variables:
#   WT_NAME - the worktree name
#   WT_DIR  - the worktree directory path

# Example: symlink environment files
# ln -sf "$WT_DIR/../main/.env" .env

# Example: install dependencies
# npm ci
`
