#!/usr/bin/env bash
# Publish the admin API (services/admin) to its Lambda function, flexmywork-admin-api.
# Run by a maintainer from their own machine with the `flexmywork` AWS profile, never by the pipeline.
# The function must exist first: infra/create-admin-api.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-admin-api

echo "==> Testing"
(cd "$ROOT/services/admin" && node --test "test/*.test.mjs" >/dev/null) || { echo "tests failed, not deploying" >&2; exit 1; }

echo "==> Packaging"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# the admin code, plus the small files it shares with the public API (token check, topics, vote cards, email layout) and the rules of the project board
(cd "$ROOT/services" && zip -q "$TMP/admin.zip" admin/index.mjs admin/src/*.mjs app/src/boost-rules.mjs api/src/token.mjs api/src/topics.mjs api/src/board.mjs api/src/emails/layout.mjs api/src/emails/md.mjs api/src/emails/welcome.mjs api/src/emails/update.mjs)

echo "==> Uploading"
aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/admin.zip" --architectures arm64 --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"
# what the function may do is kept in step with the file in this repository
aws iam put-role-policy --role-name flexmywork-admin-api-role --policy-name admin-api --policy-document "file://$ROOT/infra/admin-api-role-policy.json"
aws lambda update-function-configuration --function-name "$FN" --timeout 30 --memory-size 512 --query "[Timeout,MemorySize]" --output text
aws lambda wait function-updated --function-name "$FN"
echo "==> Done"
