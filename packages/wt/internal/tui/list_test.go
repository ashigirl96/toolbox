package tui

import "testing"

func TestItemKey(t *testing.T) {
	tests := []struct {
		item item
		want string
	}{
		{item{typ: itemTypeWorktree, branch: "main", path: "/repo"}, "WT:main:/repo"},
		{item{typ: itemTypeBranch, branch: "develop"}, "BR:develop"},
		{item{typ: itemTypeNew}, "NEW"},
	}

	for _, tt := range tests {
		got := tt.item.key()
		if got != tt.want {
			t.Errorf("item.key() = %q, want %q", got, tt.want)
		}
	}
}

func TestItemFilterValue(t *testing.T) {
	it := item{typ: itemTypeWorktree, branch: "feature-x"}
	if got := it.FilterValue(); got != "feature-x" {
		t.Errorf("FilterValue() = %q, want %q", got, "feature-x")
	}
}

func TestItemTitle(t *testing.T) {
	tests := []struct {
		name string
		item item
		want string
	}{
		{"new", item{typ: itemTypeNew}, "+ New worktree"},
		{"branch", item{typ: itemTypeBranch, branch: "dev"}, "dev"},
		{"current", item{typ: itemTypeWorktree, branch: "main", isCurrent: true}, "* main"},
		{"with PR", item{typ: itemTypeWorktree, branch: "feat", prNumber: 42, prState: "OPEN"}, "feat  [#42 OPEN]"},
		{"with agent", item{typ: itemTypeWorktree, branch: "feat", agentCount: 2}, "feat  \U0001F9162"},
		{"pending", item{typ: itemTypeWorktree, branch: "feat", isPending: true}, "feat  (deleting...)"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := tt.item.Title()
			if got != tt.want {
				t.Errorf("Title() = %q, want %q", got, tt.want)
			}
		})
	}
}
