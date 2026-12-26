#!/usr/bin/env bash
# Publishes the CloudFront function flexmywork-rewrite: infra/cf-rewrite.js with the site's own names filled in.
#   infra/publish-rewrite.sh           shows the difference with what is live, changes nothing
#   infra/publish-rewrite.sh apply     tries it in AWS, then makes it live
#   infra/publish-rewrite.sh undo <file that apply saved>
# ONE function serves all four addresses (the site, staging, the app and the console), so `apply` changes them all at
# once. Before the first `apply` the live site must already have the page (/p/index.html) and its data
# (infra/create-public-pages.sh), because the older addresses are sent to the new ones from that moment.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
NAME=flexmywork-rewrite DO="${1:-show}"
case "$DO" in show|apply) ;; undo) [ -f "${2:-}" ] || { echo "give the file that apply saved" >&2; exit 2; } ;; *) echo "usage: $0 [apply | undo <file>]" >&2; exit 2 ;; esac
TMP="$(mktemp -d)"; trap 'rm -f "$TMP"/new.js "$TMP"/keys*.json "$TMP"/event.json' EXIT
if [ "$DO" = undo ]; then cp "$2" "$TMP/new.js"; else node "$ROOT/infra/build-rewrite.mjs" > "$TMP/new.js"; fi
aws cloudfront get-function --name "$NAME" --stage LIVE "$TMP/before.js" >/dev/null
echo "==> Lines with - go, lines with + come:"
diff -U1 "$TMP/before.js" "$TMP/new.js" && { echo "no difference"; exit 0; }

if [ "$DO" != undo ]; then
  # a name of ours that somebody already has as their handle would take their page away
  node "$ROOT/infra/build-rewrite.mjs" names | split -l 100 - "$TMP/keys-"
  for f in "$TMP"/keys-*; do
    python3 -c 'import json,sys; print(json.dumps({"flexmywork-app": {"Keys": [{"pk": {"S": "HANDLE#" + n.strip()}, "sk": {"S": "SITE"}} for n in open(sys.argv[1])], "ProjectionExpression": "pk"}}))' "$f" > "$f.json"; rm "$f"
    HELD=$(aws dynamodb batch-get-item --request-items "file://$f.json" --query 'Responses."flexmywork-app"[].pk.S' --output text)
    [ -z "$HELD" ] || { echo "somebody already has this as their handle: $HELD. Choose another name for the page, or ask them first. Nothing was changed." >&2; exit 1; }
  done
  if [ "$DO" = show ]; then echo "==> Nothing was changed. To do it: $0 apply"; exit 0; fi
  for url in "https://flexmywork.com/p/index.html" "https://flexmywork.com/p/p.js"; do
    [ "$(curl -s -o /dev/null -w '%{http_code}' "$url")" = 200 ] || { echo "$url is not there yet: publish the site first. Nothing was changed." >&2; exit 1; }
  done
  [ "$(curl -s "https://flexmywork.com/api/public?handle=x")" = '{"ok":false,"error":"There is no page here."}' ] || { echo "flexmywork.com/api/public does not answer yet: run infra/create-public-pages.sh production first. Nothing was changed." >&2; exit 1; }
fi

CFG='{"Comment":"One address, folders, and the public pages","Runtime":"cloudfront-js-2.0"}'
TAG=$(aws cloudfront describe-function --name "$NAME" --stage DEVELOPMENT --query ETag --output text)
TAG=$(aws cloudfront update-function --name "$NAME" --if-match "$TAG" --function-config "$CFG" --function-code "fileb://$TMP/new.js" --query ETag --output text)
if [ "$DO" = apply ]; then
  echo "==> Trying it in AWS"
  n=0
  while node "$ROOT/infra/rewrite-cases.mjs" "$n" > "$TMP/event.json"; [ -s "$TMP/event.json" ]; do
    aws cloudfront test-function --name "$NAME" --if-match "$TAG" --stage DEVELOPMENT --event-object "fileb://$TMP/event.json" --query TestResult.FunctionOutput --output text | node "$ROOT/infra/rewrite-cases.mjs" "$n" check \
      || { echo "not published: the live function is as it was" >&2; exit 1; }
    n=$((n + 1))
  done
  echo "$n addresses, all right"
fi
aws cloudfront publish-function --name "$NAME" --if-match "$TAG" --query FunctionSummary.FunctionMetadata.Stage --output text
echo "==> Live in a minute or so. To undo: $0 undo $TMP/before.js"
