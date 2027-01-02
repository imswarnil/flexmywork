#!/usr/bin/env bash
# The check the user pool asks before it makes an account (services/signin): who may join, and one person, one account.
# Run it before infra/add-google-signin.sh. Safe to run again: it publishes the code and puts right what differs.
#   AWS_PROFILE=<administrator profile> infra/create-signin-check.sh           set up, or publish a change. Accounts stay as they were: closed at first
#   AWS_PROFILE=<administrator profile> infra/create-signin-check.sh open      anybody with a Google account may join
#   AWS_PROFILE=<administrator profile> infra/create-signin-check.sh closed    only people invited from the console
#
# It also gives a person ten minutes for the emailed code instead of three.
# Changing a pool or a client replaces all of its settings, so each is read whole, changed in one place and written back. The pool's
# second step (the emailed code) is read before and after: if it is not the same, it is put back and the script says so.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-signin-check ROLE=flexmywork-signin-check-role APP_CLIENT=7anptoo7senphlgv70ihs3a2a8
JOIN="${1:-}"
case "$JOIN" in ""|open|closed) ;; *) echo "usage: $0 [open | closed]" >&2; exit 2 ;; esac
POOL=$(sed -n 's/.*POOL_ID || "\([^"]*\)".*/\1/p' "$ROOT/services/api/src/token.mjs")
[ -n "$POOL" ] || { echo "could not read the user pool id" >&2; exit 1; }
umask 077
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)

echo "==> Role"
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --description "What the sign-in check runs as: find an account by its address, and join Google to it" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  sleep 10   # a new role takes a moment before Lambda can use it
fi
sed -e "s/ACCOUNT_ID/$ACCOUNT/g" -e "s/POOL_ID/$POOL/g" "$ROOT/infra/signin-check-role-policy.json" > "$TMP/policy.json"
aws iam put-role-policy --role-name "$ROLE" --policy-name signin-check --policy-document "file://$TMP/policy.json"

echo "==> Function"
(cd "$ROOT/services/signin" && zip -q "$TMP/check.zip" index.mjs)
if ! aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then
  aws logs create-log-group --log-group-name "/aws/lambda/$FN" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 30
  # the pool waits five seconds at most
  aws lambda create-function --function-name "$FN" --runtime nodejs24.x --architectures arm64 --handler index.handler --environment "Variables={JOIN=${JOIN:-closed}}" \
    --role "arn:aws:iam::$ACCOUNT:role/$ROLE" --timeout 5 --memory-size 512 --zip-file "fileb://$TMP/check.zip" --query FunctionArn --output text
  aws lambda wait function-active --function-name "$FN"
else
  aws lambda update-function-code --function-name "$FN" --zip-file "fileb://$TMP/check.zip" --query LastModified --output text
  aws lambda wait function-updated --function-name "$FN"
  if [ -n "$JOIN" ]; then aws lambda update-function-configuration --function-name "$FN" --environment "Variables={JOIN=$JOIN}" --query LastModified --output text; aws lambda wait function-updated --function-name "$FN"; fi
fi
# a second run finds this there and carries on
aws lambda add-permission --function-name "$FN" --statement-id AllowUserPool --action lambda:InvokeFunction --principal cognito-idp.amazonaws.com \
  --source-arn "arn:aws:cognito-idp:ap-south-1:$ACCOUNT:userpool/$POOL" --source-account "$ACCOUNT" >/dev/null 2>&1 || true

echo "==> The pool asks it"
ARN="arn:aws:lambda:ap-south-1:$ACCOUNT:function:$FN"
aws cognito-idp describe-user-pool --user-pool-id "$POOL" --query UserPool --output json > "$TMP/pool.json"
aws cognito-idp get-user-pool-mfa-config --user-pool-id "$POOL" --output json > "$TMP/mfa-before.json"
ARN="$ARN" POOL="$POOL" python3 - "$TMP/pool.json" "$TMP/new-pool.json" <<'PY'
import json, os, sys
p = json.load(open(sys.argv[1]))
takes = ("Policies", "DeletionProtection", "LambdaConfig", "AutoVerifiedAttributes", "SmsVerificationMessage", "EmailVerificationMessage", "EmailVerificationSubject", "VerificationMessageTemplate",
  "SmsAuthenticationMessage", "UserAttributeUpdateSettings", "MfaConfiguration", "DeviceConfiguration", "EmailConfiguration", "SmsConfiguration", "UserPoolTags", "AdminCreateUserConfig", "UserPoolAddOns", "AccountRecoverySetting", "UserPoolTier")
new = {k: p[k] for k in takes if p.get(k) not in (None, "", {})}
new.get("AdminCreateUserConfig", {}).pop("UnusedAccountValidityDays", None)   # the old name of a setting that is in Policies now; both at once are refused
lam = dict(p.get("LambdaConfig") or {}); same = lam.get("PreSignUp") == os.environ["ARN"]
new["LambdaConfig"] = {**lam, "PreSignUp": os.environ["ARN"]}; new["UserPoolId"] = os.environ["POOL"]
json.dump(new, open(sys.argv[2], "w")); open(sys.argv[2] + ".same", "w").write("1" if same else "0")
PY
if [ "$(cat "$TMP/new-pool.json.same")" = 1 ]; then echo "already so"
else
  aws cognito-idp update-user-pool --cli-input-json "file://$TMP/new-pool.json"
  aws cognito-idp get-user-pool-mfa-config --user-pool-id "$POOL" --output json > "$TMP/mfa-after.json"
  if ! python3 -c 'import json,sys; sys.exit(json.load(open(sys.argv[1])) != json.load(open(sys.argv[2])))' "$TMP/mfa-before.json" "$TMP/mfa-after.json"; then
    echo "    the emailed code's settings changed on the way: putting them back"
    POOL="$POOL" python3 -c 'import json,os,sys; print(json.dumps({**json.load(open(sys.argv[1])), "UserPoolId": os.environ["POOL"]}))' "$TMP/mfa-before.json" > "$TMP/mfa.json"
    aws cognito-idp set-user-pool-mfa-config --cli-input-json "file://$TMP/mfa.json" >/dev/null
  fi
fi
[ "$(aws cognito-idp get-user-pool-mfa-config --user-pool-id "$POOL" --query MfaConfiguration --output text)" = ON ] || { echo "!! The emailed code is NOT required right now. Run infra/create-signin.sh's set-user-pool-mfa-config line at once." >&2; exit 1; }

echo "==> Ten minutes for the code"
aws cognito-idp describe-user-pool-client --user-pool-id "$POOL" --client-id "$APP_CLIENT" --query UserPoolClient --output json > "$TMP/client.json"
python3 - "$TMP/client.json" "$TMP/new.json" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
for k in ("ClientSecret", "LastModifiedDate", "CreationDate"): c.pop(k, None)
c["AuthSessionValidity"] = 10
json.dump(c, open(sys.argv[2], "w"))
PY
aws cognito-idp update-user-pool-client --cli-input-json "file://$TMP/new.json" --query UserPoolClient.AuthSessionValidity --output text
echo "==> Done. Joining is $(aws lambda get-function-configuration --function-name "$FN" --query Environment.Variables.JOIN --output text). Next, if Google is wanted: infra/add-google-signin.sh <google client id>"
