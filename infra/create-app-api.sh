#!/usr/bin/env bash
# Creates the app API once: the table flexmywork-app, two roles, the function flexmywork-app-api, a
# function URL that only CloudFront may call, and the /api/* path on app.flexmywork.com. Safe to run
# again: each step is skipped when its result exists. Creating roles needs IAM rights (an administrator
# sign-in); the everyday deploy user does not have them, on purpose.
#   AWS_PROFILE=<administrator profile> infra/create-app-api.sh
#
# Two roles, on purpose (docs/architecture.md, "One private space per person"):
#   flexmywork-app-api-role    what the function runs as. It cannot touch any person's rows. It can take on
#                              the second role, and read one published page by its exact handle (GetItem
#                              on rows whose key starts with HANDLE#), which is what a stranger may see.
#   flexmywork-app-data-role   can read and write rows of the table, and of the support chat's table
#                              (flexmywork-support, infra/create-support-table.sh). The function takes it
#                              on for one person at a time, narrowed to that person's rows in both
#                              (services/app/src/scope.mjs). It may also put and delete, never read, the
#                              row that holds a handle (services/app/src/site.mjs says why that is safe).
#                              And it may put, get and delete (never list) objects under users/ in the
#                              files bucket, flexmywork-app-files-<account> (infra/create-app-files.sh);
#                              the narrowed sign-in reaches only users/<that person's id>/.
#                              The talks of public pages (flexmywork-sitechat) are narrowed the same way.
# Run this script again after changing either policy file in infra/: the "Roles" step writes them afresh.
# The function's own role may also call one Bedrock model, to make an embedding of an entry (the log as
# memory). That model must be switched on for the account in the Bedrock console (Model access), which
# only the owner can do; until then entries are saved without one and search goes by words.
#
# Settings the function reads (none is needed for it to start). The secret ones are never written here:
#   GIPHY_KEY          GIF search for entries          scripts/set-app-key.sh GIPHY_KEY
#   OAUTH_SECRET       connecting other tools is off without it     infra/create-oauth.sh sets it
#   CONNECTOR_CLIENT   the id Claude was known by before that       infra/create-oauth.sh copies it
#   FILES_BUCKET       files are off without it        infra/create-app-files.sh sets it (run that last)
#   SITECHAT_KEY       the chat on public pages is off without it   infra/create-sitechat-table.sh sets it
#   SITECHAT_MAIL      "<name> answered you" by email               infra/switch-sitechat-mail.sh
#   SITE_MEDIA_BUCKET  pictures on public pages                     infra/create-site-media.sh sets it
#   SUPPORT_TABLE      default flexmywork-support. Another name also needs both policy files changed.
#   EMBED_MODEL, EMBED_REGION   default amazon.titan-embed-text-v2:0 in this region. Another region or
#                      model also needs the Resource in infra/app-api-role-policy.json changed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-app-api ROLE=flexmywork-app-api-role DATA_ROLE=flexmywork-app-data-role TABLE=flexmywork-app
DIST=E2QJTY9IJ5H3JA          # app.flexmywork.com
OAC=E20QRR7BELLW7            # the origin access control for Lambda that the other two APIs use
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# the policy files say ACCOUNT_ID where the account number goes, so no number is written in the repository
policy() { sed "s/ACCOUNT_ID/$ACCOUNT/g" "$ROOT/infra/$1" > "$TMP/$1"; echo "file://$TMP/$1"; }

echo "==> Table"
if ! aws dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  # pay per request, so it costs nothing when nobody uses it. Encrypted with the account's KMS key for
  # DynamoDB (no monthly fee). Delete protection: the table cannot be removed by one mistaken command.
  aws dynamodb create-table --table-name "$TABLE" \
    --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS \
    --deletion-protection-enabled --query TableDescription.TableStatus --output text
  aws dynamodb wait table-exists --table-name "$TABLE"
fi
# these two are set every run: asking for what is already on changes nothing
aws dynamodb update-continuous-backups --table-name "$TABLE" --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true \
  --query ContinuousBackupsDescription.PointInTimeRecoveryDescription.PointInTimeRecoveryStatus --output text
# rows with `expiresAt` (the daily counters) delete themselves. Turning it on twice is an error, so look first.
TTL=$(aws dynamodb describe-time-to-live --table-name "$TABLE" --query TimeToLiveDescription.TimeToLiveStatus --output text)
if [ "$TTL" != ENABLED ] && [ "$TTL" != ENABLING ]; then
  aws dynamodb update-time-to-live --table-name "$TABLE" --time-to-live-specification Enabled=true,AttributeName=expiresAt --query TimeToLiveSpecification.Enabled --output text
fi

echo "==> Roles"
NEW_ROLE=0
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --description "What the app API runs as: nothing but taking on the data role, one person at a time" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  NEW_ROLE=1
  sleep 10   # a new role takes a moment before Lambda, or another role's trust, can name it
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name app-api --policy-document "$(policy app-api-role-policy.json)"
# Only the function's role may take on the data role. The first role must exist before this is written:
# IAM refuses a trust that names a role it cannot find.
TRUST="{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"AWS\":\"arn:aws:iam::$ACCOUNT:role/$ROLE\"},\"Action\":\"sts:AssumeRole\"}]}"
if ! aws iam get-role --role-name "$DATA_ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$DATA_ROLE" --description "Rows of the app table. Taken on by the app API for one person at a time, narrowed to that person" \
    --assume-role-policy-document "$TRUST" >/dev/null
elif [ "$NEW_ROLE" = 1 ]; then
  # the function's role was made again: a trust remembers the old one by its inner id, so write it afresh
  aws iam update-assume-role-policy --role-name "$DATA_ROLE" --policy-document "$TRUST"
