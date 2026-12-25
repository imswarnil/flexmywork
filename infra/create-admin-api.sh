#!/usr/bin/env bash
# Creates the admin API once: its own role, the function flexmywork-admin-api, a function URL that only
# CloudFront may call, and the /api/* path on admin.flexmywork.com. Safe to run again: each step is
# skipped when its result exists. Creating the role needs IAM rights (an administrator sign-in); the
# everyday deploy user does not have them, on purpose.
#   AWS_PROFILE=<administrator profile> infra/create-admin-api.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-admin-api ROLE=flexmywork-admin-api-role DIST=E26KYUHMYXEIK4
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)

echo "==> Role"
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --description "What the admin API may do: counts, messages, wall notes, email switches, usage and cost" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  sleep 10   # a new role takes a moment before Lambda can use it
fi
aws iam put-role-policy --role-name "$ROLE" --policy-name admin-api --policy-document "file://$ROOT/infra/admin-api-role-policy.json"

echo "==> Function"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
(cd "$ROOT/services" && zip -q "$TMP/admin.zip" admin/index.mjs admin/src/*.mjs api/src/token.mjs api/src/topics.mjs api/src/board.mjs)
if ! aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then
  aws logs create-log-group --log-group-name "/aws/lambda/$FN" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 30
  aws lambda create-function --function-name "$FN" --runtime nodejs24.x --architectures arm64 --handler admin/index.handler \
    --role "arn:aws:iam::$ACCOUNT:role/$ROLE" --timeout 20 --memory-size 256 --zip-file "fileb://$TMP/admin.zip" \
    --environment "Variables={TABLE_NAME=flexmywork-newsletter,CONTACT_TABLE=flexmywork-contact}" --query FunctionArn --output text
  aws lambda wait function-active --function-name "$FN"
  aws lambda put-function-concurrency --function-name "$FN" --reserved-concurrent-executions 3 >/dev/null   # one owner: it never needs more
fi

echo "==> Address, open to CloudFront only"
aws lambda get-function-url-config --function-name "$FN" >/dev/null 2>&1 || aws lambda create-function-url-config --function-name "$FN" --auth-type AWS_IAM >/dev/null
HOST=$(aws lambda get-function-url-config --function-name "$FN" --query FunctionUrl --output text | sed -e 's|https://||' -e 's|/$||')
SRC="arn:aws:cloudfront::$ACCOUNT:distribution/$DIST"
aws lambda add-permission --function-name "$FN" --statement-id AllowCloudFrontServiceInvoke --action lambda:InvokeFunctionUrl --principal cloudfront.amazonaws.com --source-arn "$SRC" --function-url-auth-type AWS_IAM >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FN" --statement-id AllowCloudFrontInvokeFunction --action lambda:InvokeFunction --principal cloudfront.amazonaws.com --source-arn "$SRC" >/dev/null 2>&1 || true

echo "==> /api/* on admin.flexmywork.com"
OAC=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?OriginAccessControlOriginType=='lambda'] | [0].Id" --output text)
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
HOST="$HOST" OAC="$OAC" python3 - "$TMP/dist.json" "$TMP/new.json" <<'PY'
import json, os, sys
d = json.load(open(sys.argv[1])); c = d["DistributionConfig"]
if not any(o["Id"] == "lambda-admin" for o in c["Origins"]["Items"]):
    c["Origins"]["Items"].append({"Id": "lambda-admin", "DomainName": os.environ["HOST"], "OriginPath": "", "CustomHeaders": {"Quantity": 0},
        "CustomOriginConfig": {"HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only", "OriginSslProtocols": {"Quantity": 1, "Items": ["TLSv1.2"]}, "OriginReadTimeout": 30, "OriginKeepaliveTimeout": 5},
        "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": os.environ["OAC"]})
    c["Origins"]["Quantity"] = len(c["Origins"]["Items"])
b = c.setdefault("CacheBehaviors", {"Quantity": 0})
b.setdefault("Items", [])
if not any(x["PathPattern"] == "/api/*" for x in b["Items"]):
    methods = ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"]
    b["Items"].append({"PathPattern": "/api/*", "TargetOriginId": "lambda-admin", "ViewerProtocolPolicy": "https-only", "Compress": True,
        "AllowedMethods": {"Quantity": 7, "Items": methods, "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}},
        "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",            # managed: caching disabled
        "OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac",    # managed: all viewer headers except Host
        "ResponseHeadersPolicyId": c["DefaultCacheBehavior"].get("ResponseHeadersPolicyId", ""),
        "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": {"Quantity": 0},
        "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}})
    b["Quantity"] = len(b["Items"])
json.dump(c, open(sys.argv[2], "w"))
PY
aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
echo "==> Done. Later changes to the code: scripts/deploy-admin-api.sh"
