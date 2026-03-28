package cmd

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/spf13/cobra"

	gitpkg "github.com/ashigirl96/toolbox/packages/wt/internal/git"
)

var squashFlag bool

var mergeCmd = &cobra.Command{
	Use:   "merge [branch]",
	Short: "Merge a worktree branch into current HEAD",
	Args:  cobra.MaximumNArgs(1),
	RunE: func(cmd *cobra.Command, args []string) error {
		repoRoot, err := findRepoRootForCLI()
		if err != nil {
			return err
		}

		var branch string
		if len(args) > 0 {
			branch = args[0]
		} else {
			// Auto-detect from cwd if inside .worktrees/
			cwd, _ := os.Getwd()
			rel, err := filepath.Rel(filepath.Join(repoRoot, ".worktrees"), cwd)
			if err != nil || strings.HasPrefix(rel, "..") {
				return fmt.Errorf("specify a branch name or run from inside a worktree")
			}
			branch = strings.SplitN(rel, string(filepath.Separator), 2)[0]
		}

		repo, err := gitpkg.Open(repoRoot)
		if err != nil {
			return err
		}

		// Check for uncommitted changes in the merge source
		summary, _, err := gitpkg.StatusDetail(filepath.Join(repoRoot, ".worktrees", branch))
		if err == nil && summary != "clean" {
			return fmt.Errorf("worktree %q has uncommitted changes: %s", branch, summary)
		}

		if err := repo.Merge(branch, squashFlag); err != nil {
			return err
		}

		if squashFlag {
			fmt.Fprintf(os.Stderr, "Squash-merged %s (changes staged, not committed)\n", branch)
		} else {
			fmt.Fprintf(os.Stderr, "Merged %s\n", branch)
		}
		return nil
	},
}

func init() {
	mergeCmd.Flags().BoolVar(&squashFlag, "squash", false, "Squash merge (stage without committing)")
	rootCmd.AddCommand(mergeCmd)
}
