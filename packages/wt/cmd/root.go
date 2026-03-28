package cmd

import (
	"fmt"
	"os"

	"github.com/spf13/cobra"

	"github.com/ashigirl96/toolbox/packages/wt/internal/tui"
)

var rootCmd = &cobra.Command{
	Use:   "wt",
	Short: "Interactive worktree/branch manager",
	Long:  "An interactive TUI for managing git worktrees and branches.",
	RunE:  runInteractive,
}

func runInteractive(cmd *cobra.Command, args []string) error {
	result, err := tui.Run()
	if err != nil {
		return err
	}
	if result != "" {
		_, _ = fmt.Fprint(os.Stdout, result)
	}
	return nil
}

func Execute() error {
	return rootCmd.Execute()
}
