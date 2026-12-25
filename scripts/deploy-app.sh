#!/usr/bin/env bash
# Publish the app's web build to app.flexmywork.com. By hand, from your own machine.
# Today it is the designed screens on sample data, behind sign-in (EXPO_PUBLIC_MODE=preview):
# nothing a person types is saved. The files are public like any website; they hold no data.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
BUCKET="flexmywork-app-$(aws sts get-caller-identity --query Account --output text)" DIST_ID=E2QJTY9IJ5H3JA
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT

echo "==> Building"
(cd "$ROOT/apps/app" && pnpm exec tsc --noEmit && EXPO_PUBLIC_MODE="${EXPO_PUBLIC_MODE:-preview}" pnpm exec expo export --platform web --output-dir "$OUT/site" >/dev/null)
cd "$OUT/site"
# the host serves a folder's index.html for /log, so each page also becomes log/index.html
for f in *.html; do n="${f%.html}"; case "$n" in index|+not-found|_sitemap) ;; *) mkdir -p "$n" && cp "$f" "$n/index.html" ;; esac; done
cp "+not-found.html" 404.html; rm -f _sitemap.html
printf 'User-agent: *\nDisallow: /\n' > robots.txt

echo "==> Uploading to s3://$BUCKET"
aws s3 sync . "s3://$BUCKET" --delete --exclude "*.html" --exclude "robots.txt" --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync . "s3://$BUCKET" --delete --exclude "*" --include "*.html" --include "robots.txt" --cache-control "public,max-age=0,must-revalidate" --only-show-errors
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" --query Invalidation.Status --output text
echo "==> Done: https://app.flexmywork.com"
