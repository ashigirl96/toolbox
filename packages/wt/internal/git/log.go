package git

import (
	"fmt"
	"strings"

	gogit "github.com/go-git/go-git/v6"
	"github.com/go-git/go-git/v6/plumbing"
	"github.com/go-git/go-git/v6/plumbing/object"
)

// LogEntry represents a single commit log entry.
type LogEntry struct {
	ShortHash string
	Message   string // first line only
}

// Log returns the N most recent commits for the given branch.
func (r *Repo) Log(branch string, n int) ([]LogEntry, error) {
	ref, err := r.repo.Reference(plumbing.NewBranchReferenceName(branch), true)
	if err != nil {
		return nil, fmt.Errorf("failed to resolve branch %s: %w", branch, err)
	}

	iter, err := r.repo.Log(&gogit.LogOptions{
		From: ref.Hash(),
	})
	if err != nil {
		return nil, err
	}

	var entries []LogEntry
	count := 0
	err = iter.ForEach(func(c *object.Commit) error {
		if count >= n {
			return fmt.Errorf("stop") // break iteration
		}
		hash := c.Hash.String()
		if len(hash) > 7 {
			hash = hash[:7]
		}
		msg := strings.SplitN(c.Message, "\n", 2)[0]
		entries = append(entries, LogEntry{
			ShortHash: hash,
			Message:   msg,
		})
		count++
		return nil
	})
	// Ignore the "stop" error we use to break iteration
	if err != nil && err.Error() != "stop" {
		return nil, err
	}

	return entries, nil
}

// LogForPath returns the N most recent commits for a worktree at the given path.
// Opens the worktree as a separate repository to read its HEAD.
func (r *Repo) LogForPath(wtPath string, n int) ([]LogEntry, error) {
	wtRepo, err := gogit.PlainOpenWithOptions(wtPath, &gogit.PlainOpenOptions{
		DetectDotGit: true,
	})
	if err != nil {
		return nil, err
	}

	head, err := wtRepo.Head()
	if err != nil {
		return nil, err
	}

	iter, err := wtRepo.Log(&gogit.LogOptions{
		From: head.Hash(),
	})
	if err != nil {
		return nil, err
	}

	var entries []LogEntry
	count := 0
	err = iter.ForEach(func(c *object.Commit) error {
		if count >= n {
			return fmt.Errorf("stop")
		}
		hash := c.Hash.String()
		if len(hash) > 7 {
			hash = hash[:7]
		}
		msg := strings.SplitN(c.Message, "\n", 2)[0]
		entries = append(entries, LogEntry{
			ShortHash: hash,
			Message:   msg,
		})
		count++
		return nil
	})
	if err != nil && err.Error() != "stop" {
		return nil, err
	}

	return entries, nil
}
