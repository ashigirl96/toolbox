package tui

import (
	"bufio"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"

	tea "charm.land/bubbletea/v2"

	"github.com/ashigirl96/toolbox/packages/wt/internal/agent"
	"github.com/ashigirl96/toolbox/packages/wt/internal/gh"
	gitpkg "github.com/ashigirl96/toolbox/packages/wt/internal/git"
)

// loadItemsCmd fetches worktrees, branches, PRs, and agent counts concurrently.
func loadItemsCmd(repoRoot string) tea.Cmd {
	return func() tea.Msg {
		repo, err := gitpkg.Open(repoRoot)
		if err != nil {
			return itemsLoadedMsg{items: []item{
				{typ: itemTypeNew, branch: "new-worktree"},
			}}
		}

		cwd, _ := os.Getwd()

		var (
			wg        sync.WaitGroup
			worktrees []gitpkg.WorktreeInfo
			branches  []string
			prs       map[string]gh.PRInfo
			agents    map[string]int
		)

		// Fetch all data concurrently
		wg.Add(4)
		go func() { defer wg.Done(); worktrees, _ = repo.ListWorktrees() }()
		go func() { defer wg.Done(); branches, _ = repo.ListBranches(nil) }()
		go func() { defer wg.Done(); prs = gh.FetchPRs() }()
		go func() { defer wg.Done(); agents = agent.DetectAgents() }()
		wg.Wait()

		defaultBranch := repo.DefaultBranch()

		// Build worktree items
		wtBranches := make(map[string]bool)
		var items []item
		for _, wt := range worktrees {
			wtBranches[wt.Branch] = true
			it := item{
				typ:        itemTypeWorktree,
				branch:     wt.Branch,
				path:       wt.Path,
				isCurrent:  wt.Path == cwd,
				isDefault:  wt.Branch == defaultBranch,
				agentCount: agents[wt.Path],
			}
			if pr, ok := prs[wt.Branch]; ok {
				it.prNumber = pr.Number
				it.prState = pr.State
			}
			items = append(items, it)
		}

		// Filter branches already checked out in worktrees
		for _, br := range branches {
			if wtBranches[br] {
				continue
			}
			it := item{
				typ:       itemTypeBranch,
				branch:    br,
				isDefault: br == defaultBranch,
			}
			if pr, ok := prs[br]; ok {
				it.prNumber = pr.Number
				it.prState = pr.State
			}
			items = append(items, it)
		}

		items = append(items, item{
			typ:    itemTypeNew,
			branch: "new-worktree",
		})

		return itemsLoadedMsg{items: items}
	}
}

// loadPreviewCmd fetches preview content for a selected item using go-git.
func loadPreviewCmd(repoRoot string, it item) tea.Cmd {
	return func() tea.Msg {
		var b strings.Builder

		switch it.typ {
		case itemTypeWorktree:
			fmt.Fprintf(&b, "Worktree: %s\n", it.branch)
			fmt.Fprintf(&b, "Path: %s\n\n", it.path)

			// Git status via go-git
			summary, files, err := gitpkg.StatusDetail(it.path)
			if err != nil {
				fmt.Fprintf(&b, "Status: (error: %v)\n", err)
			} else {
				fmt.Fprintf(&b, "Status: %s\n", summary)
				if files != "" {
					fmt.Fprintf(&b, "\n%s", files)
				}
			}

			// Recent commits via go-git
			repo, err := gitpkg.Open(repoRoot)
			if err == nil {
				entries, err := repo.LogForPath(it.path, 8)
				if err == nil && len(entries) > 0 {
					fmt.Fprintf(&b, "\n--- Commits ---\n")
					for _, e := range entries {
						fmt.Fprintf(&b, "%s %s\n", e.ShortHash, e.Message)
					}
				}
			}

		case itemTypeBranch:
			fmt.Fprintf(&b, "Branch: %s\n\n", it.branch)

			// Recent commits via go-git
			repo, err := gitpkg.Open(repoRoot)
			if err == nil {
				entries, err := repo.Log(it.branch, 10)
				if err == nil && len(entries) > 0 {
					fmt.Fprintf(&b, "--- Commits ---\n")
					for _, e := range entries {
						fmt.Fprintf(&b, "%s %s\n", e.ShortHash, e.Message)
					}
				}
			}

		case itemTypeNew:
			fmt.Fprintf(&b, "Create a new worktree\n\n")
			fmt.Fprintf(&b, "Press Enter to create a new worktree\n")
			fmt.Fprintf(&b, "from the current HEAD.\n")
		}

		return previewLoadedMsg{
			itemKey: it.key(),
			content: b.String(),
		}
	}
}

