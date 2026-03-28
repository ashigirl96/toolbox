package tui

import (
	"charm.land/bubbles/v2/list"
	"charm.land/lipgloss/v2"
)

// Catppuccin Mocha palette
var (
	colBase     = lipgloss.Color("#1e1e2e")
	colSurface1 = lipgloss.Color("#45475a")
	colOverlay0 = lipgloss.Color("#6c7086")
	colSubtext0 = lipgloss.Color("#a6adc8")
	colText     = lipgloss.Color("#cdd6f4")
	colLavender = lipgloss.Color("#b4befe")
	colBlue     = lipgloss.Color("#89b4fa")
	colGreen    = lipgloss.Color("#a6e3a1")
	colYellow   = lipgloss.Color("#f9e2af")
	colRed      = lipgloss.Color("#f38ba8")
	colMauve    = lipgloss.Color("#cba6f7")
	colTeal     = lipgloss.Color("#94e2d5")
)

// List styles
func customListStyles() list.Styles {
	s := list.DefaultStyles(true)

	s.Title = lipgloss.NewStyle().
		Foreground(colBase).
		Background(colMauve).
		Bold(true).
		Padding(0, 1)

	s.TitleBar = lipgloss.NewStyle().Padding(0, 0, 1, 2)

	s.ActivePaginationDot = lipgloss.NewStyle().
		Foreground(colMauve).
		SetString("•")
	s.InactivePaginationDot = lipgloss.NewStyle().
		Foreground(colSurface1).
		SetString("•")

	s.NoItems = lipgloss.NewStyle().
		Foreground(colOverlay0)

	s.HelpStyle = lipgloss.NewStyle().Padding(1, 0, 0, 2)

	return s
}

// Preview pane
var previewBorderStyle = lipgloss.NewStyle().
	Border(lipgloss.RoundedBorder()).
	BorderForeground(colSurface1).
	Padding(0, 1)

// Help bar
var (
	helpStyle = lipgloss.NewStyle().
			Foreground(colOverlay0)

	helpKeyStyle = lipgloss.NewStyle().
			Foreground(colLavender).
			Bold(true)

	helpSepStyle = lipgloss.NewStyle().
			Foreground(colSurface1)
)

// Status
var (
	pendingStyle = lipgloss.NewStyle().
			Foreground(colYellow).
			Italic(true)

	committingStyle = lipgloss.NewStyle().
			Foreground(colBlue).
			Bold(true)

	errorStyle = lipgloss.NewStyle().
			Foreground(colRed)
)
