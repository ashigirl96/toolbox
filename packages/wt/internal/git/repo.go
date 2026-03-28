package git

import (
	"fmt"
	"path/filepath"
	"strings"

	gogit "github.com/go-git/go-git/v6"
	"github.com/go-git/go-git/v6/plumbing"
	"github.com/go-git/go-git/v6/storage"
	xworktree "github.com/go-git/go-git/v6/x/plumbing/worktree"
)

// Repo wraps a go-git repository and provides worktree/branch operations.
type Repo struct {
	repo   *gogit.Repository
	root   string // absolute path to repo root
	storer storage.Storer
	wtMgr  *xworktree.Worktree
}

// Open opens a git repository at the given path.
// The path can be within a worktree — it will resolve to the common root.
func Open(path string) (*Repo, error) {
	repo, err := gogit.PlainOpenWithOptions(path, &gogit.PlainOpenOptions{
		DetectDotGit: true,
	})
	if err != nil {
		return nil, fmt.Errorf("failed to open repository at %s: %w", path, err)
	}

	storer := repo.Storer

	wtMgr, err := xworktree.New(storer)
	if err != nil {
		return nil, fmt.Errorf("failed to create worktree manager: %w", err)
	}

	// Resolve the repo root from the storer's filesystem
	root, err := resolveRepoRoot(repo)
	if err != nil {
		return nil, fmt.Errorf("failed to resolve repo root: %w", err)
	}

	return &Repo{
		repo:   repo,
		root:   root,
		storer: storer,
		wtMgr:  wtMgr,
	}, nil
}

// Root returns the absolute path to the repository root.
func (r *Repo) Root() string {
	return r.root
}

// Repository returns the underlying go-git repository.
func (r *Repo) Repository() *gogit.Repository {
	return r.repo
}

// WorktreeManager returns the x/plumbing/worktree manager.
func (r *Repo) WorktreeManager() *xworktree.Worktree {
	return r.wtMgr
}

// DefaultBranch returns the default branch name (e.g. "main", "master")
// by resolving refs/remotes/origin/HEAD via go-git.
func (r *Repo) DefaultBranch() string {
	ref, err := r.storer.Reference(plumbing.NewRemoteReferenceName("origin", "HEAD"))
	if err != nil {
		return ""
	}
	// ref targets something like "refs/remotes/origin/main"
	target := ref.Target()
	if target == "" {
		return ""
	}
	short := target.Short() // "origin/main"
	if after, ok := strings.CutPrefix(short, "origin/"); ok {
		return after
	}
	return short
}

// resolveRepoRoot finds the repository root directory from the go-git repo.
func resolveRepoRoot(repo *gogit.Repository) (string, error) {
	wt, err := repo.Worktree()
	if err != nil {
		return "", err
	}
	root := wt.Filesystem.Root()
	abs, err := filepath.Abs(root)
	if err != nil {
		return "", err
	}
	return abs, nil
}
