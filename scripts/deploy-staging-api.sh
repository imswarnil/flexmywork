#!/usr/bin/env bash
# Publishes the code of the app API and the public API to staging's own functions (infra/create-staging-api.sh makes them).
# By hand, from your own machine, before the same change goes live. The settings of the functions are not touched.
#   scripts/deploy-staging-api.sh
#   scripts/deploy-staging-api.sh pack <folder>     only makes the two zip files there
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
pack() {
  (cd "$ROOT/services" && zip -q "$1/app.zip" app/index.mjs app/src/*.mjs app/src/mcp/*.mjs api/src/token.mjs api/src/gif.mjs api/src/giphy.mjs api/src/signals.mjs api/src/captcha.mjs)
  (cd "$ROOT/services/api" && zip -qr "$1/subscribe.zip" index.mjs src package.json)
}
if [ "${1:-}" = pack ]; then pack "${2:?say the folder}"; exit 0; fi
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
echo "==> Testing"
(cd "$ROOT/services/app" && node --test "test/*.test.mjs" >/dev/null) & A=$!
(cd "$ROOT/services/api" && node --test "test/*.test.mjs" >/dev/null) & B=$!
wait $A && wait $B || { echo "tests failed, not deploying" >&2; exit 1; }
pack "$TMP"
for ONE in app-api:app subscribe:subscribe; do
  FN="flexmywork-staging-${ONE%%:*}"
  aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/${ONE#*:}.zip" --architectures arm64 --query "[FunctionName,LastModified]" --output text
done
