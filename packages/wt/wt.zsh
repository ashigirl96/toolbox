#!/usr/bin/env zsh
# wt.zsh — Thin zsh wrapper for the wt Go binary.
# Source this file in your .zshrc to get the `wt` function and ctrl+q keybinding.
#
# Usage:
#   source /path/to/wt.zsh
#
# Requirements:
#   - wt-bin must be on $PATH (or set WT_BIN to its path)

_wt_bin="${WT_BIN:-wt-bin}"

# Main dispatcher function
wt() {
    local result
    case "${1:-}" in
        cd)
            shift
            result="$("$_wt_bin" cd "$@")"
            ;;
        init|rm|merge|completion|help|--help|-h)
            "$_wt_bin" "$@"
            return $?
            ;;
        "")
            # No args = interactive TUI
            result="$("$_wt_bin" 2>/dev/null)"
            ;;
        *)
            "$_wt_bin" "$@"
            return $?
            ;;
    esac

    [[ -z "$result" ]] && return 0
    _wt_exec_result "$result"
}

# Execute a result action string
_wt_exec_result() {
    local result="$1"
    local action="${result%%:*}"
    local target="${result#*:}"

    case "$action" in
        cd)
            cd "$target" || return 1
            ;;
        checkout)
            git checkout "$target"
            ;;
        cd-checkout)
            local _dir="${target%%:*}"
            local _branch="${target#*:}"
            cd "$_dir" && git checkout "$_branch"
            ;;
        claude)
            cd "$target" && claude --dangerously-skip-permissions
            ;;
        claude-tpl)
            local wt_name="${target%%:*}"
            local wt_path="${target#*:}"
            local _repo_root content tpl_path
            _repo_root="$(git -C "$wt_path" rev-parse --git-common-dir | xargs dirname | xargs realpath)"
            tpl_path="$_repo_root/.wt/template"
            if [[ -f "$tpl_path" ]]; then
                content="$(sed "s/\$WT_NAME/$wt_name/g; s/\${WT_NAME}/$wt_name/g" "$tpl_path")"
                cd "$wt_path" && echo "$content" | claude --dangerously-skip-permissions
            else
                cd "$wt_path" && claude --dangerously-skip-permissions
            fi
            ;;
    esac
}

# ZLE widget for interactive mode (ctrl+q)
if [[ -o interactive ]]; then
    wt-interactive() {
        local result tmpfile
        tmpfile="$(mktemp)"

        # Run TUI, capture result to file (avoids xtrace pollution)
        "$_wt_bin" > "$tmpfile" 2>/dev/null
        result="$(cat "$tmpfile")"
        rm -f "$tmpfile"

        if [[ -z "$result" ]]; then
            zle clear-screen
            zle reset-prompt
            return
        fi

        local action="${result%%:*}"
        local target="${result#*:}"

        BUFFER=""
        case "$action" in
            cd)
                BUFFER="cd ${(q)target}"
                ;;
            checkout)
                BUFFER="git checkout ${(q)target}"
                ;;
            cd-checkout)
                local _dir="${target%%:*}"
                local _branch="${target#*:}"
                BUFFER="cd ${(q)_dir} && git checkout ${(q)_branch}"
                ;;
            claude)
                BUFFER="cd ${(q)target} && claude --dangerously-skip-permissions"
                ;;
            claude-tpl)
                local wt_name="${target%%:*}"
                local wt_path="${target#*:}"
                local _repo_root tpl_path content
                _repo_root="$(git -C "$wt_path" rev-parse --git-common-dir | xargs dirname | xargs realpath)"
                tpl_path="$_repo_root/.wt/template"
                if [[ -f "$tpl_path" ]]; then
                    content="$(sed "s/\$WT_NAME/$wt_name/g; s/\${WT_NAME}/$wt_name/g" "$tpl_path")"
                    BUFFER="cd ${(q)wt_path} && echo ${(q)content} | claude --dangerously-skip-permissions"
                else
                    BUFFER="cd ${(q)wt_path} && claude --dangerously-skip-permissions"
                fi
                ;;
            *)
                # Unknown action — do nothing
                zle clear-screen
                zle reset-prompt
                return
                ;;
        esac

        zle clear-screen
        zle accept-line
    }
    zle -N wt-interactive
    bindkey '^q' wt-interactive
fi
