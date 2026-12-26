#!/usr/bin/env bash
# Switches on the chat of the public pages (app.flexmywork.com/p/<handle>): questions answered from what a
# person published, and messages to them. Safe to run again: a step whose result exists is skipped.
#   AWS_PROFILE=<administrator profile> infra/create-sitechat-table.sh          switch on
#   AWS_PROFILE=<administrator profile> infra/create-sitechat-table.sh off      switch off: only the setting goes, the talks stay
#
# Run these two first (it checks, and stops if they have not run):
#   1. infra/create-app-api.sh      writes what the two roles may do with the new table
#   2. scripts/deploy-app-api.sh    the code that knows about it
#
# What it does, in this order:
#   - the table flexmywork-sitechat: paid per request, encrypted with the account's KMS key, deletion
#     protection, rows with `expiresAt` delete themselves (a talk: a year after its last message).
#     NO backups on purpose: a talk somebody removed must not live on in one.
#   - the visitor's address on app.flexmywork.com/api/*: puts the CloudFront function that the main site uses
#     already (infra/create-api-viewer.sh, infra/cf-api-viewer.js) on that path. It writes the address CloudFront
#     itself saw into x-fmw-ip, over whatever a visitor sent. Without it every visitor would count as one.
#   - the setting SITECHAT_KEY on flexmywork-app-api: 32 random bytes made here and shown to nobody. It
#     scrambles addresses and makes the private links. Kept when it is there: a new one would end every
#     link and every block.
# Who may reach the table, and why, is in SECURITY.md ("Talks with a page's visitors").
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
TABLE=flexmywork-sitechat FN=flexmywork-app-api VIEWER=flexmywork-api-viewer
DIST=E2QJTY9IJ5H3JA          # app.flexmywork.com
DO="${1:-on}"
case "$DO" in on|off) ;; *) echo "usage: $0 [on | off]" >&2; exit 2 ;; esac
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
umask 077

# One setting of the function, as a file, so no value is on a command line or on the screen.
setting() {
  aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | DO="$1" python3 -c 'import json, os, secrets, sys
v = json.load(sys.stdin) or {}
had = "SITECHAT_KEY" in v
if os.environ["DO"] == "off": v.pop("SITECHAT_KEY", None)
elif not had: v["SITECHAT_KEY"] = secrets.token_urlsafe(32)
if had == ("SITECHAT_KEY" in v): sys.exit(3)
print(json.dumps({"Variables": v}))' > "$TMP/env.json" && CHANGED=1 || { [ $? = 3 ] && CHANGED=0 || exit 1; }
  if [ "$CHANGED" = 1 ]; then
    aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
    aws lambda wait function-updated --function-name "$FN"
  else echo "already so"; fi
}
if [ "$DO" = off ]; then
  echo "==> Switching the chat off"
  echo "    This forgets the key: links that people hold, and blocks, end with it. To pause without that, a"
  echo "    person can switch the chat off on their own page. Type off to go on:"
  read -r SURE; [ "$SURE" = off ] || { echo "nothing was changed"; exit 1; }
  setting off
  echo "==> Off. The table and what is in it stay. To remove them too: aws dynamodb update-table --table-name $TABLE --no-deletion-protection-enabled, then delete-table."
  exit 0
fi

echo "==> The roles know the table"
aws iam get-role-policy --role-name flexmywork-app-data-role --policy-name app-data --query PolicyDocument --output json | grep -q "table/$TABLE" \
  && aws iam get-role-policy --role-name flexmywork-app-api-role --policy-name app-api --query PolicyDocument --output json | grep -q "table/$TABLE" \
  || { echo "not yet: run infra/create-app-api.sh first. Nothing was changed." >&2; exit 1; }

echo "==> Table"
if ! aws dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  aws dynamodb create-table --table-name "$TABLE" \
    --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS \
    --deletion-protection-enabled --query TableDescription.TableStatus --output text
  aws dynamodb wait table-exists --table-name "$TABLE"
else
  echo "already there"
fi
TTL=$(aws dynamodb describe-time-to-live --table-name "$TABLE" --query TimeToLiveDescription.TimeToLiveStatus --output text)
if [ "$TTL" != ENABLED ] && [ "$TTL" != ENABLING ]; then
  aws dynamodb update-time-to-live --table-name "$TABLE" --time-to-live-specification Enabled=true,AttributeName=expiresAt --query TimeToLiveSpecification.Enabled --output text
fi

echo "==> The visitor's address on /api/*"
VIEWER_ARN=$(aws cloudfront describe-function --name "$VIEWER" --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text) \
  || { echo "the function $VIEWER is not there: run infra/create-api-viewer.sh first" >&2; exit 1; }
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
ARN="$VIEWER_ARN" python3 - "$TMP/dist.json" "$TMP/new.json" <<'PY'
import json, os, sys
c = json.load(open(sys.argv[1]))["DistributionConfig"]
b = [x for x in (c.get("CacheBehaviors") or {}).get("Items") or [] if x["PathPattern"] == "/api/*"]
if len(b) != 1: sys.exit("no /api/* path here: run infra/create-app-api.sh first")
have = (b[0].get("FunctionAssociations") or {}).get("Items") or []
if any(f["FunctionARN"] == os.environ["ARN"] for f in have): word = "0"
elif any(f["EventType"] == "viewer-request" for f in have): sys.exit("another function is on this path already: stopping, one path can hold only one")
else:
    items = have + [{"FunctionARN": os.environ["ARN"], "EventType": "viewer-request"}]
    b[0]["FunctionAssociations"] = {"Quantity": len(items), "Items": items}
    word = "1"
json.dump(c, open(sys.argv[2], "w")); open(sys.argv[2] + ".changed", "w").write(word)
PY
if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
  echo "waiting until every edge has it, so nobody is counted without an address"
  aws cloudfront wait distribution-deployed --id "$DIST"
else
  echo "already there"
fi

echo "==> Switching the chat on (the setting SITECHAT_KEY; every other setting is left as it is)"
setting on
echo "==> Done. Next: scripts/deploy-app.sh publishes the page and the inbox."
echo "    The captcha:  scripts/set-app-key.sh TURNSTILE_SECRET, then TURNSTILE_SITE_KEY (add app.flexmywork.com to the widget's host names first)"
echo "    Emails about an answer:  infra/switch-sitechat-mail.sh on"
