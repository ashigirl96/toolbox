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

// createLogMsg is sent for each line of output during worktree creation.
// It carries the channel so the next read can be chained.
type createLogMsg struct {
	line string
	ch   <-chan createEvent
}

// createEvent is sent through the channel from the creation goroutine.
type createEvent struct {
	line   string             // log line (empty when done)
	done   bool               // true when creation is complete
	result worktreeCreatedMsg // final result (only valid when done)
}

// worktreeCreatedMsg is sent after a new worktree is created.
type worktreeCreatedMsg struct {
	name string
	dir  string
	err  error
}
