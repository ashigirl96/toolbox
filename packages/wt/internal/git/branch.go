package git

import (
	"github.com/go-git/go-git/v6/plumbing"
)

// ListBranches returns all local branch names using go-git, excluding those
// already checked out in worktrees.
func (r *Repo) ListBranches(excludeBranches map[string]bool) ([]string, error) {
	iter, err := r.repo.Branches()
	if err != nil {
		return nil, err
	}

	var branches []string
	err = iter.ForEach(func(ref *plumbing.Reference) error {
		name := ref.Name().Short()
		if !excludeBranches[name] {
			branches = append(branches, name)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	return branches, nil
}
