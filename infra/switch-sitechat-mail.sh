#!/usr/bin/env bash
# Lets the app API send ONE kind of email: "<name> answered you", to a person who wrote on a public page, and
# only when that name's person has just answered them (services/app/src/{sitechat,siteletter}.mjs).
#   AWS_PROFILE=<administrator profile> infra/switch-sitechat-mail.sh on
#   AWS_PROFILE=<administrator profile> infra/switch-sitechat-mail.sh off    takes the setting and the right away again
#
# The right is a policy of its own on flexmywork-app-api-role, so it can be taken off without touching the
# rest: ses:SendEmail, from admin@flexmywork.com only, and nothing else of SES (no templates, no lists, no raw mail).
# Run infra/create-sitechat-table.sh first. Until this has run, answers still arrive: the writer sees them
# when they open their private link.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-app-api ROLE=flexmywork-app-api-role POLICY=sitechat-mail
DO="${1:-}"
case "$DO" in on|off) ;; *) echo "usage: $0 on | off" >&2; exit 2 ;; esac
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
umask 077
setting() {
  aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | DO="$DO" python3 -c 'import json, os, sys
v = json.load(sys.stdin) or {}
if os.environ["DO"] == "on" and "SITECHAT_KEY" not in v: sys.exit("the chat is not switched on: run infra/create-sitechat-table.sh first")
if os.environ["DO"] == "on": v["SITECHAT_MAIL"] = "on"
else: v.pop("SITECHAT_MAIL", None)
print(json.dumps({"Variables": v}))' > "$TMP/env.json"
}
save() { aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text; aws lambda wait function-updated --function-name "$FN"; }

setting   # reads and checks before anything is changed
if [ "$DO" = off ]; then
  save
  aws iam delete-role-policy --role-name "$ROLE" --policy-name "$POLICY" 2>/dev/null || true
  echo "==> Off. No email is sent, and the function can no longer send one."; exit 0
fi
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
# Sending names the identity it sends from. While the SES account is in its sandbox the receiver's identity is
# checked too; that is not given here, so in the sandbox these emails fail (and the answer is still saved).
cat > "$TMP/policy.json" <<JSON
{ "Version": "2012-10-17", "Statement": [ { "Sid": "OneSenderOnly", "Effect": "Allow", "Action": "ses:SendEmail",
  "Resource": [ "arn:aws:ses:$AWS_REGION:$ACCOUNT:identity/flexmywork.com", "arn:aws:ses:$AWS_REGION:$ACCOUNT:identity/admin@flexmywork.com" ],
  "Condition": { "StringEquals": { "ses:FromAddress": "admin@flexmywork.com" } } } ] }
JSON
aws iam put-role-policy --role-name "$ROLE" --policy-name "$POLICY" --policy-document "file://$TMP/policy.json"
save
echo "==> On. If no email arrives, look for \"site mail error\" in the function's log: AccessDenied may mean a configuration set is the domain's default and needs naming in the policy."
