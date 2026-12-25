#!/bin/sh
# Start-up briefing & sync script for Multi-Agent Card Studio.
# Usage: sh tools/session-start.sh [--strict] [folder]
# Always exits 0 unless --strict fails to update the checkout.

main() {
  strict=0
  folder=""
  for arg in "$@"; do
    case "$arg" in
      --strict) strict=1 ;;
      *)        folder="$arg" ;;
    esac
  done

  if [ -n "$folder" ]; then
    cd "$folder" 2>/dev/null || { echo "START-UP: no such folder: $folder"; return $strict; }
  fi

  PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
  export PATH

  if ! git rev-parse --show-toplevel >/dev/null 2>&1; then
    echo "=== START-UP BRIEFING: $(basename "$(pwd)") (not a Git repo yet) ==="
    echo "Tip: run 'git init -b main' so the card studio hooks and sync checks work."
    return 0
  fi

  top=$(git rev-parse --show-toplevel)
  cd "$top" || return 0
  gitdir=$(git rev-parse --git-dir)
  branch=$(git symbolic-ref --quiet --short HEAD 2>/dev/null || echo "detached")

  echo "=== START-UP BRIEFING: $(basename "$top"), on $branch ==="

  # Turn on rule-file lock hook automatically.
  git config core.hooksPath .githooks 2>/dev/null

  # Read studio.json metadata via Node when available.
  init_state="unknown"
  studio_mode="single-folder"
  proj_slug=""
  is_template_origin="0"
  origin_url=$(git config --get remote.origin.url 2>/dev/null || echo "")

  if command -v node >/dev/null 2>&1 && [ -f "$top/tools/studio-config.cjs" ]; then
    info=$(node -e '
      const cfgMod = require("./tools/studio-config.cjs");
      const cfg = cfgMod.loadConfig(process.cwd());
      const url = process.argv[1] || "";
      console.log(cfg.initialized ? "yes" : "no");
      console.log(cfg.workflow.mode || "single-folder");
      console.log(cfg.project.slug || "");
      console.log(cfgMod.isUpstreamTemplateRemote(cfg, url) ? "1" : "0");
    ' "$origin_url" 2>/dev/null)
    if [ -n "$info" ]; then
      init_state=$(printf '%s\n' "$info" | sed -n '1p')
      studio_mode=$(printf '%s\n' "$info" | sed -n '2p')
      proj_slug=$(printf '%s\n' "$info" | sed -n '3p')
      is_template_origin=$(printf '%s\n' "$info" | sed -n '4p')
    fi
  fi

  if [ "$init_state" = "no" ]; then
    echo ">>> STUDIO NOT INITIALIZED YET: Read BOOTSTRAP.md and docs/MODEL-PLAYBOOK.md to set up this project! <<<"
  fi

  # Optional commit-signing helper.
  if [ -f "$top/tools/sign-commits.sh" ]; then
    sh "$top/tools/sign-commits.sh" 2>/dev/null
  fi

  # Check sibling folders for overlapping edits in multi-folder mode.
  if [ "$studio_mode" = "multi-folder" ] && [ -n "$proj_slug" ]; then
    parent=$(dirname "$top")
    overlaps=$(
      unset $(git rev-parse --local-env-vars)
      for dir in "$parent/$proj_slug" "$parent/$proj_slug"-*; do
        [ -e "$dir/.git" ] || continue
        git --no-optional-locks -C "$dir" status --porcelain --untracked-files=no -- . \
          ':(exclude)MAIN-BOARD.md' ':(exclude)BACKLOG.md' ':(exclude)LATER.md' ':(exclude)RECURRING.md' 2>/dev/null |
          while IFS= read -r entry; do
            [ -n "$entry" ] && printf '%s\t%s\n' "${entry#???}" "$(basename "$dir")"
          done
      done | awk -F '\t' '{ f[$1] = ($1 in f) ? f[$1] ", " $2 : $2; c[$1]++ } END { for (k in c) if (c[k] > 1) print "    " k " (" f[k] ")" }' | LC_ALL=C sort
    )
    if [ -n "$overlaps" ]; then
      echo "WARNING: Overlapping unsaved files across sibling folders:"
      printf '%s\n' "$overlaps"
    fi
  fi

  # Sync with origin remote (skipping safely when local-only or pointing to starter template).
  GIT_TERMINAL_PROMPT=0; GIT_ASK_YESNO=false
  export GIT_TERMINAL_PROMPT GIT_ASK_YESNO

  if [ -z "$origin_url" ]; then
    echo "Git remote: local-only mode (no origin set yet)."
  elif [ "$is_template_origin" = "1" ]; then
    echo "Git remote: origin points to starter template (local mode — run 'git remote set-url origin <your-repo-url>' when ready to push your project)."
  else
    online=1
    if [ "$(git rev-parse --is-shallow-repository 2>/dev/null)" = "true" ]; then
      git fetch --prune --unshallow --quiet origin 2>/dev/null ||
        git fetch --prune --quiet origin 2>/dev/null || online=0
    else
      git fetch --prune --quiet origin 2>/dev/null || online=0
    fi

    if [ "$online" = "0" ]; then
      echo "Git remote: COULD NOT BE REACHED — local copy may be behind."
      [ "$strict" = "1" ] && return 1
    elif ! git rev-parse --verify --quiet origin/main >/dev/null 2>&1; then
      echo "Git remote: origin has no main branch yet (push with: git push -u origin main)."
    else
      has_head=1
      git rev-parse --verify --quiet HEAD >/dev/null 2>&1 || has_head=0
      if [ "$has_head" = "1" ]; then
        behind=$(git rev-list --count HEAD..origin/main)
        ahead=$(git rev-list --count origin/main..HEAD)
        dirty=$(git status --porcelain --untracked-files=no -- . ':(exclude)MAIN-BOARD.md' ':(exclude)BACKLOG.md' ':(exclude)LATER.md' ':(exclude)RECURRING.md')
        board_dirty=$(git status --porcelain --untracked-files=no -- MAIN-BOARD.md BACKLOG.md LATER.md RECURRING.md 2>/dev/null)
        busy=""
        [ -f "$gitdir/MERGE_HEAD" ] && busy="a merge"
        { [ -d "$gitdir/rebase-merge" ] || [ -d "$gitdir/rebase-apply" ]; } && busy="a rebase"

        if [ -n "$busy" ]; then
          echo "GitHub: NOT UPDATED — folder is in the middle of $busy."
          [ "$strict" = "1" ] && return 1
        elif [ "$strict" = "1" ] && [ -n "$dirty" ]; then
          echo "GitHub: STOPPED ($behind commit(s) behind) — unsaved edits present:"
          printf '%s\n' "$dirty" | sed 's/^/    /'
          return 1
        elif [ "$behind" = "0" ]; then
          echo "GitHub: up to date ($ahead local commit(s) ahead)."
        elif [ "$ahead" != "0" ]; then
          echo "GitHub: NOT UPDATED — diverged ($ahead ahead, $behind behind). Run 'git pull --rebase' and resolve."
          [ "$strict" = "1" ] && return 1
        elif [ -n "$dirty" ]; then
          echo "GitHub: NOT UPDATED ($behind behind) — unsaved non-board edits would conflict."
          [ "$strict" = "1" ] && return 1
        elif [ -n "$board_dirty" ]; then
          git stash push --quiet -m "session-start-board-edits" -- MAIN-BOARD.md BACKLOG.md LATER.md RECURRING.md 2>/dev/null
          if git merge --ff-only --quiet origin/main 2>/dev/null; then
            git stash pop --quiet 2>/dev/null || echo "Note: board stash kept (check 'git stash list')."
            echo "GitHub: fast-forwarded $behind update(s) (board edits reapplied)."
          else
            git stash pop --quiet 2>/dev/null
            echo "GitHub: NOT UPDATED — fast-forward failed."
            [ "$strict" = "1" ] && return 1
          fi
        else
          if git merge --ff-only --quiet origin/main 2>/dev/null; then
            echo "GitHub: was $behind update(s) behind — now up to date."
          else
            echo "GitHub: NOT UPDATED — fast-forward failed."
            [ "$strict" = "1" ] && return 1
          fi
        fi
      fi
    fi
  fi

  # Latest commit & recent 6h activity
  if git rev-parse --verify --quiet HEAD >/dev/null 2>&1; then
    echo "Latest commit: $(git log -1 --format='%h %s (%cr)')"
    recent=$(git log --since='6 hours ago' --format='    %an: %s (%cr)' -n 6 2>/dev/null)
    if [ -n "$recent" ]; then
      echo "Recent activity (last 6h):"
      printf '%s\n' "$recent"
    fi
  fi

  hooks_path=$(git config --get core.hooksPath 2>/dev/null || echo "")
  if [ "$hooks_path" = ".githooks" ]; then
    echo "Rule-file lock: on (mode: $studio_mode)."
  else
    echo "Rule-file lock: OFF (run 'git config core.hooksPath .githooks')."
  fi

  unsaved=$(git status --porcelain --untracked-files=no 2>/dev/null)
  if [ -z "$unsaved" ]; then
    echo "Unsaved changes: none."
  else
    echo "Unsaved changes:"
    printf '%s\n' "$unsaved" | head -n 10 | sed 's/^/    /'
  fi

  # Claimed cards
  if [ -f "$top/MAIN-BOARD.md" ]; then
    claimed=$(grep -E '^\s*-\s*\[ \].*🔒' "$top/MAIN-BOARD.md" 2>/dev/null || true)
    if [ -n "$claimed" ]; then
      echo "Claimed cards (leave alone unless yours):"
      printf '%s\n' "$claimed" | head -n 8 | sed 's/^/    /'
    fi
  fi

  # Progress map brief, waiting stamps, tidy check
  if command -v node >/dev/null 2>&1; then
    if [ -f "$top/tools/progress-map.cjs" ]; then
      echo "Progress map:"
      node "$top/tools/progress-map.cjs" --brief 2>/dev/null | sed 's/^/    /'
    fi
    if [ -f "$top/tools/stamp-card.cjs" ]; then
      wait_count=$(node "$top/tools/stamp-card.cjs" --list 2>/dev/null | grep -cv '^No open cards' || true)
      if [ "$wait_count" -gt 0 ] 2>/dev/null; then
        echo "Waiting for model stamp: $wait_count card(s) (run 'node tools/stamp-card.cjs --list')."
      fi
    fi
    if [ -f "$top/tools/tidy-check.cjs" ]; then
      tidy_out=$(node "$top/tools/tidy-check.cjs" 2>/dev/null || true)
      if [ -n "$tidy_out" ]; then
        echo "Tidy warnings:"
        printf '%s\n' "$tidy_out"
      fi
    fi
  fi

  echo "=== Ready. If no task was named, ask what the user wants to do (do not pitch cards). ==="
  return 0
}

main "$@"
