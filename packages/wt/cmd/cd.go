package cmd

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/spf13/cobra"
)

var cdCmd = &cobra.Command{
	Use:   "cd [name]",
	Short: "Print cd command for a worktree (no args = repo root)",
	Args:  cobra.MaximumNArgs(1),
	RunE: func(cmd *cobra.Command, args []string) error {
		repoRoot, err := findRepoRootForCLI()
		if err != nil {
			return err
		}

		if len(args) == 0 {
			_, _ = fmt.Fprintf(os.Stdout, "cd:%s", repoRoot)
			return nil
		}

		wtDir := filepath.Join(repoRoot, ".worktrees", args[0])
		if _, err := os.Stat(wtDir); os.IsNotExist(err) {
			return fmt.Errorf("worktree %q not found at %s", args[0], wtDir)
		}

		_, _ = fmt.Fprintf(os.Stdout, "cd:%s", wtDir)
		return nil
	},
}

func init() {
	rootCmd.AddCommand(cdCmd)
}
