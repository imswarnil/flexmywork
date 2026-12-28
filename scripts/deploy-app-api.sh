#!/usr/bin/env bash
# Publish the app API (services/app) to its Lambda function, flexmywork-app-api, and to the Claude
# connector's function (flexmywork-app-connector, the same code) when that one exists.
# Run by a maintainer from their own machine with the `flexmywork` AWS profile, never by the pipeline.
# The function must exist first: infra/create-app-api.sh.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-app-api CONNECTOR=flexmywork-app-connector

echo "==> Testing"
(cd "$ROOT/services/app" && node --test "test/*.test.mjs" >/dev/null) || { echo "tests failed, not deploying" >&2; exit 1; }

echo "==> Packaging"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# the app API's code, plus what it shares with the public API: the token check, the GIF search, the signals and the captcha check
(cd "$ROOT/services" && zip -q "$TMP/app.zip" app/index.mjs app/src/*.mjs app/src/mcp/*.mjs api/src/token.mjs api/src/gif.mjs api/src/giphy.mjs api/src/signals.mjs api/src/captcha.mjs)

# Only the code is replaced. The function's settings (its environment: the table, the data role, the
# GIPHY key, the connector's client) are never sent by this script, so they stay as they are.
for NAME in "$FN" "$CONNECTOR"; do
  if [ "$NAME" = "$CONNECTOR" ] && ! aws lambda get-function --function-name "$NAME" >/dev/null 2>&1; then continue; fi
  echo "==> Uploading to $NAME"
  aws lambda update-function-code --function-name "$NAME" --zip-file "fileb://$TMP/app.zip" --architectures arm64 --query LastModified --output text
  aws lambda wait function-updated --function-name "$NAME"
  # names only, never values: a quick look at what is switched on
  echo "    settings kept: $(aws lambda get-function-configuration --function-name "$NAME" --query 'keys(Environment.Variables)' --output text | tr '\t' ' ')"
done
# What the two roles may do is written only by infra/create-app-api.sh (an administrator runs it).
# After changing a policy file in infra/, run that script again; this one publishes code only.
# The support chat needs its table first (infra/create-support-table.sh); until then `support` answers
# "That did not work" and everything else works.
# Files are off until infra/create-app-files.sh has made the bucket and set FILES_BUCKET (run it after
# infra/create-app-api.sh and this script); until then the file routes answer "not switched on".
# The model the code asks for must be one the function's role may use, or every suggestion fails with "no answer".
ALLOWED=$(aws iam get-role-policy --role-name flexmywork-app-api-role --policy-name app-api --query PolicyDocument --output json 2>/dev/null || true)
for ID in $(cd "$ROOT/services/app" && node -e 'import("./src/model.mjs").then((m) => console.log([...new Set(Object.values(m.MODELS).map((x) => x.id))].join("\n")))'); do
  if [ -z "$ALLOWED" ]; then echo "    could not read what the role may use, so $ID is not checked"
  elif [[ "$ALLOWED" == *"inference-profile/$ID\""* ]]; then echo "    model allowed: $ID"
  else echo "!!  AWS does not let the function use $ID yet. An administrator runs infra/create-app-api.sh" >&2; fi
done
echo "==> Done"
