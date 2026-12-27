#!/usr/bin/env bash
# Creates the home of one private site: app.flexmywork.com or admin.flexmywork.com.
# A private bucket, a CloudFront distribution in front of it, and a placeholder page.
# Run once per site, by hand:  infra/create-site.sh app   |   infra/create-site.sh admin
# To refresh only the page of a site that exists:  PAGE_ONLY=1 infra/create-site.sh admin
# Needs: the certificate for both names (us-east-1, validated), and the CLI profile `flexmywork`.
# Afterwards, point the name at the distribution's address in DNS (CNAME).
set -euo pipefail
NAME="${1:?usage: $0 app|admin}"
# ids from infra/create-signin.sh. They are identifiers, not secrets.
AUTH="https://flexmywork.auth.ap-south-1.amazoncognito.com"
case "$NAME" in
  app) LINE="The work log. Opening 1 January 2027."; CLIENT=7anptoo7senphlgv70ihs3a2a8; GROUPS_NEEDED="" ;;
  admin) LINE="For the team only."; CLIENT=4qllilp2co4vql63natav7vftp; GROUPS_NEEDED="owner,admin" ;;
  *) echo "usage: $0 app|admin" >&2; exit 2 ;;
esac
[ -n "${PAGE_ONLY:-}" ] || : "${CERT_ARN:?set CERT_ARN to the certificate for this name in us-east-1}"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
HOST="$NAME.flexmywork.com"
BUCKET="flexmywork-$NAME-$ACCOUNT"
# the same origin access control, security headers, cache rule and folder rewrite as the main site
OAC=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?SigningBehavior=='always' && OriginAccessControlOriginType=='s3'] | [0].Id" --output text)
REWRITE=$(aws cloudfront describe-function --name flexmywork-rewrite --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text)

aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null || aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration LocationConstraint=$AWS_REGION >/dev/null
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-encryption --bucket "$BUCKET" --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":true}]}'

TMP=$(mktemp -d)
# the app has the plain sign-in page; the admin site has the console (it reads the admin API on /api/*)
PAGE="$(dirname "$0")/skeleton/index.html"; [ "$NAME" = admin ] && PAGE="$(dirname "$0")/admin/index.html"
sed -e "s/__NAME__/$NAME/g" -e "s/__LINE__/$LINE/" -e "s/__CLIENT__/$CLIENT/" -e "s|__AUTH__|$AUTH|" -e "s/__GROUPS__/$GROUPS_NEEDED/" "$PAGE" > "$TMP/index.html"
cp "$TMP/index.html" "$TMP/404.html"
# the console's stylesheet and scripts sit beside its page and go up with it
if [ "$NAME" = admin ]; then (cd "$(dirname "$0")/admin" && find . -type f ! -name index.html ! -name '.*' | while read -r f; do mkdir -p "$TMP/$(dirname "$f")" && cp "$f" "$TMP/$f"; done); fi
# its pages say noindex, and a crawler has to be able to read a page to see that
printf 'User-agent: *\nAllow: /\nDisallow: /api/\n' > "$TMP/robots.txt"
aws s3 sync "$TMP" "s3://$BUCKET" --only-show-errors --cache-control "public, max-age=0, must-revalidate"

# the bucket and its page exist: with PAGE_ONLY=1 stop here (used to refresh the page later)
if [ -n "${PAGE_ONLY:-}" ]; then rm -rf "$TMP"; echo "$HOST page updated"; exit 0; fi

cat > "$TMP/dist.json" <<JSON
{
  "CallerReference": "flexmywork-$NAME",
  "Comment": "$HOST",
  "Enabled": true,
  "Aliases": { "Quantity": 1, "Items": ["$HOST"] },
  "DefaultRootObject": "index.html",
  "HttpVersion": "http2and3",
  "IsIPV6Enabled": true,
  "PriceClass": "PriceClass_200",
  "Origins": { "Quantity": 1, "Items": [{
    "Id": "s3", "DomainName": "$BUCKET.s3.$AWS_REGION.amazonaws.com", "OriginAccessControlId": "$OAC",
    "S3OriginConfig": { "OriginAccessIdentity": "" }
  }]},
  "DefaultCacheBehavior": {
    "TargetOriginId": "s3", "ViewerProtocolPolicy": "redirect-to-https", "Compress": true,
    "AllowedMethods": { "Quantity": 2, "Items": ["GET", "HEAD"], "CachedMethods": { "Quantity": 2, "Items": ["GET", "HEAD"] } },
    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
    "ResponseHeadersPolicyId": "67f7725c-6f97-4210-82d7-5512b31e9d03",
    "FunctionAssociations": { "Quantity": 1, "Items": [{ "FunctionARN": "$REWRITE", "EventType": "viewer-request" }] }
  },
  "CustomErrorResponses": { "Quantity": 2, "Items": [
    { "ErrorCode": 403, "ResponsePagePath": "/404.html", "ResponseCode": "404", "ErrorCachingMinTTL": 60 },
    { "ErrorCode": 404, "ResponsePagePath": "/404.html", "ResponseCode": "404", "ErrorCachingMinTTL": 60 }
  ]},
  "ViewerCertificate": { "ACMCertificateArn": "$CERT_ARN", "SSLSupportMethod": "sni-only", "MinimumProtocolVersion": "TLSv1.2_2021" }
}
JSON
OUT=$(aws cloudfront create-distribution --distribution-config "file://$TMP/dist.json" --query "Distribution.[Id,DomainName]" --output text)
ID=${OUT%%$'\t'*}; ADDRESS=${OUT##*$'\t'}
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"AllowCloudFrontOAC\",\"Effect\":\"Allow\",\"Principal\":{\"Service\":\"cloudfront.amazonaws.com\"},\"Action\":\"s3:GetObject\",\"Resource\":\"arn:aws:s3:::$BUCKET/*\",\"Condition\":{\"StringEquals\":{\"AWS:SourceArn\":\"arn:aws:cloudfront::$ACCOUNT:distribution/$ID\"}}}]}"
rm -rf "$TMP"
echo "$HOST  bucket=$BUCKET  distribution=$ID  point the DNS name at: $ADDRESS"
