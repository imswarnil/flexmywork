#!/usr/bin/env bash
# Gives the app API one setting, kept only in the function's settings, never in this repository. Run it
# yourself: it asks for the value without showing it, and leaves every other setting as it is.
#   scripts/set-app-key.sh GIPHY_KEY          GIF search for log entries (a GIPHY API key)
#   scripts/set-app-key.sh CONNECTOR_CLIENT   the Claude connector's client id (infra/create-connector.sh sets this itself)
#   scripts/set-app-key.sh EMBED_REGION       or EMBED_MODEL: where and with what embeddings are made
#   scripts/set-app-key.sh TURNSTILE_SECRET   the captcha on messages from public pages: this one, and
#   scripts/set-app-key.sh TURNSTILE_SITE_KEY   the public half. It works only when both are set, and needs
#                                             app.flexmywork.com among the widget's host names at Cloudflare
#   scripts/set-app-key.sh PLAN_LIMITS        on: the limits of the free plan and of Pro count. Leave it off until Pro can be bought
#   scripts/set-app-key.sh BILLING_ENVIRONMENT   live_mode once payments are live: a plan paid with a test card then never counts
# An empty value takes the setting off. No deploy is needed after: the function picks it up within a minute.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
NAME="${1:-}"
case "$NAME" in GIPHY_KEY|CONNECTOR_CLIENT|EMBED_MODEL|EMBED_REGION|TURNSTILE_SECRET|TURNSTILE_SITE_KEY|PLAN_LIMITS|BILLING_ENVIRONMENT) ;; *) echo "Usage: scripts/set-app-key.sh GIPHY_KEY | CONNECTOR_CLIENT | EMBED_MODEL | EMBED_REGION | TURNSTILE_SECRET | TURNSTILE_SITE_KEY | PLAN_LIMITS | BILLING_ENVIRONMENT" >&2; exit 1 ;; esac
read -r -s -p "$NAME (empty to remove): " VALUE; echo
TMP="$(mktemp)"; trap 'rm -f "$TMP"' EXIT
# the connector's function runs the same code, so it gets the same setting when it exists
for FN in flexmywork-app-api flexmywork-app-connector; do
  aws lambda get-function --function-name "$FN" >/dev/null 2>&1 || continue
  VARS=$(aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json \
    | NAME="$NAME" VALUE="$VALUE" python3 -c 'import json,os,sys
v = json.load(sys.stdin) or {}
if os.environ["VALUE"]: v[os.environ["NAME"]] = os.environ["VALUE"]
else: v.pop(os.environ["NAME"], None)
print(json.dumps({"Variables": v}))')
  # passed as a file, so the value is never on a command line where other programs could see it
  printf '%s' "$VARS" > "$TMP"
  aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP" --query LastModified --output text
  aws lambda wait function-updated --function-name "$FN"
done
echo "Saved."
