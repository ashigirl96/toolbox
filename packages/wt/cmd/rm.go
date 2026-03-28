package cmd

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/spf13/cobra"

	gitpkg "github.com/ashigirl96/toolbox/packages/wt/internal/git"
)

var forceFlag bool

var rmCmd = &cobra.Command{
	Use:   "rm [name]",
	Short: "Remove a worktree and its branch",
	Args:  cobra.MaximumNArgs(1),
	RunE: func(cmd *cobra.Command, args []string) error {
		repoRoot, err := findRepoRootForCLI()
		if err != nil {
			return err
		}

		var name string
		if len(args) > 0 {
			name = args[0]
		} else {
			// Auto-detect from cwd if inside .worktrees/
			cwd, _ := os.Getwd()
			rel, err := filepath.Rel(filepath.Join(repoRoot, ".worktrees"), cwd)
			if err != nil || strings.HasPrefix(rel, "..") {
				return fmt.Errorf("specify a worktree name or run from inside a worktree")
			}
			name = strings.SplitN(rel, string(filepath.Separator), 2)[0]
		}

		wtDir := filepath.Join(repoRoot, ".worktrees", name)
		if _, err := os.Stat(wtDir); os.IsNotExist(err) {
			return fmt.Errorf("worktree %q not found", name)
		}

		if !forceFlag {
			fmt.Fprintf(os.Stderr, "Remove worktree %q and branch? [y/N] ", name)
			var confirm string
			_, _ = fmt.Scanln(&confirm)
			if strings.ToLower(confirm) != "y" {
				fmt.Fprintln(os.Stderr, "Cancelled.")
				return nil
			}
		}

		repo, err := gitpkg.Open(repoRoot)
		if err != nil {
			return err
		}

		// Remove worktree via git CLI
		if err := repo.RemoveWorktree(wtDir); err != nil {
			return err
		}
		fmt.Fprintf(os.Stderr, "Removed worktree %s\n", wtDir)

		// Delete branch via go-git
		if err := repo.DeleteBranch(name); err != nil {
			fmt.Fprintf(os.Stderr, "Warning: could not delete branch %q: %v\n", name, err)
		} else {
			fmt.Fprintf(os.Stderr, "Deleted branch %s\n", name)
		}

		// If cwd was inside the deleted worktree, output cd to repo root
		cwd, _ := os.Getwd()
		if strings.HasPrefix(cwd, wtDir) {
			_, _ = fmt.Fprintf(os.Stdout, "cd:%s", repoRoot)
		}

		return nil
	},
}

func init() {
	rmCmd.Flags().BoolVarP(&forceFlag, "force", "f", false, "Skip confirmation")
	rootCmd.AddCommand(rmCmd)
}
