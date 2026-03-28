package tui

import (
	"fmt"
	"strings"

	"charm.land/lipgloss/v2"
)

// postCreateAction represents the action to take after creating a worktree.
type postCreateAction int

const (
	actionCD postCreateAction = iota
	actionClaude
	actionClaudeTpl
)

var actionLabels = []string{
	"cd — Change directory",
	"claude — Launch Claude",
	"claude (template) — Launch Claude with template",
}

// actionMenu renders the post-create action selection.
type actionMenu struct {
	cursor  int
	choices []string
	hasTpl  bool // whether .wt/template exists
}

func newActionMenu(hasTpl bool) actionMenu {
	choices := actionLabels
	if !hasTpl {
		choices = choices[:2]
	}
	return actionMenu{
		cursor:  0,
		choices: choices,
		hasTpl:  hasTpl,
	}
}

func (am *actionMenu) moveUp() {
	if am.cursor > 0 {
		am.cursor--
	}
}

func (am *actionMenu) moveDown() {
	if am.cursor < len(am.choices)-1 {
		am.cursor++
	}
}

func (am actionMenu) selected() postCreateAction {
	return postCreateAction(am.cursor)
}

func (am actionMenu) View() string {
	label := lipgloss.NewStyle().
		Foreground(colMauve).
		Bold(true).
		Render("What would you like to do?")

	selectedStyle := lipgloss.NewStyle().
		Foreground(colLavender).
		Bold(true)
	normalStyle := lipgloss.NewStyle().
		Foreground(colText)
	cursorStyle := lipgloss.NewStyle().
		Foreground(colMauve).
		Bold(true)

	helpLine := helpKeyStyle.Render("enter") + helpStyle.Render(" select") +
		helpSepStyle.Render(" │ ") +
		helpKeyStyle.Render("esc") + helpStyle.Render(" cancel")

	var b strings.Builder
	fmt.Fprintln(&b)
	fmt.Fprintln(&b, label)
	fmt.Fprintln(&b)

	for i, choice := range am.choices {
		if i == am.cursor {
			fmt.Fprintf(&b, "%s %s\n", cursorStyle.Render("▸"), selectedStyle.Render(choice))
		} else {
			fmt.Fprintf(&b, "  %s\n", normalStyle.Render(choice))
		}
	}

	fmt.Fprintln(&b)
	fmt.Fprintln(&b, helpLine)
	return b.String()
}
