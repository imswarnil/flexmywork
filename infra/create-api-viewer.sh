#!/usr/bin/env bash
# Publishes infra/cf-api-viewer.js and puts it on the /api/* path of the main site. Safe to run again.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
NAME=flexmywork-api-viewer DIST=E3NYV6QR2SS78M
CFG='{"Comment":"Stamps the visitor address on API requests","Runtime":"cloudfront-js-2.0"}'
if aws cloudfront describe-function --name "$NAME" >/dev/null 2>&1; then
  TAG=$(aws cloudfront describe-function --name "$NAME" --query ETag --output text)
  TAG=$(aws cloudfront update-function --name "$NAME" --if-match "$TAG" --function-config "$CFG" --function-code "fileb://$ROOT/infra/cf-api-viewer.js" --query ETag --output text)
else
  TAG=$(aws cloudfront create-function --name "$NAME" --function-config "$CFG" --function-code "fileb://$ROOT/infra/cf-api-viewer.js" --query ETag --output text)
fi
ARN=$(aws cloudfront publish-function --name "$NAME" --if-match "$TAG" --query FunctionSummary.FunctionMetadata.FunctionARN --output text)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
ARN="$ARN" python3 - "$TMP/dist.json" "$TMP/new.json" <<'PY'
import json, os, sys
d = json.load(open(sys.argv[1])); c = d["DistributionConfig"]
for b in c["CacheBehaviors"]["Items"]:
    if b["PathPattern"] == "/api/*":
        b["FunctionAssociations"] = {"Quantity": 1, "Items": [{"FunctionARN": os.environ["ARN"], "EventType": "viewer-request"}]}
json.dump(c, open(sys.argv[2], "w")); print(d["ETag"])
PY
aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
