package tui

import (
	"fmt"
	"regexp"
	"strings"

	"charm.land/bubbles/v2/textinput"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
)

var validNameRE = regexp.MustCompile(`^[a-zA-Z0-9\-]+$`)

// inputModel wraps a textinput for worktree name entry.
type inputModel struct {
	textInput textinput.Model
	err       string
}

func newInputModel() inputModel {
	ti := textinput.New()
	ti.Placeholder = "feature-name"
	ti.CharLimit = 64
	ti.SetWidth(40)
	ti.Focus()
	return inputModel{textInput: ti}
}

func (im inputModel) Update(msg tea.Msg) (inputModel, tea.Cmd) {
	var cmd tea.Cmd
	im.textInput, cmd = im.textInput.Update(msg)
	im.err = "" // clear error on any input
	return im, cmd
}

func (im inputModel) View() string {
	label := lipgloss.NewStyle().
		Foreground(colMauve).
		Bold(true).
		Render("New worktree name:")

	helpLine := helpKeyStyle.Render("enter") + helpStyle.Render(" create") +
		helpSepStyle.Render(" │ ") +
		helpKeyStyle.Render("esc") + helpStyle.Render(" cancel")

	var b strings.Builder
	fmt.Fprintln(&b)
	fmt.Fprintln(&b, label)
	fmt.Fprintln(&b)
	fmt.Fprintln(&b, im.textInput.View())
	if im.err != "" {
		fmt.Fprintln(&b)
		fmt.Fprintln(&b, errorStyle.Render(im.err))
	}
	fmt.Fprintln(&b)
	fmt.Fprintln(&b, helpLine)
	return b.String()
}

func (im inputModel) Value() string {
	return im.textInput.Value()
}

// safeName converts a branch-like name to a valid worktree name.
// Replaces / with - and strips invalid characters.
func safeName(name string) string {
	name = strings.ReplaceAll(name, "/", "-")
	name = strings.TrimSpace(name)
	return name
}

func validateName(name string) error {
	if name == "" {
		return fmt.Errorf("name cannot be empty")
	}
	if !validNameRE.MatchString(name) {
		return fmt.Errorf("invalid name: only a-z, 0-9, and - are allowed")
	}
	return nil
}
