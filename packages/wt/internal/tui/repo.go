package tui

import (
	"fmt"
	"os/exec"
	"path/filepath"
	"strings"
)

// findRepoRootCLI finds the git repository root using git CLI.
// This resolves through worktree links to the common git directory.
func findRepoRootCLI() (string, error) {
	out, err := exec.Command("git", "rev-parse", "--git-common-dir").Output()
	if err != nil {
		return "", fmt.Errorf("git rev-parse failed: %w", err)
	}
	gitDir := strings.TrimSpace(string(out))

	// Resolve to absolute path
	abs, err := filepath.Abs(gitDir)
	if err != nil {
		return "", err
	}

	// The repo root is the parent of the .git directory
	return filepath.Dir(abs), nil
}
