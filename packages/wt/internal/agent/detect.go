package agent

import (
	"os/exec"
	"regexp"
	"strconv"
	"strings"
)

// DetectAgents returns a map of worktree path -> number of active
// claude/codex agent processes with their cwd set to that path.
func DetectAgents() map[string]int {
	result := make(map[string]int)

	// Find claude/codex process PIDs
	psOut, err := exec.Command("ps", "-eo", "pid,comm").Output()
	if err != nil {
		return result
	}

	var pids []string
	re := regexp.MustCompile(`(?i)(claude|codex)`)
	for _, line := range strings.Split(string(psOut), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || !re.MatchString(line) {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) >= 2 {
			if _, err := strconv.Atoi(fields[0]); err == nil {
				pids = append(pids, fields[0])
			}
		}
	}

	if len(pids) == 0 {
		return result
	}

	// Get cwd for each PID via lsof
	args := append([]string{"-d", "cwd", "-Fn", "-a"}, pidArgs(pids)...)
	lsofOut, err := exec.Command("lsof", args...).Output()
	if err != nil {
		return result
	}

	// Parse lsof output: lines starting with 'n' contain the path
	for _, line := range strings.Split(string(lsofOut), "\n") {
		if strings.HasPrefix(line, "n") {
			path := line[1:]
			result[path]++
		}
	}

	return result
}

func pidArgs(pids []string) []string {
	var args []string
	for _, pid := range pids {
		args = append(args, "-p", pid)
	}
	return args
}
