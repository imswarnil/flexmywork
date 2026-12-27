#!/usr/bin/env bash
# Sets up Dodo Payments in TEST MODE from one key. It finds or makes our five products and our webhook, and saves what the
# billing function needs. Run it again after a price in packages/shared/pricing.json changed: it corrects, and never makes twice.
#   scripts/setup-dodo.sh          asks for the test key (it is not shown)
#   scripts/setup-dodo.sh paste    takes the key from the clipboard (Mac), then empties the clipboard
# The key: Dodo dashboard, Test Mode on, Developer, API Keys, with write access. It goes to Dodo and into the function's settings,
# and is never shown or written into this repository. Products and webhooks that are not ours are never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  paste) KEY="$(pbpaste | tr -d '[:space:]')" ;;
  "") read -r -s -p "Test API key: " KEY; echo ;;
  *) echo "usage: scripts/setup-dodo.sh [paste]" >&2; exit 2 ;;
esac
[ -n "$KEY" ] || { echo "No key was given. Nothing was changed." >&2; exit 1; }
[[ "$KEY" != dodo_live_* ]] || { echo "That is a live key. This is test mode only. Nothing was changed." >&2; exit 1; }
[[ "$KEY" =~ ^[A-Za-z0-9._-]{16,300}$ ]] || { echo "That does not look like an API key. Nothing was changed." >&2; exit 1; }
# printf is built into the shell, so the key is never on a command line
printf '%s' "$KEY" | node scripts/setup-dodo.mjs
[ "${1:-}" != paste ] || printf '' | pbcopy
