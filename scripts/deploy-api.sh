#!/usr/bin/env bash
# Publish the newsletter API (services/api) to its Lambda function.
# Run by a maintainer from their own machine with the `flexmywork` AWS profile.
# It is deliberately NOT in GitHub Actions: the pipeline's role can only publish static files,
# so nothing merged into this public repository can change code that touches email addresses.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1
FN=flexmywork-subscribe

echo "==> Testing"
(cd "$ROOT/services/api" && node --test "test/*.test.mjs" >/dev/null) || { echo "tests failed, not deploying" >&2; exit 1; }

echo "==> Packaging"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
(cd "$ROOT/services/api" && zip -qr "$TMP/api.zip" index.mjs src package.json)   # the AWS SDK is part of the Lambda runtime

echo "==> Uploading"
aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/api.zip" --architectures arm64 --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"
# The secret that scrambles a voter's network address. Made once, kept in the function's settings, never printed.
SALT=$(aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables.VOTE_SALT" --output text)
if [ -z "$SALT" ] || [ "$SALT" = "None" ]; then SALT=$(openssl rand -hex 24); fi
# The GIPHY key, if one was set with scripts/set-giphy-key.sh, is carried over.
GIPHY=$(aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables.GIPHY_KEY" --output text); [ "$GIPHY" = "None" ] && GIPHY=""
# The Turnstile secret, if one was set with scripts/set-turnstile-keys.sh, is carried over the same way.
TURNSTILE=$(aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables.TURNSTILE_SECRET" --output text); [ "$TURNSTILE" = "None" ] && TURNSTILE=""
# The settings go in as a file, so an empty value is fine and no secret is echoed if the call fails.
SALT="$SALT" GIPHY="$GIPHY" TURNSTILE="$TURNSTILE" python3 -c 'import json,os; v={"TABLE_NAME":"flexmywork-newsletter","CONTACT_TABLE":"flexmywork-contact","SITE_URL":"https://flexmywork.com","FROM_EMAIL":"Flexmywork <admin@flexmywork.com>","VOTE_SALT":os.environ["SALT"]}; g=os.environ["GIPHY"]; v.update({"GIPHY_KEY":g} if g else {}); t=os.environ["TURNSTILE"]; v.update({"TURNSTILE_SECRET":t} if t else {}); print(json.dumps({"Variables":v}))' > "$TMP/env.json"
chmod 600 "$TMP/env.json"
aws lambda update-function-configuration --function-name "$FN" --runtime nodejs24.x --handler index.handler --timeout 10 --memory-size 256 \
  --environment "file://$TMP/env.json" \
  --query "[Runtime,Handler]" --output text
aws lambda wait function-updated --function-name "$FN"
# logs are for debugging, not for keeping: a month is enough
aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 30
echo "==> Done"
