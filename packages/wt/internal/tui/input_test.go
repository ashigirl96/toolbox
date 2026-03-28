package tui

import "testing"

func TestSafeName(t *testing.T) {
	tests := []struct {
		input string
		want  string
	}{
		{"feature-x", "feature-x"},
		{"feat/add-login", "feat-add-login"},
		{"  spaces  ", "spaces"},
		{"simple", "simple"},
		{"a/b/c", "a-b-c"},
	}

	for _, tt := range tests {
		got := safeName(tt.input)
		if got != tt.want {
			t.Errorf("safeName(%q) = %q, want %q", tt.input, got, tt.want)
		}
	}
}

func TestValidateName(t *testing.T) {
	valid := []string{"feature-x", "main", "test123", "a-b-c"}
	for _, name := range valid {
		if err := validateName(name); err != nil {
			t.Errorf("validateName(%q) returned error: %v", name, err)
		}
	}

	invalid := []string{"", "feat/x", "has spaces", "under_score", "dot.name"}
	for _, name := range invalid {
		if err := validateName(name); err == nil {
			t.Errorf("validateName(%q) should have returned error", name)
		}
	}
}
