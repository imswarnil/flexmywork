#!/usr/bin/env bash
# Build the marketing site for one environment and publish it to S3 + CloudFront.
#   scripts/deploy-web.sh staging
#   scripts/deploy-web.sh production
# Locally it uses the `flexmywork` AWS profile; in CI the credentials come from the role the job assumed.
set -euo pipefail
ENV_NAME="${1:-}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
source "$ROOT/infra/environments.sh" "$ENV_NAME"
if [ -z "${CI:-}" ]; then export AWS_PROFILE="${AWS_PROFILE:-flexmywork}"; fi
export AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION"

echo "==> Building for $ENV_NAME"
cd "$ROOT/apps/web"
PUBLIC_SITE_ENV="$ENV_NAME" pnpm exec astro build
node "$ROOT/scripts/check-site.mjs" dist "$ENV_NAME"

DIST="$ROOT/apps/web/dist"
# /brand/* are internal review pages. They are built for local use and never published.
rm -rf "$DIST/brand"

echo "==> Uploading to s3://$BUCKET"
# 1. Fingerprinted assets: cached for a year, they never change under the same name.
aws s3 sync "$DIST/_astro" "s3://$BUCKET/_astro" --delete --cache-control "public,max-age=31536000,immutable" --only-show-errors
# 2. Everything else except pages: an hour in browsers, a day at the edge (cleared on every deploy).
# media/ holds pictures uploaded from the admin console: they are not in the build, so they are never deleted here
# _app/ on staging is the app (scripts/deploy-app.sh staging): it is not touched either
aws s3 sync "$DIST" "s3://$BUCKET" --delete --exclude "_astro/*" --exclude "media/*" --exclude "_app/*" --exclude "*.html" --exclude "*.txt" --exclude "*.xml" \
  --cache-control "public,max-age=3600,s-maxage=86400" --only-show-errors
# 3. Pages and crawler files: always revalidated, so a deploy is visible at once.
aws s3 sync "$DIST" "s3://$BUCKET" --delete --exclude "*" --include "*.html" --include "*.txt" --include "*.xml" --exclude "_app/*" --exclude "media/*" \
  --cache-control "public,max-age=0,must-revalidate" --only-show-errors

echo "==> Clearing the CloudFront cache"
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/*" --query "Invalidation.Id" --output text
echo "==> Done: $URL"
