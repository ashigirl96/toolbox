package tui

import "fmt"

// itemType represents the kind of entry in the list.
type itemType int

const (
	itemTypeWorktree itemType = iota
	itemTypeBranch
	itemTypeNew
)

// item represents a single entry in the worktree/branch list.
type item struct {
	typ        itemType
	branch     string
	path       string // worktree path (empty for branch/new)
	prNumber   int
	prState    string // "OPEN", "MERGED", "CLOSED"
	agentCount int
	isCurrent  bool
	isDefault  bool // default branch (main/master)
	isPending  bool // async delete in progress
}

// key returns a unique identifier for this item.
func (i item) key() string {
	switch i.typ {
	case itemTypeWorktree:
		return fmt.Sprintf("WT:%s:%s", i.branch, i.path)
	case itemTypeBranch:
		return fmt.Sprintf("BR:%s", i.branch)
	default:
		return "NEW"
	}
}

// FilterValue implements list.Item for fuzzy filtering.
func (i item) FilterValue() string {
	return i.branch
}

// Title implements list.DefaultItem.
func (i item) Title() string {
	switch i.typ {
	case itemTypeNew:
		return "+ New worktree"
	default:
		title := i.branch
		if i.isCurrent {
			title = "* " + title
		}
		if i.prNumber > 0 {
			title += fmt.Sprintf("  [#%d %s]", i.prNumber, i.prState)
		}
		if i.agentCount > 0 {
			title += fmt.Sprintf("  \U0001F916%d", i.agentCount)
		}
		if i.isPending {
			title += "  (deleting...)"
		}
		return title
	}
}

// Description implements list.DefaultItem.
func (i item) Description() string {
	switch i.typ {
	case itemTypeWorktree:
		return i.path
	case itemTypeBranch:
		return "branch"
	default:
		return "Create a new worktree"
	}
}
