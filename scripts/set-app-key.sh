#!/usr/bin/env bash
# Gives the app API one setting, kept only in the function's settings, never in this repository. Run it
# yourself: it asks for the value without showing it, and leaves every other setting as it is.
#   scripts/set-app-key.sh GIPHY_KEY          GIF search for log entries (a GIPHY API key)
#   scripts/set-app-key.sh CONNECTOR_CLIENT   the client id Claude had before December 2026, kept as another name for it
#   scripts/set-app-key.sh EMBED_REGION       or EMBED_MODEL: where and with what embeddings are made
#   scripts/set-app-key.sh TURNSTILE_SECRET   the captcha on messages from public pages: this one, and
#   scripts/set-app-key.sh TURNSTILE_SITE_KEY   the public half. It works only when both are set, and needs
#                                             app.flexmywork.com among the widget's host names at Cloudflare
#   scripts/set-app-key.sh PLAN_LIMITS        on: the limits of the three plans count. Leave it off until Plus and Pro can be bought
#   scripts/set-app-key.sh BILLING_ENVIRONMENT   live_mode once payments are live: a plan paid with a test card then never counts
#   scripts/set-app-key.sh WRITER              on: help with writing, which costs money for each use (docs/writing.md)
#   scripts/set-app-key.sh WRITER_DAY          the most credits a day for everybody together (3000 when it is not set)
# An empty value takes the setting off. No deploy is needed after: the function picks it up within a minute.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
NAME="${1:-}"
case "$NAME" in GIPHY_KEY|CONNECTOR_CLIENT|EMBED_MODEL|EMBED_REGION|TURNSTILE_SECRET|TURNSTILE_SITE_KEY|PLAN_LIMITS|BILLING_ENVIRONMENT|WRITER|WRITER_DAY) ;; *) echo "Usage: scripts/set-app-key.sh GIPHY_KEY | CONNECTOR_CLIENT | EMBED_MODEL | EMBED_REGION | TURNSTILE_SECRET | TURNSTILE_SITE_KEY | PLAN_LIMITS | BILLING_ENVIRONMENT | WRITER | WRITER_DAY" >&2; exit 1 ;; esac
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
# a heavy job of the help with writing may take 23 seconds; CloudFront waits for 30
if [ "$NAME" = WRITER ] && [ -n "$VALUE" ]; then aws lambda update-function-configuration --function-name flexmywork-app-api --timeout 29 --query Timeout --output text; fi
echo "Saved."
