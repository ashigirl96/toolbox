package gh

import (
	"encoding/json"
	"os/exec"
)

// PRInfo holds PR metadata for a branch.
type PRInfo struct {
	Number int    `json:"number"`
	State  string `json:"state"` // "OPEN", "MERGED", "CLOSED"
}

type prListEntry struct {
	Number  int    `json:"number"`
	State   string `json:"state"`
	HeadRef string `json:"headRefName"`
}

// FetchPRs fetches all PRs via `gh pr list` and returns a map of branch -> PRInfo.
func FetchPRs() map[string]PRInfo {
	result := make(map[string]PRInfo)

	out, err := exec.Command("gh", "pr", "list",
		"--state", "all",
		"--limit", "100",
		"--json", "number,state,headRefName",
	).Output()
	if err != nil {
		return result
	}

	var entries []prListEntry
	if err := json.Unmarshal(out, &entries); err != nil {
		return result
	}

	for _, e := range entries {
		result[e.HeadRef] = PRInfo{
			Number: e.Number,
			State:  e.State,
		}
	}

	return result
}
