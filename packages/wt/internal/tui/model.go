package tui

import (
	"fmt"
	"os"
	"strings"

	"charm.land/bubbles/v2/list"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

// viewState represents the current UI state.
type viewState int

const (
	stateList     viewState = iota // main list view
	stateInput                     // text input for new worktree name
	stateAction                    // post-create action menu
	stateCreating                  // worktree creation in progress
)

const (
	previewWidthRatio = 0.50
	minPreviewWidth   = 30
)

type model struct {
	state viewState

	// sub-models
	list       list.Model
	input      inputModel
	actionMenu actionMenu

	// data
	repoRoot string
	items    []item
	preview  string

	// async state
	pending    map[string]bool // delete in progress
	committing map[string]bool // commit in progress
	errors     map[string]string

	// layout
	width  int
	height int

	// result to output on exit
	result string

	// preview tracking
	lastPreviewKey string

	// creation context
	newWtName  string
	newWtDir   string
	createLogs []string // log lines during creation

	// whether ctrl+o triggered the create flow (launch claude after)
	createForClaude bool
}

func newModel(repoRoot string) model {
	delegate := newItemDelegate()
	l := list.New([]list.Item{}, delegate, 0, 0)
	l.Title = "Worktrees"
	l.Styles = customListStyles()
	l.SetShowStatusBar(false)
	l.SetFilteringEnabled(true)
	l.DisableQuitKeybindings()
	l.KeyMap.CursorUp.SetKeys("up", "k", "ctrl+p")
	l.KeyMap.CursorDown.SetKeys("down", "j", "ctrl+n")

	return model{
		state:      stateList,
		list:       l,
		repoRoot:   repoRoot,
		pending:    make(map[string]bool),
		committing: make(map[string]bool),
		errors:     make(map[string]string),
	}
}

func (m model) Init() tea.Cmd {
	return loadItemsCmd(m.repoRoot)
}

func (m model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		listWidth, _ := m.layoutWidths()
		m.list.SetSize(listWidth, m.height)
		return m, nil

	case itemsLoadedMsg:
		items := make([]list.Item, len(msg.items))
		m.items = msg.items
		for i, it := range msg.items {
			items[i] = it
		}
		cmd := m.list.SetItems(items)
		return m, cmd

	case previewLoadedMsg:
		if msg.itemKey == m.lastPreviewKey {
			m.preview = msg.content
		}
		return m, nil

	case createLogMsg:
		m.createLogs = append(m.createLogs, msg.line)
		return m, waitForCreateEvent(msg.ch)

	case worktreeCreatedMsg:
		if msg.err != nil {
			// show error and go back to input
			m.state = stateInput
			m.input.err = msg.err.Error()
			return m, nil
		}
		m.newWtName = msg.name
		m.newWtDir = msg.dir
		if m.createForClaude {
			m.result = fmt.Sprintf("claude:%s", msg.dir)
			return m, tea.Quit
		}
		m.state = stateAction
		m.actionMenu = newActionMenu(hasTemplate(m.repoRoot))
		return m, nil

	case deleteCompletedMsg:
		delete(m.pending, msg.itemKey)
		if msg.err != nil {
			m.errors[msg.itemKey] = msg.err.Error()
		}
		return m, loadItemsCmd(m.repoRoot)

	case commitCompletedMsg:
		delete(m.committing, msg.itemKey)
		if msg.err != nil {
			m.errors[msg.itemKey] = "commit failed: " + msg.err.Error()
		} else {
			delete(m.errors, msg.itemKey)
		}
		// Force preview refresh for current selection
		m.lastPreviewKey = ""
		var cmds []tea.Cmd
		cmds = append(cmds, loadItemsCmd(m.repoRoot))
		if selected, ok := m.selectedItem(); ok {
			cmds = append(cmds, loadPreviewCmd(m.repoRoot, selected))
		}
		return m, tea.Batch(cmds...)

	case tea.KeyPressMsg:
		return m.handleKey(msg)
	}

	// delegate to list sub-model
	var cmd tea.Cmd
	m.list, cmd = m.list.Update(msg)
	return m, cmd
}

func (m model) handleKey(msg tea.KeyPressMsg) (tea.Model, tea.Cmd) {
	switch m.state {
	case stateList:
		return m.handleListKey(msg)
	case stateInput:
		return m.handleInputKey(msg)
	case stateAction:
		return m.handleActionKey(msg)
	}
	return m, nil
}

