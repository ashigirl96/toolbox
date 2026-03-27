# wt — Interactive worktree/branch manager
#
# Source this file in your .zshrc or zsh plugin.
# Keybinding: ctrl+q → interactive worktree/branch selector
#
# Commands:
#   wt init [--replace]   — Generate .wt/setup hook template
#   wt cd [name]          — cd into worktree (no args = repo root)
#   wt rm [name] [-f]     — Remove worktree + branch

# Resolve command paths at source time (zsh local PATH= doesn't reliably update command hash)
_WT_GIT="$(command -v git)"
_WT_FZF="$(command -v fzf)"
_WT_GUM="$(command -v gum 2>/dev/null)"
_WT_GH="$(command -v gh 2>/dev/null)"
_WT_CURL="$(command -v curl 2>/dev/null)"
_WT_ZSH="$(command -v zsh)"
_WT_MKDIR="$(command -v mkdir)"
_WT_MKTEMP="$(command -v mktemp)"
_WT_SLEEP="$(command -v sleep)"
_WT_REALPATH="$(command -v realpath)"
_WT_SCRIPT_PATH="${${(%):-%N}:A}"

# ── Helpers ──────────────────────────────────────────────────────────

_wt_repo_root() {
  local git_common_dir
  git_common_dir="$("$_WT_GIT" rev-parse --git-common-dir 2>/dev/null)" || return 1
  "$_WT_REALPATH" "$(dirname "$git_common_dir")"
}

_wt_safe_name() {
  echo "${1//\//-}"
}

_wt_worktree_dir() {
  local repo_root="$1"
  local safe_name="$(_wt_safe_name "$2")"
  echo "$repo_root/.worktrees/$safe_name"
}

