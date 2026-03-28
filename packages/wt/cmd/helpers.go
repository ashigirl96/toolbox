package cmd

import (
	"fmt"
	"os/exec"
	"path/filepath"
	"strings"
)

// findRepoRootForCLI resolves the git repository root via git CLI.
func findRepoRootForCLI() (string, error) {
	out, err := exec.Command("git", "rev-parse", "--git-common-dir").Output()
	if err != nil {
		return "", fmt.Errorf("not in a git repository")
	}
	gitDir := strings.TrimSpace(string(out))
	abs, err := filepath.Abs(gitDir)
	if err != nil {
		return "", err
	}
	return filepath.Dir(abs), nil
}
