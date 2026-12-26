#!/usr/bin/env bash
# Creates what payments need, once: the table flexmywork-billing, the role and the function flexmywork-billing, its
# two addresses, and the paths /api/billing/* on app.flexmywork.com. Safe to run again: a step whose
# result exists is skipped. Test mode only: nothing here knows or asks for a key (scripts/set-dodo-keys.sh does).
#   AWS_PROFILE=<administrator profile> infra/create-billing.sh        create
#   AWS_PROFILE=<administrator profile> infra/create-billing.sh off    undo: takes the paths off CloudFront. The table
#                                                                      and the function stay; how to remove them is printed
# Run after it: infra/create-app-api.sh (lets the app read a person's own plan) and the scripts named at the end.
#
# Two addresses, on purpose. The person's own calls (checkout, portal, check, shop) go through an origin that CloudFront
# signs, like the app API. Dodo cannot send what a signed origin asks for (the SHA-256 of the body in a header), so the
# webhook has an address of its own, on the function's alias `webhook`. That one is not signed, so it answers only
# requests with a header that CloudFront adds and nobody else knows (EDGE_SECRET), it serves that one route, and what it
# hears must still carry Dodo's signature.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-billing ROLE=flexmywork-billing-role TABLE=flexmywork-billing PEOPLE=flexmywork-newsletter
DIST=E2QJTY9IJ5H3JA          # app.flexmywork.com
OAC=E20QRR7BELLW7            # the origin access control for Lambda that the other APIs use
DO="${1:-on}"
case "$DO" in on|off) ;; *) echo "usage: $0 [on | off]" >&2; exit 2 ;; esac
umask 077
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

# Writes the two paths into the distribution, or takes them out. Anything else in it is left as it is.
paths() {
  aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
  DO="$1" HOST="${2:-}" HOOK="${3:-}" OAC="$OAC" python3 - "$TMP/dist.json" "$TMP/new.json" "$TMP/edge" <<'PY'
import json, os, sys
d = json.load(open(sys.argv[1])); c = d["DistributionConfig"]; before = json.dumps(c, sort_keys=True)
ours = ["lambda-billing", "lambda-billing-webhook"]; paths = ["/api/billing/webhook", "/api/billing/*"]
b = c.setdefault("CacheBehaviors", {"Quantity": 0}); b.setdefault("Items", [])
def origin(id, host, headers, oac):
    return {"Id": id, "DomainName": host, "OriginPath": "", "CustomHeaders": {"Quantity": len(headers), **({"Items": headers} if headers else {})},
        "CustomOriginConfig": {"HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only", "OriginSslProtocols": {"Quantity": 1, "Items": ["TLSv1.2"]}, "OriginReadTimeout": 30, "OriginKeepaliveTimeout": 5},
        "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": oac}
if os.environ["DO"] == "off":
    b["Items"] = [x for x in b["Items"] if x["PathPattern"] not in paths]
    c["Origins"]["Items"] = [o for o in c["Origins"]["Items"] if o["Id"] not in ours]
else:
    edge = open(sys.argv[3]).read()
    want = [origin(ours[0], os.environ["HOST"], [], os.environ["OAC"]), origin(ours[1], os.environ["HOOK"], [{"HeaderName": "x-fmw-edge", "HeaderValue": edge}], "")]
    for o in want:   # one that is there is only put right where it differs, so a second run changes nothing
        old = next((x for x in c["Origins"]["Items"] if x["Id"] == o["Id"]), None)
        if old is None: c["Origins"]["Items"].append(o)
        else: old.update({k: o[k] for k in ("DomainName", "CustomHeaders", "OriginAccessControlId")})
    for n, path in enumerate(paths):
        if any(x["PathPattern"] == path for x in b["Items"]): continue
        # ahead of /api/*, and the webhook ahead of the rest: CloudFront takes the first path that matches
        b["Items"].insert(n, {"PathPattern": path, "TargetOriginId": ours[1 - n], "ViewerProtocolPolicy": "https-only", "Compress": True,
            "AllowedMethods": {"Quantity": 7, "Items": ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"], "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}},
            "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",            # managed: caching disabled
            "OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac",    # managed: all viewer headers except Host
            "ResponseHeadersPolicyId": c["DefaultCacheBehavior"].get("ResponseHeadersPolicyId", ""),
            "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": {"Quantity": 0},
            "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}})
b["Quantity"] = len(b["Items"]); c["Origins"]["Quantity"] = len(c["Origins"]["Items"])
if not b["Items"]: b.pop("Items")
json.dump(c, open(sys.argv[2], "w"))
open(sys.argv[2] + ".changed", "w").write("0" if json.dumps(c, sort_keys=True) == before else "1")
PY
  if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
    aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
  else echo "already so"; fi
}
if [ "$DO" = off ]; then
  echo "==> Taking /api/billing/* off app.flexmywork.com"
  paths off
  echo "==> Off. Nobody can start a checkout, and webhooks no longer arrive: switch the endpoint off at Dodo too."
  echo "    People who have Pro keep it to the end of their paid time. To remove the rest:"
  echo "      aws lambda delete-function --function-name $FN"
  echo "      aws iam delete-role-policy --role-name $ROLE --policy-name billing && aws iam delete-role --role-name $ROLE"
  echo "      the table holds who paid. Only if that may go: update-table --no-deletion-protection-enabled, then delete-table"
  exit 0
fi

ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
SRC="arn:aws:cloudfront::$ACCOUNT:distribution/$DIST"

echo "==> Table"
if ! aws dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  aws dynamodb create-table --table-name "$TABLE" \
    --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS \
    --deletion-protection-enabled --query TableDescription.TableStatus --output text
  aws dynamodb wait table-exists --table-name "$TABLE"
fi
aws dynamodb update-continuous-backups --table-name "$TABLE" --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true \
  --query ContinuousBackupsDescription.PointInTimeRecoveryDescription.PointInTimeRecoveryStatus --output text
TTL=$(aws dynamodb describe-time-to-live --table-name "$TABLE" --query TimeToLiveDescription.TimeToLiveStatus --output text)
if [ "$TTL" != ENABLED ] && [ "$TTL" != ENABLING ]; then
  aws dynamodb update-time-to-live --table-name "$TABLE" --time-to-live-specification Enabled=true,AttributeName=expiresAt --query TimeToLiveSpecification.Enabled --output text
fi

echo "==> Role"
if ! aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
  aws iam create-role --role-name "$ROLE" --description "What the billing function runs as: its own table, and the plan on a person's row" \
    --assume-role-policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}' >/dev/null
  sleep 10   # a new role takes a moment before Lambda can use it
