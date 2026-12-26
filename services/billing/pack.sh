#!/usr/bin/env bash
# Makes the function's zip: services/billing/pack.sh <file.zip>. The same commit gives the same zip: the packages
# are the ones the lockfile pins, the order, times and modes are fixed, and nothing in them is run.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$1"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac
(cd "$HERE/../.." && pnpm install --frozen-lockfile --ignore-scripts --filter @flexmywork/billing-api >/dev/null)
DIR="$(mktemp -d)"; trap 'rm -rf "$DIR"' EXIT
node "$HERE/pack.mjs" "$DIR"
cd "$DIR"
find . -type d -exec chmod 755 {} +; find . -type f -exec chmod 644 {} +
export TZ=UTC
find . -type f -exec touch -t 202601010000 {} +
rm -f "$OUT"
find . -type f | LC_ALL=C sort | zip -X -q "$OUT" -@
echo "    sha256 $(shasum -a 256 "$OUT" | cut -d' ' -f1)"
