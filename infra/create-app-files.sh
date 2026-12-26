#!/usr/bin/env bash
# Creates the files bucket of the app once, and switches files on in the app API. Each person's files sit
# in their own folder, users/<their id>/, and nothing in the bucket is ever public. Safe to run again:
# every step writes the same settings afresh.
#   AWS_PROFILE=<administrator profile> infra/create-app-files.sh
#
# Run it LAST, after these two, or uploads are refused by storage until they are done:
#   1. infra/create-app-api.sh      writes infra/app-data-role-policy.json to the data role, which lets a
#                                   person's narrowed sign-in put, get and delete in their own folder
#   2. scripts/deploy-app-api.sh    the code that knows about files
#
# What the bucket is:
#   - private: every kind of public access is blocked, ACLs are off, and a request without TLS is refused
#   - encrypted at rest (SSE-S3, the bucket's default, so an upload needs no extra header or key right)
#   - versioning never switched on, so a removed file is gone
#   - an upload that was started in parts and never finished is cleared after a day
#   - a browser on app.flexmywork.com may PUT and GET with an address the app API signed, and nothing else
# Who can reach it: flexmywork-app-data-role, and only as one person at a time, narrowed to that person's
# folder (services/app/src/scope.mjs). The function's own role cannot. No one can list it through the app.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
BUCKET="flexmywork-app-files-$ACCOUNT"
ORIGIN="${APP_ORIGIN:-https://app.flexmywork.com}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "==> Bucket $BUCKET"
if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
  aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration "LocationConstraint=$AWS_REGION" --object-ownership BucketOwnerEnforced --query Location --output text
  aws s3api wait bucket-exists --bucket "$BUCKET"
fi

echo "==> Private"
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-ownership-controls --bucket "$BUCKET" --ownership-controls 'Rules=[{ObjectOwnership=BucketOwnerEnforced}]'
cat > "$TMP/policy.json" <<JSON
{ "Version": "2012-10-17", "Statement": [ { "Sid": "TlsOnly", "Effect": "Deny", "Principal": "*", "Action": "s3:*",
  "Resource": ["arn:aws:s3:::$BUCKET", "arn:aws:s3:::$BUCKET/*"], "Condition": { "Bool": { "aws:SecureTransport": "false" } } } ] }
JSON
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "file://$TMP/policy.json"

echo "==> Encrypted"
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'

echo "==> Versioning"
VERSIONING=$(aws s3api get-bucket-versioning --bucket "$BUCKET" --query Status --output text)
if [ "$VERSIONING" = Enabled ]; then
  echo "versioning is on, and a removed file would be kept as an old version: stopping. Suspend it and clear old versions first." >&2; exit 1
fi
echo "off"

echo "==> Unfinished uploads cleared after a day"
aws s3api put-bucket-lifecycle-configuration --bucket "$BUCKET" --lifecycle-configuration \
  '{"Rules":[{"ID":"abort-unfinished-uploads","Status":"Enabled","Filter":{"Prefix":""},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":1}}]}'

echo "==> The app's page may PUT and GET with a signed address"
cat > "$TMP/cors.json" <<JSON
{ "CORSRules": [ { "AllowedOrigins": ["$ORIGIN"], "AllowedMethods": ["PUT", "GET", "HEAD"], "AllowedHeaders": ["content-type"], "ExposeHeaders": ["ETag"], "MaxAgeSeconds": 3000 } ] }
JSON
aws s3api put-bucket-cors --bucket "$BUCKET" --cors-configuration "file://$TMP/cors.json"

echo "==> Switching files on in the app API (the setting FILES_BUCKET; every other setting is left as it is)"
# The connector's function is left alone: it serves the connector only, which has no way to files.
FN=flexmywork-app-api
aws iam get-role-policy --role-name flexmywork-app-data-role --policy-name app-data --query PolicyDocument --output json | grep -q "$BUCKET" \
  || { echo "the data role does not know this bucket yet: run infra/create-app-api.sh, then this script again. Files stay off." >&2; exit 1; }
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json \
  | BUCKET="$BUCKET" python3 -c 'import json,os,sys
v = json.load(sys.stdin) or {}
v["FILES_BUCKET"] = os.environ["BUCKET"]
print(json.dumps({"Variables": v}))' > "$TMP/env.json"   # as a file, so no setting's value is on a command line
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"
echo "==> Done. To switch files off again, take FILES_BUCKET off the function's settings; the bucket and what is in it stay."