func (m model) handleListKey(msg tea.KeyPressMsg) (tea.Model, tea.Cmd) {
	// Don't intercept keys when the list is filtering
	if m.list.FilterState() == list.Filtering {
		var cmd tea.Cmd
		m.list, cmd = m.list.Update(msg)
		return m, cmd
	}

	switch msg.String() {
	case "enter":
		selected, ok := m.selectedItem()
		if !ok {
			return m, nil
		}
		switch selected.typ {
		case itemTypeWorktree:
			m.result = fmt.Sprintf("cd:%s", selected.path)
			return m, tea.Quit
		case itemTypeBranch:
			m.result = fmt.Sprintf("checkout:%s", selected.branch)
			return m, tea.Quit
		case itemTypeNew:
			m.state = stateInput
			m.input = newInputModel()
			m.createForClaude = false
			return m, m.input.textInput.Focus()
		}

	case "esc", "ctrl+c":
		m.result = ""
		return m, tea.Quit

	case "ctrl+o":
		selected, ok := m.selectedItem()
		if !ok {
			return m, nil
		}
		switch selected.typ {
		case itemTypeWorktree:
			m.result = fmt.Sprintf("claude:%s", selected.path)
			return m, tea.Quit
		case itemTypeNew:
			m.state = stateInput
			m.input = newInputModel()
			m.createForClaude = true
			return m, m.input.textInput.Focus()
		}
		return m, nil

	case "ctrl+g":
		selected, ok := m.selectedItem()
		if !ok || selected.typ != itemTypeWorktree {
			return m, nil
		}
		key := selected.key()
		if m.committing[key] {
			return m, nil // already committing
		}
		m.committing[key] = true
		return m, commitItemCmd(selected)

	case "ctrl+d":
		selected, ok := m.selectedItem()
		if !ok || selected.typ == itemTypeNew {
			return m, nil
		}
		key := selected.key()
		if m.pending[key] {
			return m, nil // already deleting
		}
		m.pending[key] = true
		return m, deleteItemCmd(m.repoRoot, selected)
	}

	// delegate to list for navigation
	var cmd tea.Cmd
	m.list, cmd = m.list.Update(msg)

	// check if selection changed for preview
	if selected, ok := m.selectedItem(); ok {
		key := selected.key()
		if key != m.lastPreviewKey {
			m.lastPreviewKey = key
			m.preview = "Loading..."
			cmd = tea.Batch(cmd, loadPreviewCmd(m.repoRoot, selected))
		}
	}

	return m, cmd
}

func (m model) handleInputKey(msg tea.KeyPressMsg) (tea.Model, tea.Cmd) {
	switch msg.String() {
	case "enter":
		name := safeName(m.input.Value())
		if err := validateName(name); err != nil {
			m.input.err = err.Error()
			return m, nil
		}
		m.state = stateCreating
		m.createLogs = nil
		return m, createWorktreeCmd(m.repoRoot, name)

	case "esc":
		m.state = stateList
		return m, nil
	}

	var cmd tea.Cmd
	m.input, cmd = m.input.Update(msg)
	return m, cmd
}

func (m model) handleActionKey(msg tea.KeyPressMsg) (tea.Model, tea.Cmd) {
	switch msg.String() {
	case "enter":
		action := m.actionMenu.selected()
		switch action {
		case actionCD:
			m.result = fmt.Sprintf("cd:%s", m.newWtDir)
		case actionClaude:
			m.result = fmt.Sprintf("claude:%s", m.newWtDir)
		case actionClaudeTpl:
			m.result = fmt.Sprintf("claude-tpl:%s:%s", m.newWtName, m.newWtDir)
		}
		return m, tea.Quit

	case "esc":
		// go back to list, the worktree was already created
		m.state = stateList
		return m, loadItemsCmd(m.repoRoot)

	case "up", "k", "ctrl+p":
		m.actionMenu.moveUp()
	case "down", "j", "ctrl+n":
		m.actionMenu.moveDown()
	}
	return m, nil
}

func (m model) selectedItem() (item, bool) {
	raw := m.list.SelectedItem()
	if raw == nil {
		return item{}, false
	}
	it, ok := raw.(item)
	return it, ok
}

