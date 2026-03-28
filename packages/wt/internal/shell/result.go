package shell

import "strings"

// Result action types emitted to stdout.
const (
	ActionCD         = "cd"
	ActionCheckout   = "checkout"
	ActionCDCheckout = "cd-checkout"
	ActionClaude     = "claude"
	ActionClaudeTpl  = "claude-tpl"
)

// ParseAction splits a result string like "cd:/path" into action and target.
func ParseAction(result string) (action, target string) {
	parts := strings.SplitN(result, ":", 2)
	if len(parts) == 2 {
		return parts[0], parts[1]
	}
	return result, ""
}