fi
aws iam put-role-policy --role-name "$DATA_ROLE" --policy-name app-data --policy-document "$(policy app-data-role-policy.json)"

echo "==> Function"
# the app API's code, plus what it shares with the public API: the token check, the GIF search, the signals and the captcha check
(cd "$ROOT/services" && zip -q "$TMP/app.zip" app/index.mjs app/src/*.mjs app/src/mcp/*.mjs api/src/token.mjs api/src/gif.mjs api/src/giphy.mjs api/src/signals.mjs api/src/captcha.mjs)
if ! aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then
  aws logs create-log-group --log-group-name "/aws/lambda/$FN" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 30
  # no reserved concurrency: the account's limit is low, and reserving some would take it from the other functions
  aws lambda create-function --function-name "$FN" --runtime nodejs24.x --architectures arm64 --handler app/index.handler \
    --role "arn:aws:iam::$ACCOUNT:role/$ROLE" --timeout 29 --memory-size 512 --zip-file "fileb://$TMP/app.zip" \
    --environment "Variables={TABLE_NAME=$TABLE,DATA_ROLE_ARN=arn:aws:iam::$ACCOUNT:role/$DATA_ROLE}" --query FunctionArn --output text
  aws lambda wait function-active --function-name "$FN"
fi
# Set every run, so a function made earlier gets them too. Help with writing may take 23 seconds, reading a page by its link 8,
# and a search compares a few thousand vectors; the settings (environment) are not touched by this.
if [ "$(aws lambda get-function-configuration --function-name "$FN" --query '[Timeout,MemorySize]' --output text | tr '\t' ' ')" != "29 512" ]; then
  aws lambda wait function-updated --function-name "$FN"
  aws lambda update-function-configuration --function-name "$FN" --timeout 29 --memory-size 512 --query LastModified --output text
  aws lambda wait function-updated --function-name "$FN"
fi

echo "==> Address, open to CloudFront only"
aws lambda get-function-url-config --function-name "$FN" >/dev/null 2>&1 || aws lambda create-function-url-config --function-name "$FN" --auth-type AWS_IAM >/dev/null
HOST=$(aws lambda get-function-url-config --function-name "$FN" --query FunctionUrl --output text | sed -e 's|https://||' -e 's|/$||')
SRC="arn:aws:cloudfront::$ACCOUNT:distribution/$DIST"
# both statements are needed for a function URL behind CloudFront; a second run finds them there and carries on
aws lambda add-permission --function-name "$FN" --statement-id AllowCloudFrontServiceInvoke --action lambda:InvokeFunctionUrl --principal cloudfront.amazonaws.com --source-arn "$SRC" --function-url-auth-type AWS_IAM >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FN" --statement-id AllowCloudFrontInvokeFunction --action lambda:InvokeFunction --principal cloudfront.amazonaws.com --source-arn "$SRC" >/dev/null 2>&1 || true

echo "==> /api/* on app.flexmywork.com"
aws cloudfront get-origin-access-control --id "$OAC" --query OriginAccessControl.OriginAccessControlConfig.OriginAccessControlOriginType --output text | grep -qx lambda \
  || { echo "origin access control $OAC is not one for Lambda, stopping before the distribution is changed" >&2; exit 1; }
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
HOST="$HOST" OAC="$OAC" python3 - "$TMP/dist.json" "$TMP/new.json" <<'PY'
import json, os, sys
d = json.load(open(sys.argv[1])); c = d["DistributionConfig"]
changed = False
if not any(o["Id"] == "lambda-app" for o in c["Origins"]["Items"]):
    c["Origins"]["Items"].append({"Id": "lambda-app", "DomainName": os.environ["HOST"], "OriginPath": "", "CustomHeaders": {"Quantity": 0},
        "CustomOriginConfig": {"HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only", "OriginSslProtocols": {"Quantity": 1, "Items": ["TLSv1.2"]}, "OriginReadTimeout": 30, "OriginKeepaliveTimeout": 5},
        "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": os.environ["OAC"]})
    c["Origins"]["Quantity"] = len(c["Origins"]["Items"])
    changed = True
b = c.setdefault("CacheBehaviors", {"Quantity": 0})
b.setdefault("Items", [])
if not any(x["PathPattern"] == "/api/*" for x in b["Items"]):
    methods = ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"]
    # No function runs on this path: the default behaviour's page rewrite must not touch API calls.
    b["Items"].append({"PathPattern": "/api/*", "TargetOriginId": "lambda-app", "ViewerProtocolPolicy": "https-only", "Compress": True,
        "AllowedMethods": {"Quantity": 7, "Items": methods, "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}},
        "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",            # managed: caching disabled
        "OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac",    # managed: all viewer headers except Host (x-fmw-token and the query reach the function)
        "ResponseHeadersPolicyId": c["DefaultCacheBehavior"].get("ResponseHeadersPolicyId", ""),
        "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": {"Quantity": 0},
        "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}})
    b["Quantity"] = len(b["Items"])
    changed = True
json.dump(c, open(sys.argv[2], "w"))
open(sys.argv[2] + ".changed", "w").write("1" if changed else "0")
PY
if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
else
  echo "already there"
fi
echo "==> Done. Later changes to the code: scripts/deploy-app-api.sh"
echo "    Then publish the app in live mode: EXPO_PUBLIC_MODE=live scripts/deploy-app.sh"
echo "    GIF search: scripts/set-app-key.sh GIPHY_KEY     The Claude connector: infra/create-connector.sh, then infra/create-oauth.sh"
echo "    Files (after the code is deployed): infra/create-app-files.sh"
