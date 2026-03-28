package cmd

import (
	"fmt"
	"os"
	"path/filepath"

	"github.com/spf13/cobra"

	"github.com/ashigirl96/toolbox/packages/wt/internal/shell"
)

var replaceFlag bool

var initCmd = &cobra.Command{
	Use:   "init",
	Short: "Create .wt/setup hook template",
	RunE: func(cmd *cobra.Command, args []string) error {
		repoRoot, err := findRepoRootForCLI()
		if err != nil {
			return err
		}

		setupPath := filepath.Join(repoRoot, ".wt", "setup")

		if !replaceFlag {
			if _, err := os.Stat(setupPath); err == nil {
				return fmt.Errorf(".wt/setup already exists (use --replace to overwrite)")
			}
		}

		if err := os.MkdirAll(filepath.Dir(setupPath), 0o755); err != nil {
			return err
		}

		if err := os.WriteFile(setupPath, []byte(shell.SetupTemplate), 0o755); err != nil {
			return err
		}

		fmt.Fprintf(os.Stderr, "Created %s\n", setupPath)
		return nil
	},
}

func init() {
	initCmd.Flags().BoolVar(&replaceFlag, "replace", false, "Overwrite existing .wt/setup")
	rootCmd.AddCommand(initCmd)
}
