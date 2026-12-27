#!/usr/bin/env bash
# The address of the app's staging: https://staging-app.flexmywork.com. Safe to run again.
# A distribution in front of the folder _app/ of the site's staging bucket. The first run makes it, and prints where the
# DNS name must point. Once the certificate is issued, run it again: it puts the name on it.
#   infra/create-staging-app.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
source "$ROOT/infra/environments.sh" staging
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION" AWS_PAGER=""
HOST="${APP_URL#https://}" LIVE=E2QJTY9IJ5H3JA
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
find_dist() { aws cloudfront list-distributions --query "DistributionList.Items[?Comment=='$HOST'].Id | [0]" --output text; }

echo "==> Certificate"
CERT=$(aws acm list-certificates --region us-east-1 --query "CertificateSummaryList[?DomainName=='$HOST'].CertificateArn | [0]" --output text)
[ "$CERT" != None ] || CERT=$(aws acm request-certificate --region us-east-1 --domain-name "$HOST" --validation-method DNS --query CertificateArn --output text)
STATE=$(aws acm describe-certificate --region us-east-1 --certificate-arn "$CERT" --query Certificate.Status --output text)
echo "$STATE"
[ "$STATE" = ISSUED ] || aws acm describe-certificate --region us-east-1 --certificate-arn "$CERT" --query "Certificate.DomainValidationOptions[0].ResourceRecord" --output text

echo "==> Distribution"
ID=$(find_dist)
if [ "$ID" = None ]; then
  # the same settings as the live app's pages: private bucket, https only, security headers, folder addresses, the 404 page
  aws cloudfront get-distribution-config --id "$LIVE" > "$TMP/live.json"
  HOST="$HOST" BUCKET="$APP_BUCKET" FOLDER="$APP_FOLDER" REGION="$AWS_REGION" python3 - "$TMP/live.json" "$TMP/new.json" <<'PY'
import json, os, sys
e = os.environ; c = json.load(open(sys.argv[1]))["DistributionConfig"]
s3 = next(o for o in c["Origins"]["Items"] if o["Id"] == "s3")
s3.update(DomainName=f"{e['BUCKET']}.s3.{e['REGION']}.amazonaws.com", OriginPath=e["FOLDER"])
c.update(CallerReference=e["HOST"], Comment=e["HOST"], Aliases={"Quantity": 0}, Origins={"Quantity": 1, "Items": [s3]}, CacheBehaviors={"Quantity": 0}, ViewerCertificate={"CloudFrontDefaultCertificate": True})
json.dump(c, open(sys.argv[2], "w"))
PY
  ID=$(aws cloudfront create-distribution --distribution-config "file://$TMP/new.json" --query Distribution.Id --output text)
fi
ADDRESS=$(aws cloudfront get-distribution --id "$ID" --query Distribution.DomainName --output text)
echo "$ID https://$ADDRESS"

echo "==> The bucket may be read through it"
aws s3api get-bucket-policy --bucket "$APP_BUCKET" --query Policy --output text > "$TMP/policy.json"
SRC="arn:aws:cloudfront::$ACCOUNT:distribution/$ID" PART="arn:aws:s3:::$APP_BUCKET$APP_FOLDER/*" python3 - "$TMP/policy.json" "$TMP/policy.new.json" <<'PY'
import json, os, sys
p = json.load(open(sys.argv[1])); sid = "TheAppsFolderOnly"
want = {"Sid": sid, "Effect": "Allow", "Principal": {"Service": "cloudfront.amazonaws.com"}, "Action": "s3:GetObject", "Resource": os.environ["PART"], "Condition": {"StringEquals": {"AWS:SourceArn": os.environ["SRC"]}}}
p["Statement"] = [s for s in p["Statement"] if s.get("Sid") != sid] + [want]
json.dump(p, open(sys.argv[2], "w"))
PY
aws s3api put-bucket-policy --bucket "$APP_BUCKET" --policy "file://$TMP/policy.new.json"

if [ "$STATE" = ISSUED ]; then
  echo "==> The name"
  aws cloudfront get-distribution-config --id "$ID" > "$TMP/dist.json"
  HOST="$HOST" CERT="$CERT" python3 - "$TMP/dist.json" "$TMP/named.json" <<'PY'
import json, os, sys
c = json.load(open(sys.argv[1]))["DistributionConfig"]
c["Aliases"] = {"Quantity": 1, "Items": [os.environ["HOST"]]}
c["ViewerCertificate"] = {"ACMCertificateArn": os.environ["CERT"], "SSLSupportMethod": "sni-only", "MinimumProtocolVersion": "TLSv1.2_2021"}
json.dump(c, open(sys.argv[2], "w"))
PY
  aws cloudfront update-distribution --id "$ID" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/named.json" --query Distribution.Status --output text
fi
echo "==> In DNS: $HOST CNAME $ADDRESS"
[ "$STATE" = ISSUED ] || echo "    The certificate waits for its own record, printed above. Then run this again."
