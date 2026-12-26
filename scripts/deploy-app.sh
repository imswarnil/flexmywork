#!/usr/bin/env bash
# Publish the app's web build to app.flexmywork.com. By hand, from your own machine.
# Live mode by default: sign-in, then the profile and work log saved through the app API. EXPO_PUBLIC_MODE=preview
# shows the designed screens on made-up sample data instead. The files are public like any website; they hold no data.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
BUCKET="flexmywork-app-$(aws sts get-caller-identity --query Account --output text)" DIST_ID=E2QJTY9IJ5H3JA
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT

echo "==> Building"
(cd "$ROOT/apps/app" && pnpm exec tsc --noEmit && EXPO_PUBLIC_MODE="${EXPO_PUBLIC_MODE:-live}" pnpm exec expo export --platform web --output-dir "$OUT/site" >/dev/null)
cd "$OUT/site"
# Icon fonts are exported under a folder named after the package, with "+" in it. S3 reads "+" in an
# address as a space, so those files would never load: give every such folder a plain name and point the
# built files at it.
python3 - <<'PY'
import os, re
moves = {}
for root, dirs, _ in os.walk("assets", topdown=False):
    for d in dirs:
        if "+" in d:
            plain = re.sub(r"[^A-Za-z0-9._-]", "_", d)
            os.rename(os.path.join(root, d), os.path.join(root, plain)); moves[d] = plain
if moves:
    for root, _, files in os.walk("."):
        for f in files:
            if f.endswith((".js", ".html", ".css", ".json")):
                path = os.path.join(root, f); text = open(path, encoding="utf-8").read(); new = text
                for old, plain in sorted(moves.items(), key=lambda m: -len(m[0])): new = new.replace(old, plain)
                if new != text: open(path, "w", encoding="utf-8").write(new)
PY
# the host serves a folder's index.html for /log, so each page also becomes log/index.html
for f in *.html; do n="${f%.html}"; case "$n" in index|+not-found|_sitemap) ;; *) mkdir -p "$n" && cp "$f" "$n/index.html" ;; esac; done
cp "+not-found.html" 404.html; rm -f _sitemap.html
printf 'User-agent: *\nDisallow: /\n' > robots.txt

echo "==> Uploading to s3://$BUCKET"
# the files of the public page (p/) keep their names when they change, so they are asked for again like the pages
aws s3 sync . "s3://$BUCKET" --delete --exclude "*.html" --exclude "robots.txt" --exclude "p/*" --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync . "s3://$BUCKET" --delete --exclude "*" --include "*.html" --include "robots.txt" --include "p/*" --cache-control "public,max-age=0,must-revalidate" --only-show-errors
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" --query Invalidation.Status --output text
echo "==> Done: https://app.flexmywork.com"
