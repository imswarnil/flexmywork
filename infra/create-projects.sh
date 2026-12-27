#!/usr/bin/env bash
# Switches on the project board: flexmywork.com/projects and the one promoted project in the app
# (docs/payments.md, "Boosts"). Safe to run again: a step whose result exists is skipped.
#   AWS_PROFILE=<administrator profile> infra/create-projects.sh          switch on
#   AWS_PROFILE=<administrator profile> infra/create-projects.sh off      switch off: only the setting goes, the cards stay
#
# Run these first (it checks the rights, and stops if they are not there):
#   1. infra/create-app-api.sh, infra/create-billing.sh    write what the app's and the billing role may do with the table
#   2. scripts/deploy-admin-api.sh                          the same for the console, and its code
#   3. scripts/deploy-app-api.sh, scripts/deploy-billing.sh the code that knows about it
#
# What it does, in this order:
#   - the table flexmywork-projects: paid per request, encrypted with the account's KMS key, deletion protection,
#     backups for 35 days (point-in-time recovery), and rows with `expiresAt` delete themselves (counts after 396
#     days, what a visitor was counted for after two).
#   - the setting PROJECTS_KEY on flexmywork-app-api: 32 random bytes made here and shown to nobody. It scrambles
#     visitors' addresses for counting, and is the switch of the board. Kept when it is there.
# No path is made: flexmywork.com/api/public* and app.flexmywork.com/api/* go to the app API already
# (infra/create-public-pages.sh, infra/create-app-api.sh), with the visitor's address (infra/create-sitechat-table.sh).
# Boosting itself stays closed until the billing function has its product: scripts/set-dodo-keys.sh.
# Who may reach the table, and why, is in SECURITY.md ("The project board").
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
TABLE=flexmywork-projects FN=flexmywork-app-api
DO="${1:-on}"
case "$DO" in on|off) ;; *) echo "usage: $0 [on | off]" >&2; exit 2 ;; esac
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
umask 077

# One setting of the function, as a file, so no value is on a command line or on the screen.
setting() {
  aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | DO="$1" python3 -c 'import json, os, secrets, sys
v = json.load(sys.stdin) or {}
had = "PROJECTS_KEY" in v
if os.environ["DO"] == "off": v.pop("PROJECTS_KEY", None)
elif not had: v["PROJECTS_KEY"] = secrets.token_urlsafe(32)
if had == ("PROJECTS_KEY" in v): sys.exit(3)
print(json.dumps({"Variables": v}))' > "$TMP/env.json" && CHANGED=1 || { [ $? = 3 ] && CHANGED=0 || exit 1; }
  if [ "$CHANGED" = 1 ]; then
    aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
    aws lambda wait function-updated --function-name "$FN"
  else echo "already so"; fi
}
if [ "$DO" = off ]; then
  echo "==> Switching the board off (take the boost product off too: scripts/set-dodo-keys.sh, with a - as the answer)"
  setting off
  echo "==> Off. The table and what is in it stay."
  exit 0
fi

echo "==> The roles know the table"
for ONE in flexmywork-app-api-role:app-api flexmywork-billing-role:billing flexmywork-admin-api-role:admin-api; do
  aws iam get-role-policy --role-name "${ONE%%:*}" --policy-name "${ONE#*:}" --query PolicyDocument --output json 2>/dev/null | grep -q "table/$TABLE" \
    || { echo "${ONE%%:*} does not yet: run the scripts named at the top of this file first. Nothing was changed." >&2; exit 1; }
done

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
PITR=$(aws dynamodb describe-continuous-backups --table-name "$TABLE" --query ContinuousBackupsDescription.PointInTimeRecoveryDescription.PointInTimeRecoveryStatus --output text)
if [ "$PITR" != ENABLED ]; then
  aws dynamodb update-continuous-backups --table-name "$TABLE" --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true --query ContinuousBackupsDescription.PointInTimeRecoveryDescription.PointInTimeRecoveryStatus --output text
fi

echo "==> Switching the board on (the setting PROJECTS_KEY; every other setting is left as it is)"
setting on
echo "==> Done. Next: scripts/deploy-app.sh for the app, and the site from its branch. Boosting: scripts/set-dodo-keys.sh."
