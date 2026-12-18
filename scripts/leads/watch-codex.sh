#!/bin/bash
# Waits in silence until the lead finder (Codex) saves a new file of LinkedIn job links, then prints the new files and ends.
# The folder is profile.folders.linkedinLinks (default: data/LinkedIn links); set LINKS_DIR to override.
# Run it in the background from Claude Code; start it again after reading the files.
# (Not the inbox: Codex writes lead files there and the app reads them by itself.)
cd "$(dirname "$0")/../.." || exit 1
dir="${LINKS_DIR:-$(node -e "import('./scripts/profile.mjs').then(p=>console.log(p.LINKS_DIR))")}"
mkdir -p "$dir"
snap() { find "$dir" -type f -not -name ".DS_Store" 2>/dev/null | sort; }
first=$(snap)
while sleep 15; do
  now=$(snap); [ "$now" = "$first" ] && continue
  while :; do sleep 60; again=$(snap); [ "$again" = "$now" ] && break; now=$again; done # wait until Codex has finished writing
  echo "CODEX_FILES:"; diff <(echo "$first") <(echo "$now") | grep "^[<>]" | head -60; exit 0
done