fi
sed "s/ACCOUNT_ID/$ACCOUNT/g" "$ROOT/infra/billing-role-policy.json" > "$TMP/policy.json"
aws iam put-role-policy --role-name "$ROLE" --policy-name billing --policy-document "file://$TMP/policy.json"

echo "==> Function"
bash "$ROOT/services/billing/pack.sh" "$TMP/billing.zip"
if ! aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then
  aws logs create-log-group --log-group-name "/aws/lambda/$FN" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 30
  aws lambda create-function --function-name "$FN" --runtime nodejs24.x --architectures arm64 --handler billing/index.handler \
    --role "arn:aws:iam::$ACCOUNT:role/$ROLE" --timeout 25 --memory-size 512 --zip-file "fileb://$TMP/billing.zip" --query FunctionArn --output text
  aws lambda wait function-active --function-name "$FN"
fi
# Its settings: what is there stays. The header value CloudFront will send is made here once, kept, and never printed.
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json > "$TMP/own.json"
TABLE="$TABLE" PEOPLE="$PEOPLE" python3 - "$TMP/own.json" "$TMP/env.json" "$TMP/edge" <<'PY'
import json, os, secrets, sys
v = json.load(open(sys.argv[1])) or {}
v.update(BILLING_TABLE=os.environ["TABLE"], PEOPLE_TABLE=os.environ["PEOPLE"])
v.setdefault("DODO_PAYMENTS_ENVIRONMENT", "test_mode"); v.setdefault("EDGE_SECRET", secrets.token_urlsafe(32))
json.dump({"Variables": v}, open(sys.argv[2], "w")); open(sys.argv[3], "w").write(v["EDGE_SECRET"])
PY
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"
# the alias follows the newest code, so scripts/deploy-billing.sh reaches both addresses
aws lambda get-alias --function-name "$FN" --name webhook >/dev/null 2>&1 || aws lambda create-alias --function-name "$FN" --name webhook --function-version '$LATEST' --description "The webhook's own way in" --query Name --output text

echo "==> Addresses"
aws lambda get-function-url-config --function-name "$FN" >/dev/null 2>&1 || aws lambda create-function-url-config --function-name "$FN" --auth-type AWS_IAM >/dev/null
aws lambda get-function-url-config --function-name "$FN" --qualifier webhook >/dev/null 2>&1 || aws lambda create-function-url-config --function-name "$FN" --qualifier webhook --auth-type NONE >/dev/null
host() { aws lambda get-function-url-config --function-name "$FN" "$@" --query FunctionUrl --output text | sed -e 's|https://||' -e 's|/$||'; }
HOST=$(host) HOOK=$(host --qualifier webhook)
[ -n "$HOST" ] && [ -n "$HOOK" ] && [ "$HOST" != "$HOOK" ] || { echo "the two addresses are not there, stopping before the distribution is changed" >&2; exit 1; }
# a second run finds these there and carries on
aws lambda add-permission --function-name "$FN" --statement-id AllowCloudFrontServiceInvoke --action lambda:InvokeFunctionUrl --principal cloudfront.amazonaws.com --source-arn "$SRC" --function-url-auth-type AWS_IAM >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FN" --statement-id AllowCloudFrontInvokeFunction --action lambda:InvokeFunction --principal cloudfront.amazonaws.com --source-arn "$SRC" >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FN" --qualifier webhook --statement-id FunctionURLAllowPublicAccess --action lambda:InvokeFunctionUrl --principal "*" --function-url-auth-type NONE >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FN" --qualifier webhook --statement-id FunctionURLInvokeAllowPublicAccess --action lambda:InvokeFunction --principal "*" --invoked-via-function-url >/dev/null 2>&1 || true

echo "==> /api/billing/* on app.flexmywork.com"
aws cloudfront get-origin-access-control --id "$OAC" --query OriginAccessControl.OriginAccessControlConfig.OriginAccessControlOriginType --output text | grep -qx lambda \
  || { echo "origin access control $OAC is not one for Lambda, stopping before the distribution is changed" >&2; exit 1; }
paths on "$HOST" "$HOOK"

echo "==> Done. The webhook's address, for the endpoint in Dodo's test mode: https://app.flexmywork.com/api/billing/webhook"
echo "    Next: infra/create-app-api.sh (the app may read a plan), scripts/set-dodo-keys.sh, scripts/deploy-app-api.sh"
echo "    Later changes to the code: scripts/deploy-billing.sh"
