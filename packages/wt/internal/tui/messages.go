package tui

// itemsLoadedMsg is sent when the item list has been fetched.
type itemsLoadedMsg struct {
	items []item
}

// previewLoadedMsg is sent when preview content for an item is ready.
type previewLoadedMsg struct {
	itemKey string
	content string
}

// deleteCompletedMsg is sent when an async delete finishes.
type deleteCompletedMsg struct {
	itemKey string
	err     error
}

// commitCompletedMsg is sent when an async commit finishes.
type commitCompletedMsg struct {
	itemKey string
	output  string
	err     error
}

// worktreeCreatedMsg is sent after a new worktree is created.
type worktreeCreatedMsg struct {
	name string
	dir  string
	err  error
}
