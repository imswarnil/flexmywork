#!/usr/bin/env bash
# Publish the billing function (services/billing) to its Lambda, flexmywork-billing. Run by a maintainer from their
# own machine, never by the pipeline. The function must exist first: infra/create-billing.sh.
#   scripts/deploy-billing.sh          test, pack, publish
#   scripts/deploy-billing.sh pack     test and pack only, and say the zip's checksum
# To go back: check out the older commit and run it again. The same commit always gives the same zip.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-billing

echo "==> Testing"
(cd "$ROOT/services/billing" && node --test "test/*.test.mjs" >/dev/null) || { echo "tests failed, not deploying" >&2; exit 1; }

echo "==> Packaging"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
bash "$ROOT/services/billing/pack.sh" "$TMP/billing.zip"
[ "${1:-}" = pack ] && exit 0

echo "==> Uploading to $FN"
# only the code: the settings, and the keys among them, are never sent by this script
aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/billing.zip" --architectures arm64 --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"
echo "    settings kept: $(aws lambda get-function-configuration --function-name "$FN" --query 'keys(Environment.Variables)' --output text | tr '\t' ' ')"
echo "==> Done"
