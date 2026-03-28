package git

import (
	"fmt"
	"os/exec"
	"strings"
)

// Merge merges the given branch into the current HEAD branch using git CLI.
// If squash is true, uses --squash (stages changes without committing).
func (r *Repo) Merge(branch string, squash bool) error {
	args := []string{"-C", r.root, "merge"}
	if squash {
		args = append(args, "--squash")
	}
	args = append(args, branch)

	cmd := exec.Command("git", args...)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("git merge failed: %s: %w", strings.TrimSpace(string(out)), err)
	}
	return nil
}
