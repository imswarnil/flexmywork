#!/usr/bin/env bash
# Publish the app's web build.
#   scripts/deploy-app.sh             app.flexmywork.com, by hand from your own machine. The pipeline cannot
#   scripts/deploy-app.sh staging     staging-app.flexmywork.com. A push to the branch `staging` does this by itself
# How each is built (live, or on the made-up person) is in infra/environments.sh; EXPO_PUBLIC_MODE overrides it.
# The files are public like any website; they hold no data.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_NAME="${1:-production}"
source "$ROOT/infra/environments.sh" "$ENV_NAME"
if [ -z "${CI:-}" ]; then export AWS_PROFILE="${AWS_PROFILE:-flexmywork}"; fi
export AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION" AWS_PAGER=""
export EXPO_PUBLIC_MODE="${EXPO_PUBLIC_MODE:-$APP_MODE}" EXPO_PUBLIC_CLIENT_ID="$APP_CLIENT"
TO="s3://$APP_BUCKET$APP_FOLDER"
OUT="$(mktemp -d)"; trap 'rm -rf "$OUT"' EXIT

echo "==> Building for $ENV_NAME, mode $EXPO_PUBLIC_MODE"
(cd "$ROOT/apps/app" && pnpm exec tsc --noEmit && pnpm exec expo export --platform web --output-dir "$OUT/site" >/dev/null)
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
# The browser extension, to add by hand until it is in the Chrome Web Store (flexmywork.com/extension says how)
EXT="$(mktemp -d)"; OUT="$EXT/out" "$ROOT/scripts/pack-extension.sh" >/dev/null; cp "$EXT/out/flexmywork-apply.zip" .
# The app's pages are private, so no search engine should list them. A crawler must be able to read a page to see that it says so:
# (The two links beside it let a person put the app on their home screen: public/manifest.json. An app/+html.tsx drops the scripts.)
# with "Disallow: /" the bare address can still be listed. Assistants find llms.txt and the description of the API. Staging stays shut.
for f in $(find . -name '*.html' ! -path './p/*'); do python3 - "$f" <<'PY'
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
if '<head>' not in s: sys.exit(f"{p} has no head")
open(p, "w", encoding="utf-8").write(s.replace('<head>', '<head><meta name="robots" content="noindex,follow"><link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/icons/192.png">', 1))
PY
done
if [ "$APP_URL" = "https://app.flexmywork.com" ]; then
  printf '%s\n' '# The app. Its pages are private and say noindex. What it is and how to connect: https://app.flexmywork.com/llms.txt' 'User-agent: *' 'Allow: /' 'Allow: /api/v1/openapi.json' 'Disallow: /api/' 'Disallow: /authorize' > robots.txt
else printf 'User-agent: *\nDisallow: /\n' > robots.txt; fi

echo "==> Uploading to $TO"
# the files of the public page (p/) and the two lists to pick from keep their names when they change, so they are asked for again like the pages
aws s3 sync . "$TO" --delete --exclude "*.html" --exclude "robots.txt" --exclude "llms.txt" --exclude "manifest.json" --exclude "flexmywork-apply.zip" --exclude "companies.json" --exclude "places.json" --exclude "p/*" --cache-control "public,max-age=31536000,immutable" --only-show-errors
aws s3 sync . "$TO" --delete --exclude "*" --include "*.html" --include "robots.txt" --include "llms.txt" --include "manifest.json" --include "flexmywork-apply.zip" --include "companies.json" --include "places.json" --include "p/*" --cache-control "public,max-age=0,must-revalidate" --only-show-errors
# on staging there is nothing to clear: pages are asked for again each time, and the other files never change under one name
[ -z "$APP_DISTRIBUTION" ] || aws cloudfront create-invalidation --distribution-id "$APP_DISTRIBUTION" --paths "/*" --query Invalidation.Status --output text
echo "==> Done: $APP_URL"
