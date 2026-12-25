#!/bin/sh
# Optional commit signing helper: appends "(<computer>, <Agent>)" to git user.name
# ONLY if ../.studio-computer.json or .studio-local.json defines "name".
# Silent no-op when unconfigured.

top=$(git rev-parse --show-toplevel 2>/dev/null) || exit 0

computer=""
if [ -f "$top/.studio-local.json" ]; then
  computer=$(sed -n 's/.*"computer"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$top/.studio-local.json" | head -1)
fi
if [ -z "$computer" ] && [ -f "$top/../.studio-computer.json" ]; then
  computer=$(sed -n 's/.*"name"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$top/../.studio-computer.json" | head -1)
fi
[ -z "$computer" ] && exit 0

base_user=$(git -C "$top" config --global user.name 2>/dev/null || echo "")
[ -z "$base_user" ] && exit 0

agent="Lead"
if command -v node >/dev/null 2>&1 && [ -f "$top/tools/studio-config.cjs" ]; then
  agent=$(node -e '
    const m = require("./tools/studio-config.cjs");
    console.log(m.detectCallerAgent(m.loadConfig(process.cwd()), process.cwd(), process.env).agent);
  ' 2>/dev/null || echo "Lead")
fi

want="$base_user ($computer, $agent)"
now=$(git -C "$top" config --local user.name 2>/dev/null || echo "")
if [ "$now" != "$want" ]; then
  git -C "$top" config --local user.name "$want" 2>/dev/null || true
fi
exit 0
