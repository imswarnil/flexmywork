#!/usr/bin/env bash
# Publish the app API (services/app) to its Lambda function, flexmywork-app-api.
# Run by a maintainer from their own machine with the `flexmywork` AWS profile, never by the pipeline.
# The function must exist first: infra/create-app-api.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-app-api

echo "==> Testing"
(cd "$ROOT/services/app" && node --test "test/*.test.mjs" >/dev/null) || { echo "tests failed, not deploying" >&2; exit 1; }

echo "==> Packaging"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# the app API's code, plus the token check it shares with the public API
(cd "$ROOT/services" && zip -q "$TMP/app.zip" app/index.mjs app/src/*.mjs api/src/token.mjs)

echo "==> Uploading"
aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/app.zip" --architectures arm64 --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"
# What the two roles may do is written only by infra/create-app-api.sh (an administrator runs it).
# After changing a policy file in infra/, run that script again; this one publishes code only.
echo "==> Done"
