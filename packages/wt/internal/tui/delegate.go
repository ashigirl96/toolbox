package tui

import (
	"fmt"
	"io"
	"strings"

	"charm.land/bubbles/v2/list"
	tea "charm.land/bubbletea/v2"
	"charm.land/lipgloss/v2"
	"github.com/charmbracelet/x/ansi"
)

// itemDelegate renders list items with per-type coloring.
type itemDelegate struct {
	showDescription bool
	height          int
	spacing         int
}

func newItemDelegate() itemDelegate {
	return itemDelegate{
		showDescription: true,
		height:          2,
		spacing:         1,
	}
}

func (d itemDelegate) Height() int {
	if d.showDescription {
		return d.height
	}
	return 1
}

func (d itemDelegate) Spacing() int { return d.spacing }

func (d itemDelegate) Update(_ tea.Msg, _ *list.Model) tea.Cmd { return nil }

func (d itemDelegate) Render(w io.Writer, m list.Model, index int, listItem list.Item) {
	it, ok := listItem.(item)
	if !ok {
		return
	}

	if m.Width() <= 0 {
		return
	}

	isSelected := index == m.Index()
	textWidth := m.Width() - 4 // padding

	title := it.Title()
	desc := it.Description()
	title = ansi.Truncate(title, textWidth, "…")
	if d.showDescription {
		var lines []string
		for i, line := range strings.Split(desc, "\n") {
			if i >= d.height-1 {
				break
			}
			lines = append(lines, ansi.Truncate(line, textWidth, "…"))
		}
		desc = strings.Join(lines, "\n")
	}

	// Pick styles based on item type and selection
	var titleStyle, descStyle lipgloss.Style

	if isSelected {
		titleStyle, descStyle = d.selectedStyles(it)
	} else {
		titleStyle, descStyle = d.normalStyles(it)
	}

	renderedTitle := titleStyle.Render(title)
	if it.prNumber > 0 {
		renderedTitle += " " + renderPRBadge(it.prNumber, it.prState)
	}
	renderedDesc := descStyle.Render(desc)

	if d.showDescription {
		_, _ = fmt.Fprintf(w, "%s\n%s", renderedTitle, renderedDesc)
	} else {
		_, _ = fmt.Fprintf(w, "%s", renderedTitle)
	}
}

func renderPRBadge(number int, state string) string {
	label := fmt.Sprintf(" #%d %s ", number, state)

	style := lipgloss.NewStyle().Foreground(colBase).Bold(true)

	switch state {
	case "OPEN":
		style = style.Background(colGreen)
	case "MERGED":
		style = style.Background(colMauve)
	case "CLOSED":
		style = style.Background(colRed)
	default:
		style = style.Background(colOverlay0)
	}

	return style.Render(label)
}

func (d itemDelegate) normalStyles(it item) (title, desc lipgloss.Style) {
	pad := lipgloss.NewStyle().Padding(0, 0, 0, 2)

	switch {
	case it.typ == itemTypeNew:
		title = pad.Foreground(colGreen).Bold(true)
		desc = pad.Foreground(colOverlay0)
	case it.isCurrent:
		title = pad.Foreground(colTeal).Bold(true)
		desc = pad.Foreground(colOverlay0)
	case it.isDefault:
		title = pad.Foreground(colYellow).Bold(true)
		desc = pad.Foreground(colOverlay0)
	case it.typ == itemTypeWorktree:
		title = pad.Foreground(colText)
		desc = pad.Foreground(colOverlay0)
	default: // branch
		title = pad.Foreground(colSubtext0)
		desc = pad.Foreground(colSurface1)
	}
	return
}

func (d itemDelegate) selectedStyles(it item) (title, desc lipgloss.Style) {
	base := lipgloss.NewStyle().
		Border(lipgloss.ThickBorder(), false, false, false, true).
		Padding(0, 0, 0, 1)

	switch {
	case it.typ == itemTypeNew:
		title = base.BorderForeground(colGreen).Foreground(colGreen).Bold(true)
		desc = base.BorderForeground(colGreen).Foreground(colOverlay0)
	case it.isCurrent:
		title = base.BorderForeground(colTeal).Foreground(colTeal).Bold(true)
		desc = base.BorderForeground(colTeal).Foreground(colSubtext0)
	case it.isDefault:
		title = base.BorderForeground(colYellow).Foreground(colYellow).Bold(true)
		desc = base.BorderForeground(colYellow).Foreground(colSubtext0)
	case it.typ == itemTypeWorktree:
		title = base.BorderForeground(colMauve).Foreground(colLavender).Bold(true)
		desc = base.BorderForeground(colMauve).Foreground(colSubtext0)
	default: // branch
		title = base.BorderForeground(colBlue).Foreground(colBlue).Bold(true)
		desc = base.BorderForeground(colBlue).Foreground(colOverlay0)
	}
	return
}
