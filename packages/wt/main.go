package main

import (
	"fmt"
	"os"

	"github.com/ashigirl96/toolbox/packages/wt/cmd"
)

func main() {
	if err := cmd.Execute(); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