func (m model) View() tea.View {
	if m.width == 0 {
		return tea.NewView("Loading...")
	}

	var content string

	switch m.state {
	case stateInput:
		content = lipgloss.Place(m.width, m.height, lipgloss.Center, lipgloss.Center, m.input.View())
	case stateAction:
		content = lipgloss.Place(m.width, m.height, lipgloss.Center, lipgloss.Center, m.actionMenu.View())
	case stateCreating:
		content = m.renderCreatingView()
	default:
		content = m.renderListView()
	}

	v := tea.NewView(content)
	v.AltScreen = true
	return v
}

func (m model) renderCreatingView() string {
	title := committingStyle.Render("⟳ Creating worktree...")
	logStyle := lipgloss.NewStyle().Foreground(colSubtext0)

	var b strings.Builder
	b.WriteString("\n")
	b.WriteString(title)
	b.WriteString("\n\n")
	// Show last N lines that fit the screen
	maxLines := m.height - 6
	start := 0
	if len(m.createLogs) > maxLines {
		start = len(m.createLogs) - maxLines
	}
	for _, line := range m.createLogs[start:] {
		b.WriteString(logStyle.Render(line))
		b.WriteString("\n")
	}

	return lipgloss.NewStyle().Padding(1, 2).Render(b.String())
}

func (m model) renderListView() string {
	listWidth, previewWidth := m.layoutWidths()

	help := renderHelp()

	bodyHeight := m.height - 2 // 1 for help, 1 for spacing

	listView := lipgloss.NewStyle().
		Width(listWidth).
		Height(bodyHeight).
		Render(m.list.View())

	// Determine preview content (async status overrides normal preview)
	previewContent := m.preview
	if selected, ok := m.selectedItem(); ok {
		key := selected.key()
		if m.committing[key] {
			previewContent = committingStyle.Render("⟳ Committing...")
		} else if m.pending[key] {
			previewContent = pendingStyle.Render("Deleting...")
		} else if errMsg, hasErr := m.errors[key]; hasErr {
			previewContent = errorStyle.Render(errMsg)
		}
	}
	if previewContent == "" {
		previewContent = "Select an item to preview"
	}
	preview := previewBorderStyle.
		Width(previewWidth - 4).
		Height(bodyHeight - 2).
		Render(previewContent)

	body := lipgloss.JoinHorizontal(lipgloss.Top, listView, preview)

	return lipgloss.JoinVertical(lipgloss.Left, help, body)
}

func renderHelp() string {
	k := helpKeyStyle.Render
	s := helpSepStyle.Render
	d := helpStyle.Render

	return " " +
		k("enter") + d(" select") + s(" │ ") +
		k("C-g") + d(" commit") + s(" │ ") +
		k("C-d") + d(" delete") + s(" │ ") +
		k("C-o") + d(" claude") + s(" │ ") +
		k("/") + d(" filter") + s(" │ ") +
		k("C-n") + d("/") + k("C-p") + d(" up/down") + s(" │ ") +
		k("esc") + d(" quit")
}

func (m model) layoutWidths() (listWidth, previewWidth int) {
	previewWidth = int(float64(m.width) * previewWidthRatio)
	if previewWidth < minPreviewWidth {
		previewWidth = minPreviewWidth
	}
	if previewWidth > m.width/2 {
		previewWidth = m.width / 2
	}
	listWidth = m.width - previewWidth
	return
}

// Run launches the TUI and returns the result action string.
// The TUI renders to /dev/tty so that stdout remains free for the result,
// allowing shell wrappers to capture it via $().
func Run() (string, error) {
	repoRoot, err := findRepoRoot()
	if err != nil {
		return "", fmt.Errorf("not in a git repository: %w", err)
	}

	// Open /dev/tty directly for TUI I/O.
	// This lets the TUI work even when stdout is captured by $() in the shell.
	tty, err := os.OpenFile("/dev/tty", os.O_RDWR, 0)
	if err != nil {
		return "", fmt.Errorf("failed to open /dev/tty: %w", err)
	}
	defer func() { _ = tty.Close() }()

	m := newModel(repoRoot)
	p := tea.NewProgram(m, tea.WithInput(tty), tea.WithOutput(tty))
	finalModel, err := p.Run()
	if err != nil {
		return "", err
	}

	fm := finalModel.(model)
	return fm.result, nil
}

// findRepoRoot discovers the common git repository root.
// Uses git CLI for reliable resolution through worktree links.
func findRepoRoot() (string, error) {
	return findRepoRootCLI()
}