# Detect branch name from current worktree directory
_wt_detect_worktree_branch() {
  local repo_root="$1"
  if [[ "$PWD" == */.worktrees/* ]]; then
    local safe_name="${PWD##*/.worktrees/}"
    safe_name="${safe_name%%/*}"
    local wt_dir="$repo_root/.worktrees/$safe_name"
    "$_WT_GIT" -C "$repo_root" worktree list --porcelain \
      | command grep -A2 "^worktree ${wt_dir}$" \
      | command grep '^branch ' \
      | command sed 's|^branch refs/heads/||'
  fi
}

_wt_filter_visible_items() {
  awk -F'\t' '{t=$5; gsub(/\033\[[0-9;]*m/,"",t); if(t ~ /[^ \t\r]/) print}'
}

_wt_runtime_worker_count_file() {
  local runtime_dir="$1"
  printf '%s/workers\n' "$runtime_dir"
}

_wt_runtime_acquire() {
  local runtime_dir="$1"
  local count_file
  local count=0

  count_file="$(_wt_runtime_worker_count_file "$runtime_dir")"
  if [[ -f "$count_file" ]]; then
    count=$(<"$count_file")
  fi
  count=$(( count + 1 ))
  printf '%s\n' "$count" > "$count_file"
}

_wt_runtime_release() {
  local runtime_dir="$1"
  local count_file
  local count=0

  count_file="$(_wt_runtime_worker_count_file "$runtime_dir")"
  if [[ -f "$count_file" ]]; then
    count=$(<"$count_file")
  fi

  if (( count <= 1 )); then
    command rm -rf "$runtime_dir"
  else
    count=$(( count - 1 ))
    printf '%s\n' "$count" > "$count_file"
  fi
}

_wt_runtime_cleanup_if_idle() {
  local runtime_dir="$1"
  local count_file
  local count=0

  count_file="$(_wt_runtime_worker_count_file "$runtime_dir")"
  if [[ -f "$count_file" ]]; then
    count=$(<"$count_file")
  fi

  (( count == 0 )) && command rm -rf "$runtime_dir"
}

_wt_item_status_file() {
  local status_dir="$1"
  local type="$2"
  local branch="$3"
  local item_path="$4"
  local hash
  hash=$(printf '%s\t%s\t%s' "$type" "$branch" "$item_path" | "$_WT_GIT" hash-object --stdin)
  printf '%s/%s\n' "$status_dir" "$hash"
}

_wt_pending_delete_contains() {
  local pending_file="$1"
  local type="$2"
  local branch="$3"
  local item_path="$4"

  [[ -f "$pending_file" ]] || return 1
  command grep -Fqx -- "$(printf '%s\t%s\t%s' "$type" "$branch" "$item_path")" "$pending_file"
}

_wt_pending_delete_add() {
  local pending_file="$1"
  local type="$2"
  local branch="$3"
  local item_path="$4"

  _wt_pending_delete_contains "$pending_file" "$type" "$branch" "$item_path" && return 1
  printf '%s\t%s\t%s\n' "$type" "$branch" "$item_path" >> "$pending_file"
}

_wt_pending_delete_remove() {
  local pending_file="$1"
  local type="$2"
  local branch="$3"
  local item_path="$4"

  [[ -f "$pending_file" ]] || return 0

  local tmp_file="${pending_file}.$$"
  : > "$tmp_file"
  while IFS=$'\t' read -r pending_type pending_branch pending_path; do
    [[ "$pending_type" == "$type" && "$pending_branch" == "$branch" && "$pending_path" == "$item_path" ]] && continue
    printf '%s\t%s\t%s\n' "$pending_type" "$pending_branch" "$pending_path" >> "$tmp_file"
  done < "$pending_file"
  command mv "$tmp_file" "$pending_file"
}

_wt_build_list_command() {
  local repo_root="$1"
  local pending_file="$2"

  print -r -- ". ${(q)_WT_SCRIPT_PATH}; _wt_list_items ${(q)repo_root} ${(q)pending_file} | _wt_filter_visible_items"
}

_wt_refresh_fzf_list() {
  local repo_root="$1"
  local pending_file="$2"
  local fzf_port="$3"

  [[ -n "$fzf_port" && -n "$_WT_CURL" ]] || return 0

  local list_cmd
  list_cmd="$(_wt_build_list_command "$repo_root" "$pending_file")"
  "$_WT_CURL" -fsS -X POST "http://127.0.0.1:${fzf_port}" --data "reload($list_cmd)+refresh-preview" >/dev/null 2>&1 || true
}

_wt_start_delete() {
  local repo_root="$1"
  local type="$2"
  local branch="$3"
  local item_path="$4"
  local pending_file="$5"
  local status_dir="$6"
  local fzf_port="$7"
  local runtime_dir="${pending_file:h}"

  [[ "$type" == "WT" || "$type" == "BR" ]] || return 0
  _wt_pending_delete_add "$pending_file" "$type" "$branch" "$item_path" || return 0
  _wt_runtime_acquire "$runtime_dir"

  (
    local status_file
    local rc=0

    status_file="$(_wt_item_status_file "$status_dir" "$type" "$branch" "$item_path")"
    command rm -f "$status_file"

    _wt_delete_entry "$repo_root" "$type" "$branch" "$item_path" "$status_file"
    rc=$?

    _wt_pending_delete_remove "$pending_file" "$type" "$branch" "$item_path"
    if [[ $rc -eq 0 ]]; then
      command rm -f "$status_file"
    fi

    _wt_refresh_fzf_list "$repo_root" "$pending_file" "$fzf_port"
    _wt_runtime_release "$runtime_dir"
  ) >/dev/null 2>&1 &!
}

_wt_delete_entry() {
  local repo_root="$1"
  local type="$2"
  local branch="$3"
  local item_path="$4"
  local status_file="$5"

  : > "$status_file"

  if [[ "$type" == "WT" ]]; then
    if [[ "$item_path" == "$repo_root" ]]; then
      printf 'Cannot delete main worktree: %s\n' "$item_path" > "$status_file"
      printf "Checkout another branch/worktree, then delete '%s'.\n" "$branch" >> "$status_file"
      return 1
    fi

    printf 'Deleting worktree %s...\n' "$branch" > "$status_file"
    if ! "$_WT_GIT" -C "$repo_root" worktree remove --force "$item_path" >> "$status_file" 2>&1; then
      return 1
    fi

    printf 'Deleting branch %s...\n' "$branch" > "$status_file"
    if ! "$_WT_GIT" -C "$repo_root" branch -D "$branch" >> "$status_file" 2>&1; then
      printf "Removed worktree, but failed to delete branch '%s'.\n" "$branch" >> "$status_file"
      return 1
    fi

    return 0
  fi

  if [[ "$type" == "BR" ]]; then
    printf 'Deleting branch %s...\n' "$branch" > "$status_file"
    if ! "$_WT_GIT" -C "$repo_root" branch -D "$branch" >> "$status_file" 2>&1; then
      return 1
    fi

    return 0
  fi

  printf 'Unsupported entry type: %s\n' "$type" > "$status_file"
  return 1
}

_wt_preview_item() {
  local repo_root="$1"
  local pending_file="$2"
  local status_dir="$3"
  local type="$4"
  local branch="$5"
  local item_path="$6"
  local status_file

  status_file="$(_wt_item_status_file "$status_dir" "$type" "$branch" "$item_path")"

  if [[ -s "$status_file" ]]; then
    printf "\033[1;31m--- Delete status ---\033[0m\n"
    command cat "$status_file"
    return 0
  fi

  if _wt_pending_delete_contains "$pending_file" "$type" "$branch" "$item_path"; then
    if [[ "$type" == "WT" ]]; then
      printf "\033[1;33mDeleting worktree: %s\033[0m\n" "$branch"
      printf "Path: %s\n" "$item_path"
    elif [[ "$type" == "BR" ]]; then
      printf "\033[1;33mDeleting branch: %s\033[0m\n" "$branch"
    fi
    return 0
  fi

  if [[ "$type" == "WT" ]]; then
    printf "\033[1;32mWorktree: %s\033[0m\n" "$branch"
    printf "Path: %s\n" "$item_path"
    printf "HEAD: %s\n\n" "$("$_WT_GIT" -C "$item_path" rev-parse --short HEAD 2>/dev/null)"
    printf "\033[1m--- Status ---\033[0m\n"
    "$_WT_GIT" -C "$item_path" status -sb 2>/dev/null
    printf "\n\033[1m--- Recent commits ---\033[0m\n"
    "$_WT_GIT" -C "$item_path" log --oneline -8 2>/dev/null
  elif [[ "$type" == "BR" ]]; then
    printf "\033[1;34mBranch: %s\033[0m\n\n" "$branch"
    printf "\033[1m--- Recent commits ---\033[0m\n"
    "$_WT_GIT" -C "$repo_root" log --oneline -10 "$branch" 2>/dev/null
  else
    printf "\033[1;33mCreate a new worktree\033[0m\n\n"
    printf "Press Enter to create a new worktree from current HEAD.\n"
    printf "You will be prompted for a name.\n"
  fi
}

# Wrapper: gum input with fallback
_wt_input() {
  if [[ -n "$_WT_GUM" ]]; then
    "$_WT_GUM" input "$@"
  else
    local placeholder=""
    local next_is_placeholder=false
    for arg in "$@"; do
      if $next_is_placeholder; then
        placeholder="$arg"
        next_is_placeholder=false
      elif [[ "$arg" == "--placeholder" ]]; then
        next_is_placeholder=true
      elif [[ "$arg" == --placeholder=* ]]; then
        placeholder="${arg#--placeholder=}"
      fi
    done
    local val
    read "val?${placeholder:+$placeholder: }" && echo "$val"
  fi
}

# Wrapper: gum spin with fallback (all output to stderr to avoid polluting result capture)
_wt_spin() {
  if [[ -n "$_WT_GUM" ]]; then
    "$_WT_GUM" spin "$@" >&2
  else
    # Strip gum flags, find -- separator, run the rest
    local found_sep=false
    local cmd=()
    for arg in "$@"; do
      if $found_sep; then
        cmd+=("$arg")
      elif [[ "$arg" == "--" ]]; then
        found_sep=true
      fi
    done
    "${cmd[@]}" >&2
  fi
}

# Wrapper: gum confirm with fallback (TUI to stderr to avoid polluting result capture)
_wt_confirm() {
  if [[ -n "$_WT_GUM" ]]; then
    "$_WT_GUM" confirm "$@" >&2
  else
    local response
    read "response?$1 (y/N): "
    [[ "$response" == [yY]* ]]
  fi
}

# Wrapper: gum choose with fallback
_wt_choose() {
  if [[ -n "$_WT_GUM" ]]; then
    "$_WT_GUM" choose "$@"
  else
    local -a options=()
    local header="" skip_next=false
    for arg in "$@"; do
      if $skip_next; then header="$arg"; skip_next=false
      elif [[ "$arg" == "--header" ]]; then skip_next=true
      elif [[ "$arg" == --header=* ]]; then header="${arg#--header=}"
      elif [[ "$arg" != --* ]]; then options+=("$arg")
      fi
    done
    [[ -n "$header" ]] && echo "$header" >&2
    local i=1
    for opt in "${options[@]}"; do echo "  $i) $opt" >&2; ((i++)); done
    local choice
    read "choice?Pick [1-${#options[@]}]: "
    if [[ "$choice" -ge 1 && "$choice" -le ${#options[@]} ]] 2>/dev/null; then
      echo "${options[$choice]}"
    fi
  fi
}

# Post-creation action menu. Prints result_action to stdout.
# Args: $1=repo_root  $2=safe_name  $3=wt_dir
_wt_post_create_action() {
  local repo_root="$1" safe_name="$2" wt_dir="$3"
  local -a choices=()
  [[ -f "$repo_root/.wt/template" ]] && choices+=("claude (template)")
  choices+=("claude" "cd")

  local choice
  choice=$(_wt_choose --header "Open worktree" "${choices[@]}")

  case "$choice" in
    "claude (template)") echo "claude-tpl:${safe_name}:${wt_dir}" ;;
    "claude")            echo "claude:${wt_dir}" ;;
    *)                   echo "cd:${wt_dir}" ;;
  esac
}

# ── List Generator ───────────────────────────────────────────────────

_wt_list_items() {
  local repo_root="$1"
  local pending_file="${2:-}"
  local current_dir="$PWD"

  # Collect worktree branches into associative array
  local -A wt_branches

  # ── Phase A: Batch PR data (single network call) ──
  local -A pr_numbers pr_states
  if [[ -n "$_WT_GH" ]]; then
    while IFS=$'\t' read -r _branch _number _state; do
      [[ -n "$_branch" ]] || continue
      pr_numbers[$_branch]="$_number"
      pr_states[$_branch]="$_state"
    done < <("$_WT_GH" pr list --state all --limit 200 \
      --json headRefName,number,state \
      --template '{{range .}}{{.headRefName}}	{{.number}}	{{.state}}{{"\n"}}{{end}}' 2>/dev/null)
  fi

  # ── Phase B: Claude/Codex process detection ──
  local -A agent_counts
  local _pids
  _pids=$(command ps -eo pid,comm 2>/dev/null | awk '$2 == "claude" || $2 == "codex" {printf "%s,",$1}')
  _pids="${_pids%,}"
  if [[ -n "$_pids" ]]; then
    while IFS= read -r _cwd; do
      [[ -n "$_cwd" ]] || continue
      agent_counts[$_cwd]=$(( ${agent_counts[$_cwd]:-0} + 1 ))
    done < <(command lsof -d cwd -a -p "$_pids" 2>/dev/null | awk 'NR>1 {print $NF}')
  fi

  local wt_path="" wt_branch="" wt_head=""
  while IFS= read -r line; do
    case "$line" in
      "worktree "*)
        wt_path="${line#worktree }"
        ;;
      "HEAD "*)
        wt_head="${line#HEAD }"
        wt_head="${wt_head:0:7}"
        ;;
      "branch "*)
        wt_branch="${line#branch refs/heads/}"
        wt_branches[$wt_branch]=1
        ;;
      "detached")
        wt_branch="(detached)"
        ;;
      "bare")
        wt_branch=""
        ;;
      "")
        if [[ -n "$wt_path" && -n "$wt_branch" ]]; then
          local marker=" "
          [[ "$wt_path" == "$current_dir" ]] && marker="*"

          # PR badge: [#XXX] with bg color — green=OPEN, magenta=MERGED, red=CLOSED
          local pr_ind=""
          if [[ -n "${pr_numbers[$wt_branch]+x}" ]]; then
            local _num="${pr_numbers[$wt_branch]}"
            local _st="${pr_states[$wt_branch]}"
            case "$_st" in
              OPEN)   pr_ind=$'  \033[30;42m [#'"${_num}"$'] \033[0m' ;;
              MERGED) pr_ind=$'  \033[30;45m [#'"${_num}"$'] \033[0m' ;;
              CLOSED) pr_ind=$'  \033[30;41m [#'"${_num}"$'] \033[0m' ;;
            esac
          fi

          # Agent count
          local agent_ind=""
          local _ac=0
          local _cwd
          for _cwd in "${(@k)agent_counts}"; do
            [[ "$_cwd" == "$wt_path" || "$_cwd" == "$wt_path/"* ]] || continue
            # Don't count agents in .worktrees/ subdirs for the repo root worktree
            [[ "$wt_path" == "$repo_root" && "$_cwd" == "$repo_root/.worktrees/"* ]] && continue
            (( _ac += agent_counts[$_cwd] ))
          done
          (( _ac > 0 )) && agent_ind=$'  \033[33m'"🤖${_ac}"$'\033[0m'

          local display=$'\033[32m'"$marker $wt_branch"$'\033[0m'"$pr_ind""$agent_ind"
          local marked_display="$display"
          if _wt_pending_delete_contains "$pending_file" "WT" "$wt_branch" "$wt_path"; then
            marked_display=$'\033[33mDeleting '$wt_branch$'...\033[0m'
          fi

          printf "WT\t%s\t%s\t%s\t%s\n" \
            "$wt_branch" "$wt_path" "$display" "$marked_display"
        fi
        wt_path="" wt_branch="" wt_head=""
        ;;
    esac
  done < <("$_WT_GIT" -C "$repo_root" worktree list --porcelain; echo "")

  # Branches not already checked out as worktrees
  while IFS= read -r line; do
    # Strip leading whitespace and markers
    line="${line#  }"
    line="${line#\* }"
    line="${line#+ }"
    # Strip remote tracking info: "branch abc123 [origin/main]" -> just branch name
    line="${line%% \[*}"
    # Trim trailing whitespace / CR
    line="${line%%[[:space:]]#}"
    line="${line%$'\r'}"
    [[ -z "$line" || "$line" =~ ^[[:space:]]*$ ]] && continue
    # Skip if this branch is already a worktree
    [[ -n "${wt_branches[$line]+x}" ]] && continue

    # PR badge: [#XXX] with bg color
    local pr_ind=""
    if [[ -n "${pr_numbers[$line]+x}" ]]; then
      local _num="${pr_numbers[$line]}"
      local _st="${pr_states[$line]}"
      case "$_st" in
        OPEN)   pr_ind=$'  \033[30;42m [#'"${_num}"$'] \033[0m' ;;
        MERGED) pr_ind=$'  \033[30;45m [#'"${_num}"$'] \033[0m' ;;
        CLOSED) pr_ind=$'  \033[30;41m [#'"${_num}"$'] \033[0m' ;;
      esac
    fi

    local display=$'\033[34m  '$line$'\033[0m'"$pr_ind"
    local marked_display="$display"
    if _wt_pending_delete_contains "$pending_file" "BR" "$line" ""; then
      marked_display=$'\033[33mDeleting '$line$'...\033[0m'
    fi

    printf "BR\t%s\t\t%s\t%s\n" "$line" "$display" "$marked_display"
  done < <("$_WT_GIT" -C "$repo_root" branch --no-color 2>/dev/null)

  # New worktree entry
  printf "NEW\tnew-worktree\t\t\033[33m+ New worktree\033[0m\t\033[33m+ New worktree\033[0m\n"
}

