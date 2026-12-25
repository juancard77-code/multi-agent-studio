#!/bin/sh
DIR="$(cd "$(dirname "$0")" && pwd)"
echo "Syncing $DIR ..."
sh "$DIR/tools/session-start.sh" --strict "$DIR"
echo ""
read -r -p "Press Enter to close..." _
