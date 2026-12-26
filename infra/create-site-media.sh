#!/usr/bin/env bash
# Switches on pictures (and a resume to download) on public pages. Safe to run again.
#   AWS_PROFILE=<administrator profile> infra/create-site-media.sh          switch on
#   AWS_PROFILE=<administrator profile> infra/create-site-media.sh off      switch off: the pages lose their pictures as each is next saved;
#                                                                           the copies stay until `aws s3 rm` (the command is printed)
#
# Why a bucket of its own. A person's files are private and their bucket must never be anything else
# (infra/create-app-files.sh). A picture they pick for their page is COPIED here when they publish, and
# removed when it leaves the page (services/app/src/sitemedia.mjs). This bucket is private too: only
# CloudFront reads it, and only at /p/media/*. So the worst mistake here can show only what is in here.
# Who can write: a person's own narrowed sign-in, in their own folder p/media/<letters made from their id>/.
#
# Run these first (it checks, and stops if they have not run):
#   1. infra/create-app-api.sh      the data role's right to this bucket
#   2. scripts/deploy-app-api.sh    the code
#   3. infra/create-app-files.sh    files as a whole
#   4. scripts/deploy-app.sh        the page that can show pictures
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-app-api DIST=E2QJTY9IJ5H3JA OAC_NAME=flexmywork-site-media
DO="${1:-on}"
case "$DO" in on|off) ;; *) echo "usage: $0 [on | off]" >&2; exit 2 ;; esac
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="flexmywork-site-media-$ACCOUNT"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
umask 077
setting() {
  aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | DO="$DO" BUCKET="$BUCKET" python3 -c 'import json, os, sys
v = json.load(sys.stdin) or {}
if os.environ["DO"] == "on": v["SITE_MEDIA_BUCKET"] = os.environ["BUCKET"]
else: v.pop("SITE_MEDIA_BUCKET", None)
print(json.dumps({"Variables": v}))' > "$TMP/env.json"
  aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
  aws lambda wait function-updated --function-name "$FN"
}
if [ "$DO" = off ]; then
  setting
  echo "==> Off. Pictures already out there can still be opened by their address. To take them all down now:"
  echo "    aws s3 rm s3://$BUCKET/p/media/ --recursive   and   aws cloudfront create-invalidation --distribution-id $DIST --paths '/p/media/*' (the same for the site's distributions, infra/environments.sh)"
  exit 0
fi
aws iam get-role-policy --role-name flexmywork-app-data-role --policy-name app-data --query PolicyDocument --output json | grep -q "$BUCKET" \
  || { echo "the data role does not know this bucket yet: run infra/create-app-api.sh first. Nothing was changed." >&2; exit 1; }

echo "==> Bucket"
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration "LocationConstraint=$AWS_REGION" --object-ownership BucketOwnerEnforced --query Location --output text
  aws s3api wait bucket-exists --bucket "$BUCKET"
fi
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
[ "$(aws s3api get-bucket-versioning --bucket "$BUCKET" --query Status --output text)" != Enabled ] || { echo "versioning is on, and a removed picture would be kept: stopping" >&2; exit 1; }
# CloudFront may read p/media/* for the app, the site and staging (infra/create-public-pages.sh), and nobody may without TLS. Nothing may list it.
cat > "$TMP/policy.json" <<JSON
{ "Version": "2012-10-17", "Statement": [
  { "Sid": "OnePageServerReads", "Effect": "Allow", "Principal": { "Service": "cloudfront.amazonaws.com" }, "Action": "s3:GetObject", "Resource": "arn:aws:s3:::$BUCKET/p/media/*",
    "Condition": { "StringEquals": { "AWS:SourceArn": ["arn:aws:cloudfront::$ACCOUNT:distribution/$DIST", "arn:aws:cloudfront::$ACCOUNT:distribution/E3NYV6QR2SS78M", "arn:aws:cloudfront::$ACCOUNT:distribution/E6A7N09RR3B5J"] } } },
  { "Sid": "TlsOnly", "Effect": "Deny", "Principal": "*", "Action": "s3:*", "Resource": ["arn:aws:s3:::$BUCKET", "arn:aws:s3:::$BUCKET/*"], "Condition": { "Bool": { "aws:SecureTransport": "false" } } } ] }
JSON
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "file://$TMP/policy.json"

echo "==> /p/media/* on app.flexmywork.com"
OAC=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='$OAC_NAME'].Id | [0]" --output text)
[ "$OAC" != None ] || OAC=$(aws cloudfront create-origin-access-control --origin-access-control-config "Name=$OAC_NAME,OriginAccessControlOriginType=s3,SigningBehavior=always,SigningProtocol=sigv4" --query OriginAccessControl.Id --output text)
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
HOST="$BUCKET.s3.$AWS_REGION.amazonaws.com" OAC="$OAC" python3 - "$TMP/dist.json" "$TMP/new.json" <<'PY'
import json, os, sys
c = json.load(open(sys.argv[1]))["DistributionConfig"]; changed = False
if not any(o["Id"] == "site-media" for o in c["Origins"]["Items"]):
    c["Origins"]["Items"].append({"Id": "site-media", "DomainName": os.environ["HOST"], "OriginPath": "", "CustomHeaders": {"Quantity": 0}, "S3OriginConfig": {"OriginAccessIdentity": ""},
        "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": os.environ["OAC"]})
    c["Origins"]["Quantity"] = len(c["Origins"]["Items"]); changed = True
b = c.setdefault("CacheBehaviors", {"Quantity": 0}); b.setdefault("Items", [])
if not any(x["PathPattern"] == "/p/media/*" for x in b["Items"]):
    # first in the list, and no function: the page rewrite must not touch it
    b["Items"].insert(0, {"PathPattern": "/p/media/*", "TargetOriginId": "site-media", "ViewerProtocolPolicy": "redirect-to-https", "Compress": False,
        "AllowedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"], "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}},
        "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",   # managed: caching optimised. The copies say how long they may be kept (five minutes)
        "ResponseHeadersPolicyId": c["DefaultCacheBehavior"].get("ResponseHeadersPolicyId", ""),
        "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": {"Quantity": 0},
        "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}})
    b["Quantity"] = len(b["Items"]); changed = True
json.dump(c, open(sys.argv[2], "w")); open(sys.argv[2] + ".changed", "w").write("1" if changed else "0")
PY
if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
  aws cloudfront wait distribution-deployed --id "$DIST"
else echo "already there"; fi

echo "==> Switching pictures on (the setting SITE_MEDIA_BUCKET; every other setting is left as it is)"
setting
echo "==> Done. A published page gets its pictures the next time its person saves or publishes it."
