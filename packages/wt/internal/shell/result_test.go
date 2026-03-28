package shell

import "testing"

func TestParseAction(t *testing.T) {
	tests := []struct {
		input      string
		wantAction string
		wantTarget string
	}{
		{"cd:/path/to/dir", "cd", "/path/to/dir"},
		{"checkout:feature-x", "checkout", "feature-x"},
		{"claude-tpl:name:/path", "claude-tpl", "name:/path"},
		{"cd-checkout:/dir:branch", "cd-checkout", "/dir:branch"},
		{"", "", ""},
		{"nocolon", "nocolon", ""},
	}

	for _, tt := range tests {
		action, target := ParseAction(tt.input)
		if action != tt.wantAction || target != tt.wantTarget {
			t.Errorf("ParseAction(%q) = (%q, %q), want (%q, %q)",
				tt.input, action, target, tt.wantAction, tt.wantTarget)
		}
	}
}
