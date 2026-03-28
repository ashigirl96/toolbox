package git

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	gogit "github.com/go-git/go-git/v6"
	"github.com/go-git/go-git/v6/plumbing"
)

// WorktreeInfo holds information about a single worktree.
type WorktreeInfo struct {
	Name      string // worktree name (directory name under .worktrees/)
	Branch    string // branch checked out in this worktree
	Path      string // absolute path to the worktree directory
	HeadShort string // short HEAD commit hash (7 chars)
	IsBare    bool   // whether this is the main worktree
}

// ListWorktrees returns all worktrees (including the main one) using go-git's
// x/plumbing/worktree manager for linked worktrees and go-git for the main worktree.
func (r *Repo) ListWorktrees() ([]WorktreeInfo, error) {
	var result []WorktreeInfo

	// 1. Add the main worktree
	mainWT, err := r.mainWorktreeInfo()
	if err != nil {
		return nil, fmt.Errorf("failed to get main worktree info: %w", err)
	}
	result = append(result, mainWT)

	// 2. List linked worktrees via go-git x/plumbing/worktree
	names, err := r.wtMgr.List()
	if err != nil {
		return nil, fmt.Errorf("failed to list worktrees: %w", err)
	}

	for _, name := range names {
		info, err := r.linkedWorktreeInfo(name)
		if err != nil {
			// Skip worktrees that can't be read (prunable)
			continue
		}
		result = append(result, info)
	}

	return result, nil
}

// mainWorktreeInfo returns info about the main (non-linked) worktree.
func (r *Repo) mainWorktreeInfo() (WorktreeInfo, error) {
	head, err := r.repo.Head()
	if err != nil {
		return WorktreeInfo{}, err
	}

	branch := head.Name().Short()
	hash := head.Hash().String()
	if len(hash) > 7 {
		hash = hash[:7]
	}

	return WorktreeInfo{
		Name:      branch,
		Branch:    branch,
		Path:      r.root,
		HeadShort: hash,
		IsBare:    true,
	}, nil
}

// linkedWorktreeInfo reads metadata for a linked worktree from .git/worktrees/<name>/.
func (r *Repo) linkedWorktreeInfo(name string) (WorktreeInfo, error) {
	gitDir := filepath.Join(r.root, ".git", "worktrees", name)

	// Read gitdir file to find the worktree path
	wtPath, err := readWorktreePath(gitDir)
	if err != nil {
		return WorktreeInfo{}, fmt.Errorf("failed to read gitdir for %s: %w", name, err)
	}

	// Open the linked worktree as a repository to get HEAD info
	linkedRepo, err := gogit.PlainOpenWithOptions(wtPath, &gogit.PlainOpenOptions{
		DetectDotGit: true,
	})
	if err != nil {
		return WorktreeInfo{}, fmt.Errorf("failed to open linked worktree %s: %w", name, err)
	}

	head, err := linkedRepo.Head()
	if err != nil {
		// Might be on a detached HEAD or unborn branch
		return WorktreeInfo{
			Name:      name,
			Branch:    name,
			Path:      wtPath,
			HeadShort: "???????",
		}, nil
	}

	branch := head.Name().Short()
	hash := head.Hash().String()
	if len(hash) > 7 {
		hash = hash[:7]
	}

	return WorktreeInfo{
		Name:      name,
		Branch:    branch,
		Path:      wtPath,
		HeadShort: hash,
	}, nil
}

// readWorktreePath reads the worktree directory path from the gitdir file
// in .git/worktrees/<name>/gitdir.
func readWorktreePath(wtGitDir string) (string, error) {
	data, err := os.ReadFile(filepath.Join(wtGitDir, "gitdir"))
	if err != nil {
		return "", err
	}

	// gitdir contains the path to the .git file in the worktree directory
	// e.g., /path/to/repo/.worktrees/feature-x/.git
	gitFilePath := strings.TrimSpace(string(data))

	// The worktree dir is the parent of .git
	wtDir := filepath.Dir(gitFilePath)

	abs, err := filepath.Abs(wtDir)
	if err != nil {
		return "", err
	}

	return abs, nil
}

// RemoveWorktree removes a linked worktree using git CLI (go-git Remove only
// deletes metadata, not the working directory).
func (r *Repo) RemoveWorktree(path string) error {
	cmd := exec.Command("git", "-C", r.root, "worktree", "remove", "--force", path)
	if out, err := cmd.CombinedOutput(); err != nil {
		return fmt.Errorf("git worktree remove failed: %s: %w", strings.TrimSpace(string(out)), err)
	}
	return nil
}

// DeleteBranch deletes a branch ref and its config entry using go-git.
func (r *Repo) DeleteBranch(branch string) error {
	refName := plumbing.NewBranchReferenceName(branch)

	// Remove the reference
	err := r.storer.RemoveReference(refName)
	if err != nil {
		return fmt.Errorf("failed to remove reference %s: %w", refName, err)
	}

	// Remove the branch config entry
	err = r.repo.DeleteBranch(branch)
	if err != nil {
		// Not fatal — config entry might not exist
		_ = err
	}

	return nil
}