# ── Interactive UI ───────────────────────────────────────────────────

_wt_interactive() {
  local repo_root
  repo_root="$(_wt_repo_root)" || return 1

  local initial_dir="$PWD"
  local result_action=""
  local delete_runtime_dir
  delete_runtime_dir="$($_WT_MKTEMP -d -t wt-delete-runtime.XXXXXX)" || return 1
  local pending_delete_file="$delete_runtime_dir/pending"
  local status_dir="$delete_runtime_dir/status"
  local worker_count_file="$delete_runtime_dir/workers"
  : > "$pending_delete_file"
  : > "$worker_count_file"
  "$_WT_MKDIR" -p "$status_dir"

  # Preview script (inline for fzf --preview) — uses helper in sourced wt.sh
  local preview_cmd
  preview_cmd='IFS=$'"'"'\t'"'"' read -r type branch item_path display marked_display <<< {}; source '"${(q)_WT_SCRIPT_PATH}"'; _wt_preview_item '"${(q)repo_root}"' '"${(q)pending_delete_file}"' '"${(q)status_dir}"' "$type" "$branch" "$item_path"'

  while true; do
    local list_cmd
    list_cmd="$(_wt_build_list_command "$repo_root" "$pending_delete_file")"

    local start_delete_cmd
    start_delete_cmd=". ${(q)_WT_SCRIPT_PATH}; _wt_start_delete ${(q)repo_root} {1} {2} {3} ${(q)pending_delete_file} ${(q)status_dir} \$FZF_PORT"

    local fzf_output
    fzf_output=$(eval "$list_cmd" | "$_WT_FZF" \
      --listen \
      --ansi \
      --bind="ctrl-d:execute-silent($start_delete_cmd)+reload-sync($list_cmd)+refresh-preview" \
      --expect=ctrl-o \
      --delimiter=$'\t' \
      --with-nth=5 \
      --nth=2 \
      --no-sort \
      --layout=reverse \
      --border=rounded \
      --prompt='worktree> ' \
      --header='enter:select  C-d:delete  C-o:claude  esc:cancel' \
      --header-first \
      --preview="$preview_cmd" \
      --preview-window='right:30%:wrap:border-left' \
      --highlight-line \
      --color='header:italic:dim' \
    )
    local exit_code=$?

    if [[ $exit_code -ne 0 ]]; then
      if [[ ! -d "$initial_dir" ]]; then
        result_action="cd:$repo_root"
      fi
      break
    fi

    local key selection type branch item_path
    local -a lines=("${(@f)fzf_output}")
    key="${lines[1]}"
    selection="${lines[2]}"

    [[ -z "$selection" ]] && continue

    local -a fields=("${(@s/	/)selection}")
    type="${fields[1]}"
    branch="${fields[2]}"
    item_path="${fields[3]}"

    case "$key" in
      ctrl-o)
        # Launch Claude in worktree
        if [[ "$type" == "WT" ]]; then
          result_action="claude:$item_path"
        elif [[ "$type" == "NEW" ]]; then
          local name
          name=$(_wt_input --placeholder "worktree name" --header "New worktree + Claude")
          if [[ -n "$name" ]]; then
            local safe_name="$(_wt_safe_name "$name")"
            local wt_dir="$(_wt_worktree_dir "$repo_root" "$name")"
            "$_WT_MKDIR" -p "$repo_root/.worktrees"
            local git_output
            git_output=$("$_WT_GIT" -C "$repo_root" worktree add "$wt_dir" -b "$safe_name" 2>&1)
            if [[ $? -eq 0 ]]; then
              if [[ -x "$repo_root/.wt/setup" ]]; then
                (cd "$wt_dir" && "$repo_root/.wt/setup") >&2
              fi
              result_action=$(_wt_post_create_action "$repo_root" "$safe_name" "$wt_dir")
            else
              echo "$git_output" >&2
              "$_WT_SLEEP" 1
              continue
            fi
          else
            continue
          fi
        else
          continue
        fi
        break
        ;;
      "")
        # Enter key
        case "$type" in
          WT)
            result_action="cd:$item_path"
            break
            ;;
          BR)
            if [[ "$initial_dir" == */.worktrees/* ]]; then
              result_action="cd-checkout:${repo_root}:${branch}"
            else
              result_action="checkout:$branch"
            fi
            break
            ;;
          NEW)
            local name
            name=$(_wt_input --placeholder "worktree name" --header "New worktree")
            if [[ -n "$name" ]]; then
              local safe_name="$(_wt_safe_name "$name")"
              local wt_dir="$(_wt_worktree_dir "$repo_root" "$name")"
              "$_WT_MKDIR" -p "$repo_root/.worktrees"
              local git_output
              git_output=$("$_WT_GIT" -C "$repo_root" worktree add "$wt_dir" -b "$safe_name" 2>&1)
              local git_rc=$?
              if [[ $git_rc -eq 0 ]]; then
                # Run setup hook from repo root (worktrees don't have untracked files)
                if [[ -x "$repo_root/.wt/setup" ]]; then
                  (cd "$wt_dir" && "$repo_root/.wt/setup") >&2
                fi
                result_action=$(_wt_post_create_action "$repo_root" "$safe_name" "$wt_dir")
                break
              else
                echo "$git_output" >&2
                "$_WT_SLEEP" 1
              fi
            fi
            continue
            ;;
        esac
        ;;
    esac
  done

  _wt_runtime_cleanup_if_idle "$delete_runtime_dir"

  # Write result to fd 3 (set up by the widget caller) to avoid xtrace/stdout pollution
  print -u3 -- "$result_action"
}

# ── CLI Commands ─────────────────────────────────────────────────────

_wt_init() {
  local repo_root
  repo_root="$(_wt_repo_root)" || { echo "Not in a git repo"; return 1; }

  local setup_file="$repo_root/.wt/setup"
  if [[ -f "$setup_file" ]] && [[ "$1" != "--replace" ]]; then
    echo ".wt/setup already exists: $setup_file"
    echo "Run 'wt init --replace' to regenerate."
    return 1
  fi

  "$_WT_MKDIR" -p "$repo_root/.wt"
  cat > "$setup_file" << 'SETUP'
#!/bin/bash
REPO_ROOT="$(git rev-parse --git-common-dir | xargs dirname)"
# Symlink secrets (not in git)
# ln -sf "$REPO_ROOT/.env" .env
# Install dependencies
# npm ci
SETUP
  chmod +x "$setup_file"
  echo "Created $setup_file"
  echo "Edit it to add your project-specific setup steps."
}

_wt_cd() {
  local repo_root
  repo_root="$(_wt_repo_root)" || { echo "Not in a git repo"; return 1; }

  if [[ -z "$1" ]]; then
    cd "$repo_root"
    return
  fi

  local wt_dir
  wt_dir="$(_wt_worktree_dir "$repo_root" "$1")"
  if [[ ! -d "$wt_dir" ]]; then
    echo "Worktree not found: $wt_dir"
    return 1
  fi
  cd "$wt_dir"
}

_wt_rm() {
  local force=false
  local name=""
  for arg in "$@"; do
    case "$arg" in
      -f|--force) force=true ;;
      *) name="$arg" ;;
    esac
  done

  local repo_root
  repo_root="$(_wt_repo_root)" || { echo "Not in a git repo"; return 1; }

  # No args: detect current worktree
  if [[ -z "$name" ]]; then
    name="$(_wt_detect_worktree_branch "$repo_root")"
    if [[ -z "$name" ]]; then
      echo "Usage: wt rm <name> [-f]  (or run from inside a worktree)"
      return 1
    fi
  fi

  local wt_dir
  wt_dir="$(_wt_worktree_dir "$repo_root" "$name")"
  if [[ ! -d "$wt_dir" ]]; then
    echo "Worktree not found: $wt_dir"
    return 1
  fi

  local remove_args=("$wt_dir")
  if $force; then
    remove_args=("--force" "${remove_args[@]}")
  fi

  if "$_WT_GIT" -C "$repo_root" worktree remove "${remove_args[@]}"; then
    "$_WT_GIT" -C "$repo_root" branch -d "$name" 2>/dev/null
    if [[ "$PWD" == "$wt_dir"* ]]; then
      cd "$repo_root"
    fi
    echo "Removed worktree: $name"
  else
    echo "Failed to remove worktree: $name"
    $force || echo "Hint: use 'wt rm -f $name' to force remove"
    return 1
  fi
}

_wt_merge() {
  local branch=""
  local squash=false
  for arg in "$@"; do
    case "$arg" in
      --squash) squash=true ;;
      *) branch="$arg" ;;
    esac
  done

  local repo_root
  repo_root="$(_wt_repo_root)" || { echo "Not in a git repo"; return 1; }

  # No branch arg: detect from current worktree
  if [[ -z "$branch" ]]; then
    branch="$(_wt_detect_worktree_branch "$repo_root")"
    if [[ -z "$branch" ]]; then
      echo "Usage: wt merge <branch> [--squash]"
      echo "  (or run from inside a worktree)"
      return 1
    fi
  fi

  local wt_dir
  wt_dir="$(_wt_worktree_dir "$repo_root" "$branch")"
  if [[ ! -d "$wt_dir" ]]; then
    echo "Worktree not found: $wt_dir"
    return 1
  fi

  # Check for uncommitted changes in the worktree
  if ! "$_WT_GIT" -C "$wt_dir" diff --quiet 2>/dev/null || \
     ! "$_WT_GIT" -C "$wt_dir" diff --cached --quiet 2>/dev/null; then
    echo "Worktree has uncommitted changes: $wt_dir"
    echo "Commit or stash them before merging."
    return 1
  fi

  # Determine target branch in main checkout
  local target_branch
  target_branch="$("$_WT_GIT" -C "$repo_root" rev-parse --abbrev-ref HEAD 2>/dev/null)"
  if [[ -z "$target_branch" ]]; then
    echo "Could not determine branch in main checkout."
    return 1
  fi

  if [[ "$branch" == "$target_branch" ]]; then
    echo "Cannot merge '$branch' into itself."
    return 1
  fi

  cd "$repo_root"
  echo "Merging '$branch' into '$target_branch'..."

  if $squash; then
    "$_WT_GIT" merge --squash "$branch" || return 1
    echo ""
    echo "Squash merge staged. Review and commit:"
    echo "  cd $repo_root && git commit"
  else
    "$_WT_GIT" merge "$branch" || return 1
    echo "Merged '$branch' into '$target_branch'."
  fi
}

wt() {
  local cmd="$1"
  shift 2>/dev/null

  case "$cmd" in
    init)  _wt_init "$@" ;;
    cd)    _wt_cd "$@" ;;
    rm)    _wt_rm "$@" ;;
    merge) _wt_merge "$@" ;;
    ""|--help|-h)
      echo "Usage: wt <init|cd|merge|rm>"
      echo "       Press ctrl+q for interactive mode"
      echo ""
      echo "  init [--replace]        Generate .wt/setup hook template"
      echo "  cd [name]               cd into worktree (no args = repo root)"
      echo "  merge [name] [--squash] Merge worktree branch into main checkout"
      echo "  rm [name] [-f]          Remove worktree + branch"
      return 0
      ;;
    *)
      echo "Unknown command: $cmd"
      echo "Run 'wt --help' for usage."
      return 1
      ;;
  esac
}

# ── ZLE Widget ───────────────────────────────────────────────────────

wt-interactive() {
  # Use fd3 + tmpfile to pass result, avoiding xtrace/stdout pollution
  local _wt_tmpfile="/tmp/.wt-result.$$"
  : > "$_wt_tmpfile"
  ( _wt_interactive ) 3>"$_wt_tmpfile"
  local result="$(<"$_wt_tmpfile")"
  command rm -f "$_wt_tmpfile"

  if [[ -n "$result" ]]; then
    local action="${result%%:*}"
    local target="${result#*:}"
    case "$action" in
      cd)       BUFFER="cd ${target}" ;;
      checkout) BUFFER="git checkout ${target}" ;;
      cd-checkout)
        local _dir="${target%%:*}"
        local _branch="${target#*:}"
        BUFFER="cd ${_dir} && git checkout ${_branch}"
        ;;
      claude)   BUFFER="cd ${target} && claude --dangerously-skip-permissions" ;;
      claude-tpl)
        local wt_name="${target%%:*}"
        local wt_path="${target#*:}"
        local _repo_root
        _repo_root="$("$_WT_REALPATH" "$(dirname "$("$_WT_GIT" -C "$wt_path" rev-parse --git-common-dir 2>/dev/null)")")"
        local tpl_path="$_repo_root/.wt/template"
        local content
        content="$(command sed "s/\$WT_NAME/$wt_name/g; s/\${WT_NAME}/$wt_name/g" "$tpl_path")"
        BUFFER="cd ${wt_path} && echo ${(q)content} | claude --dangerously-skip-permissions"
        ;;
    esac
    zle clear-screen
    zle accept-line
  else
    zle clear-screen
    zle reset-prompt
  fi
}
if [[ -o interactive ]]; then
  zle -N wt-interactive
  bindkey '^q' wt-interactive
fi

# ── Completion ────────────────────────────────────────────────────────

_wt_completion() {
  local -a subcmds=(
    'init:Generate .wt/setup hook template'
    'cd:cd into worktree'
    'merge:Merge worktree branch into main checkout'
    'rm:Remove worktree + branch'
  )

  # Helper: list worktree branch names
  _wt_comp_worktrees() {
    local repo_root
    repo_root="$(_wt_repo_root 2>/dev/null)" || return
    local -a names=()
    local line
    while IFS= read -r line; do
      [[ "$line" == "branch "* ]] || continue
      local b="${line#branch refs/heads/}"
      names+=("$b")
    done < <("$_WT_GIT" -C "$repo_root" worktree list --porcelain 2>/dev/null)
    compadd -a names
  }

  if (( CURRENT == 2 )); then
    _describe 'command' subcmds
  else
    case "${words[2]}" in
      init)
        compadd -- --replace
        ;;
      cd|rm)
        _wt_comp_worktrees
        [[ "${words[2]}" == "rm" ]] && compadd -- --force
        ;;
      merge)
        _wt_comp_worktrees
        compadd -- --squash
        ;;
    esac
  fi
}
compdef _wt_completion wt
