#!/usr/bin/env bash
# Gives a person's public page, flexmywork.com/<handle>, its data and its pictures on the site's own address.
#   infra/create-public-pages.sh staging       try it there first
#   infra/create-public-pages.sh production
# Safe to run again. Two paths are added to that distribution, both to what app.flexmywork.com already uses:
#   /api/public*   the app API: the published page (`public`) and the chat of strangers (`public-ask` and so on)
#   /p/media/*     the bucket of published pictures
# On the same address, so the page needs no permission from another site (CORS) and asks no other host. Nothing else of
# the app API is meant for here, and what needs a sign-in still needs one. The path has:
#   - infra/cf-api-viewer.js, which writes the visitor's address over whatever they sent (the limits count by it)
#   - a cache of up to a minute for the published page, by handle and nothing else. The function says what may be kept:
#     only a page that is there. The account runs ten functions at once, so a busy page must not ask each time.
# Needs rights to change a bucket policy, a function's permissions and the distribution. If one is refused, run it with
# AWS_PROFILE=<administrator profile>. Run infra/create-app-api.sh, create-api-viewer.sh and create-site-media.sh before.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_NAME="${1:-}"
source "$ROOT/infra/environments.sh" "$ENV_NAME"
DIST="$DISTRIBUTION"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION" AWS_PAGER=""
FN=flexmywork-app-api POLICY=flexmywork-public-page
LAMBDA_OAC=E20QRR7BELLW7                       # the origin access control for Lambda that every API uses
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
MEDIA="flexmywork-site-media-$ACCOUNT" SRC="arn:aws:cloudfront::$ACCOUNT:distribution/$DIST"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

HOST=$(aws lambda get-function-url-config --function-name "$FN" --query FunctionUrl --output text | sed -e 's|https://||' -e 's|/$||')
VIEWER=$(aws cloudfront describe-function --name flexmywork-api-viewer --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text)
MEDIA_OAC=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='flexmywork-site-media'].Id | [0]" --output text)
[ "$MEDIA_OAC" != None ] || { echo "run infra/create-site-media.sh first. Nothing was changed." >&2; exit 1; }

echo "==> The function and the pictures may be read through this distribution"
for one in "InvokeFunctionUrl:lambda:InvokeFunctionUrl --function-url-auth-type AWS_IAM" "InvokeFunction:lambda:InvokeFunction"; do
  OUT=$(aws lambda add-permission --function-name "$FN" --statement-id "AllowSite-$ENV_NAME-${one%%:*}" --action ${one#*:} --principal cloudfront.amazonaws.com --source-arn "$SRC" --query Statement --output text 2>&1 >/dev/null) \
    || case "$OUT" in *ResourceConflictException*) ;; *) echo "$OUT" >&2; exit 1 ;; esac   # already there
done
aws s3api get-bucket-policy --bucket "$MEDIA" --query Policy --output text > "$TMP/policy.json"
SRC="$SRC" python3 - "$TMP/policy.json" "$TMP/policy.new.json" <<'PY'
import json, os, sys
p = json.load(open(sys.argv[1]))
s = next(x for x in p["Statement"] if x["Sid"] == "OnePageServerReads")["Condition"]["StringEquals"]
have = s["AWS:SourceArn"]; have = have if isinstance(have, list) else [have]
if os.environ["SRC"] not in have:
    s["AWS:SourceArn"] = have + [os.environ["SRC"]]
    json.dump(p, open(sys.argv[2], "w"))
PY
if [ -f "$TMP/policy.new.json" ]; then aws s3api put-bucket-policy --bucket "$MEDIA" --policy "file://$TMP/policy.new.json"; fi

echo "==> The cache: a published page for up to a minute, by its handle"
CACHE=$(aws cloudfront list-cache-policies --type custom --query "CachePolicyList.Items[?CachePolicy.CachePolicyConfig.Name=='$POLICY'].CachePolicy.Id | [0]" --output text)
[ "$CACHE" != None ] || CACHE=$(aws cloudfront create-cache-policy --cache-policy-config "file://$ROOT/infra/public-page-cache-policy.json" --query CachePolicy.Id --output text)

echo "==> /api/public* and /p/media/* on $URL"
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
HOST="$HOST" LAMBDA_OAC="$LAMBDA_OAC" MEDIA_HOST="$MEDIA.s3.$AWS_REGION.amazonaws.com" MEDIA_OAC="$MEDIA_OAC" VIEWER="$VIEWER" CACHE="$CACHE" python3 - "$TMP/dist.json" "$TMP/new.json" <<'PY'
import json, os, sys
e = os.environ
c = json.load(open(sys.argv[1]))["DistributionConfig"]; before = json.dumps(c, sort_keys=True)
origins = c["Origins"]["Items"]
def origin(name, host, oac, more):
    if not any(o["Id"] == name for o in origins):
        origins.append({"Id": name, "DomainName": host, "OriginPath": "", "CustomHeaders": {"Quantity": 0}, "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": oac, **more})
origin("lambda-app", e["HOST"], e["LAMBDA_OAC"], {"CustomOriginConfig": {"HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only", "OriginSslProtocols": {"Quantity": 1, "Items": ["TLSv1.2"]}, "OriginReadTimeout": 30, "OriginKeepaliveTimeout": 5}})
origin("site-media", e["MEDIA_HOST"], e["MEDIA_OAC"], {"S3OriginConfig": {"OriginAccessIdentity": ""}})
c["Origins"]["Quantity"] = len(origins)
b = c.setdefault("CacheBehaviors", {"Quantity": 0}); items = b.setdefault("Items", [])
def path(pattern, target, methods, cache, functions, more):
    # first in the list: the first pattern that fits is used, and the site's own API has /api/*
    if any(x["PathPattern"] == pattern for x in items): return
    items.insert(0, {"PathPattern": pattern, "TargetOriginId": target, "ViewerProtocolPolicy": "redirect-to-https", "Compress": target != "site-media",
        "AllowedMethods": {"Quantity": len(methods), "Items": methods, "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}}, "CachePolicyId": cache,
        "ResponseHeadersPolicyId": "67f7725c-6f97-4210-82d7-5512b31e9d03",   # managed: security headers
        "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": functions,
        "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}, **more})
path("/p/media/*", "site-media", ["GET", "HEAD"], "658327ea-f89d-4fab-a63d-7e88639e58f6", {"Quantity": 0}, {})   # managed: caching optimised. The copies say how long they may be kept
path("/api/public*", "lambda-app", ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"], e["CACHE"],
    {"Quantity": 1, "Items": [{"FunctionARN": e["VIEWER"], "EventType": "viewer-request"}]},
    {"OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac"})   # managed: all viewer headers except Host
b["Quantity"] = len(items)
json.dump(c, open(sys.argv[2], "w")); open(sys.argv[2] + ".changed", "w").write("0" if json.dumps(c, sort_keys=True) == before else "1")
PY
if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
  aws cloudfront wait distribution-deployed --id "$DIST"
else echo "already there"; fi
echo "==> Done. This should say \"There is no page here.\":"
curl -s "$URL/api/public?handle=x"; echo
