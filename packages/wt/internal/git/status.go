package git

import (
	"fmt"
	"sort"
	"strings"

	gogit "github.com/go-git/go-git/v6"
)

// StatusDetail returns a git status summary line and per-file details.
func StatusDetail(wtPath string) (summary string, files string, err error) {
	repo, err := gogit.PlainOpenWithOptions(wtPath, &gogit.PlainOpenOptions{
		DetectDotGit: true,
	})
	if err != nil {
		return "", "", err
	}

	wt, err := repo.Worktree()
	if err != nil {
		return "", "", err
	}

	status, err := wt.Status()
	if err != nil {
		return "", "", err
	}

	if status.IsClean() {
		return "clean", "", nil
	}

	var staged, modified, untracked int
	var stagedFiles, modifiedFiles, untrackedFiles []string

	// Collect sorted file names
	names := make([]string, 0, len(status))
	for name := range status {
		names = append(names, name)
	}
	sort.Strings(names)

	for _, name := range names {
		s := status[name]
		switch {
		case s.Staging != gogit.Unmodified && s.Staging != gogit.Untracked:
			staged++
			stagedFiles = append(stagedFiles, fmt.Sprintf("  %c  %s", rune(s.Staging), name))
		case s.Worktree == gogit.Untracked:
			untracked++
			untrackedFiles = append(untrackedFiles, fmt.Sprintf("  ?  %s", name))
		case s.Worktree != gogit.Unmodified:
			modified++
			modifiedFiles = append(modifiedFiles, fmt.Sprintf("  %c  %s", rune(s.Worktree), name))
		}
	}

	// Summary line
	var parts []string
	if staged > 0 {
		parts = append(parts, fmt.Sprintf("%d staged", staged))
	}
	if modified > 0 {
		parts = append(parts, fmt.Sprintf("%d modified", modified))
	}
	if untracked > 0 {
		parts = append(parts, fmt.Sprintf("%d untracked", untracked))
	}
	summary = strings.Join(parts, ", ")

	// File listing
	var b strings.Builder
	if len(stagedFiles) > 0 {
		b.WriteString("Staged:\n")
		b.WriteString(strings.Join(stagedFiles, "\n"))
		b.WriteString("\n")
	}
	if len(modifiedFiles) > 0 {
		if b.Len() > 0 {
			b.WriteString("\n")
		}
		b.WriteString("Modified:\n")
		b.WriteString(strings.Join(modifiedFiles, "\n"))
		b.WriteString("\n")
	}
	if len(untrackedFiles) > 0 {
		if b.Len() > 0 {
			b.WriteString("\n")
		}
		b.WriteString("Untracked:\n")
		b.WriteString(strings.Join(untrackedFiles, "\n"))
		b.WriteString("\n")
	}
	files = b.String()

	return summary, files, nil
}