// createWorktreeCmd creates a new worktree using git CLI and runs the setup hook.
// It streams log lines to the TUI via a channel-based pattern.
func createWorktreeCmd(repoRoot, name string) tea.Cmd {
	ch := make(chan createEvent, 16)

	// Start the work in a goroutine
	go func() {
		defer close(ch)

		sname := safeName(name)
		dir := filepath.Join(repoRoot, ".worktrees", sname)

		send := func(line string) {
			ch <- createEvent{line: line}
		}

		send("$ git worktree add " + dir + " -b " + sname)

		cmd := exec.Command("git", "-C", repoRoot, "worktree", "add", dir, "-b", sname)
		if out, err := cmd.CombinedOutput(); err != nil {
			ch <- createEvent{
				done:   true,
				result: worktreeCreatedMsg{name: sname, err: fmt.Errorf("git worktree add failed: %s: %w", strings.TrimSpace(string(out)), err)},
			}
			return
		}
		send("Worktree created")

		// Run .wt/setup hook if it exists
		setupPath := filepath.Join(repoRoot, ".wt", "setup")
		if info, err := os.Stat(setupPath); err == nil && !info.IsDir() {
			send("$ .wt/setup")
			hookCmd := exec.Command("bash", setupPath)
			hookCmd.Dir = dir
			hookCmd.Env = append(os.Environ(), "WT_NAME="+sname, "WT_DIR="+dir)

			pipe, pipeErr := hookCmd.StdoutPipe()
			if pipeErr == nil {
				hookCmd.Stderr = hookCmd.Stdout
				if startErr := hookCmd.Start(); startErr != nil {
					send("setup failed to start: " + startErr.Error())
				} else {
					scanner := bufio.NewScanner(pipe)
					for scanner.Scan() {
						send(scanner.Text())
					}
					if waitErr := hookCmd.Wait(); waitErr != nil {
						send("setup exited with error: " + waitErr.Error())
					} else {
						send("setup done")
					}
				}
			} else {
				_ = hookCmd.Run()
			}
		}

		ch <- createEvent{
			done:   true,
			result: worktreeCreatedMsg{name: sname, dir: dir},
		}
	}()

	// Return the first read command
	return waitForCreateEvent(ch)
}

// waitForCreateEvent returns a tea.Cmd that reads the next event from the channel.
func waitForCreateEvent(ch <-chan createEvent) tea.Cmd {
	return func() tea.Msg {
		ev, ok := <-ch
		if !ok {
			// Channel closed unexpectedly
			return worktreeCreatedMsg{err: fmt.Errorf("creation interrupted")}
		}
		if ev.done {
			return ev.result
		}
		return createLogMsg{line: ev.line, ch: ch}
	}
}

// deleteItemCmd performs async worktree/branch deletion.
func deleteItemCmd(repoRoot string, it item) tea.Cmd {
	return func() tea.Msg {
		repo, err := gitpkg.Open(repoRoot)
		if err != nil {
			return deleteCompletedMsg{itemKey: it.key(), err: err}
		}

		switch it.typ {
		case itemTypeWorktree:
			if it.path == repoRoot {
				// Main worktree: can't remove the directory, but can
				// switch to default branch and delete the feature branch.
				defaultBranch := repo.DefaultBranch()
				if defaultBranch == "" || defaultBranch == it.branch {
					return deleteCompletedMsg{
						itemKey: it.key(),
						err:     fmt.Errorf("cannot delete the default branch"),
					}
				}
				// Checkout default branch via git CLI
				cmd := exec.Command("git", "-C", repoRoot, "checkout", defaultBranch)
				if out, err := cmd.CombinedOutput(); err != nil {
					return deleteCompletedMsg{
						itemKey: it.key(),
						err:     fmt.Errorf("checkout %s failed: %s", defaultBranch, strings.TrimSpace(string(out))),
					}
				}
				// Delete the feature branch
				if err := repo.DeleteBranch(it.branch); err != nil {
					return deleteCompletedMsg{itemKey: it.key(), err: err}
				}
			} else {
				// Linked worktree: remove directory + branch
				if err := repo.RemoveWorktree(it.path); err != nil {
					return deleteCompletedMsg{itemKey: it.key(), err: err}
				}
				if err := repo.DeleteBranch(it.branch); err != nil {
					_ = err // non-fatal
				}
			}

		case itemTypeBranch:
			if err := repo.DeleteBranch(it.branch); err != nil {
				return deleteCompletedMsg{itemKey: it.key(), err: err}
			}
		}

		return deleteCompletedMsg{itemKey: it.key()}
	}
}

// commitItemCmd runs `claude -p "commit"` asynchronously in the worktree.
// The subprocess is detached so it survives TUI exit.
func commitItemCmd(it item) tea.Cmd {
	return func() tea.Msg {
		cmd := exec.Command("claude", "--dangerously-skip-permissions", "-p", "commit; don't ask me")
		cmd.Dir = it.path

		out, err := cmd.CombinedOutput()
		return commitCompletedMsg{
			itemKey: it.key(),
			output:  strings.TrimSpace(string(out)),
			err:     err,
		}
	}
}

// hasTemplate checks if .wt/template exists in the repo root.
func hasTemplate(repoRoot string) bool {
	tplPath := filepath.Join(repoRoot, ".wt", "template")
	info, err := os.Stat(tplPath)
	return err == nil && !info.IsDir()
}
