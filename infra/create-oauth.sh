#!/usr/bin/env bash
# Switches on the sign-in we run for other tools: connecting Claude, API keys, a person's own apps, /api/v1.
# Safe to run again. Read docs/connector.md first.
#   scripts/deploy-app-api.sh     first: the code, on both functions
#   infra/create-oauth.sh         then this
#   infra/create-oauth.sh off     takes the secret away again: every token and API key stops at once, for good
#
# What it does, each step only when it is missing:
#   1. OAUTH_SECRET, a random value, in the settings of both functions (the app API makes the tokens on the page, the
#      connector's function checks them). It is made here, never printed, and never changed once it is there:
#      another value would end every connection and every key. The older client id is copied beside it.
#   2. Three paths on app.flexmywork.com, ahead of /api/*, to the connector's function, exactly as /api/mcp has it:
#      /.well-known/oauth-*, /api/oauth/* and /api/v1/*. Not signed, `Authorization` passed on, nothing cached.
#   3. A CloudFront Function on /api/mcp, and on no other path: a request without a usable token is told where to sign in.
# It needs infra/create-connector.sh to have run. It touches no table, no role and not the user pool.
set -euo pipefail
umask 077
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
DO="${1:-on}"
case "$DO" in on|off) ;; *) echo "usage: $0 [off]" >&2; exit 2 ;; esac
MAIN=flexmywork-app-api CONNECTOR=flexmywork-app-connector VIEWER=flexmywork-connector-viewer
DIST=E2QJTY9IJ5H3JA          # app.flexmywork.com
SITE=https://app.flexmywork.com
CODE="$ROOT/infra/cf-connector-viewer.js"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "==> 1. The secret, in the settings of both functions"
for FN in "$MAIN" "$CONNECTOR"; do
  # the whole answer is kept: a function with no settings at all, or one we cannot read, stops the script
  aws lambda get-function-configuration --function-name "$FN" --query "{v: Environment.Variables, rev: RevisionId}" --output json > "$TMP/$FN.json"
done
DO="$DO" python3 - "$TMP" "$MAIN" "$CONNECTOR" <<'PY'
import json, os, secrets, sys
tmp, main, conn = sys.argv[1:]
read = {f: json.load(open(f"{tmp}/{f}.json")) for f in (main, conn)}
env = {f: read[f].get("v") or {} for f in read}
for f, need in ((main, ("DATA_ROLE_ARN",)), (conn, ("DATA_ROLE_ARN", "EDGE_SECRET", "CONNECTOR_ONLY"))):
    gone = [k for k in need if not env[f].get(k)]
    if gone: sys.exit(f"{f} has no {', '.join(gone)}: not what we expected, stopping")
have = {env[f]["OAUTH_SECRET"] for f in env if env[f].get("OAUTH_SECRET")}
if os.environ["DO"] == "off": want = {}
else:
    if len(have) > 1: sys.exit("the two functions hold different secrets. Run this with `off`, then again: every connection starts afresh")
    want = {"OAUTH_SECRET": have.pop() if have else secrets.token_urlsafe(48)}
    if env[conn].get("CONNECTOR_CLIENT"): want["CONNECTOR_CLIENT"] = env[conn]["CONNECTOR_CLIENT"]
for f in env:
    new = {k: v for k, v in env[f].items() if k != "OAUTH_SECRET"}; new.update({k: v for k, v in want.items() if k == "OAUTH_SECRET" or not new.get(k)})
    if new != env[f]: json.dump({"FunctionName": f, "RevisionId": read[f]["rev"], "Environment": {"Variables": new}}, open(f"{tmp}/{f}.new", "w"))
PY
for FN in "$MAIN" "$CONNECTOR"; do
  if [ -f "$TMP/$FN.new" ]; then
    # a file, so no value is on a command line. AWS refuses it if the settings changed since we read them.
    aws lambda update-function-configuration --cli-input-json "file://$TMP/$FN.new" --query LastModified --output text
    aws lambda wait function-updated --function-name "$FN"
  fi
  echo "    $FN: $(aws lambda get-function-configuration --function-name "$FN" --query 'keys(Environment.Variables)' --output text | tr '\t' ' ')"
done
if [ "$DO" = off ]; then echo "==> Off. No token and no key works any more. The paths were left: they say it is not switched on."; exit 0; fi

echo "==> 2. The function for a request without a token"
# true: it is there. false: AWS says it is not. Anything else (no rights, no network) stops the script.
there() { if "$@" >"$TMP/out" 2>"$TMP/err"; then return 0; elif grep -q "NoSuchFunctionExists" "$TMP/err"; then return 1; else cat "$TMP/err" >&2; exit 1; fi; }
etag() { aws cloudfront describe-function --name "$VIEWER" --query ETag --output text; }
CONFIG='Comment=Where to sign in for the Claude connector,Runtime=cloudfront-js-2.0'
if there aws cloudfront get-function --name "$VIEWER" --stage LIVE "$TMP/live.js" && cmp -s "$TMP/live.js" "$CODE"; then
  echo "    already there"
else
  if there aws cloudfront describe-function --name "$VIEWER"; then
    aws cloudfront update-function --name "$VIEWER" --if-match "$(etag)" --function-config "$CONFIG" --function-code "fileb://$CODE" >/dev/null
  else
    aws cloudfront create-function --name "$VIEWER" --function-config "$CONFIG" --function-code "fileb://$CODE" >/dev/null
  fi
  aws cloudfront publish-function --name "$VIEWER" --if-match "$(etag)" --query FunctionSummary.Status --output text
fi
ARN=$(aws cloudfront describe-function --name "$VIEWER" --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text)

echo "==> 3. The paths on app.flexmywork.com"
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
python3 - "$TMP/dist.json" "$TMP/new.json" "$ARN" <<'PY'
import copy, json, sys
c = json.load(open(sys.argv[1]))["DistributionConfig"]; arn = sys.argv[3]; name = arn.split("/")[-1]
before = json.dumps(c, sort_keys=True); items = c["CacheBehaviors"]["Items"]
at = lambda path: next((i for i, b in enumerate(items) if b["PathPattern"] == path), None)
if at("/api/mcp") is None or at("/api/*") is None or items[at("/api/mcp")]["TargetOriginId"] != "lambda-app-connector": sys.exit("/api/mcp has no path of its own: run infra/create-connector.sh first")
mcp = items[at("/api/mcp")]
on = [i for i in mcp.get("FunctionAssociations", {}).get("Items", []) if i["FunctionARN"].split("/")[-1] != name]
if any(i["EventType"] == "viewer-request" for i in on): sys.exit("another function is already on /api/mcp: stopping")
like = copy.deepcopy(mcp); like["FunctionAssociations"] = {"Quantity": 0}
mcp["FunctionAssociations"] = {"Quantity": len(on) + 1, "Items": on + [{"FunctionARN": arn, "EventType": "viewer-request"}]}
for path in ("/.well-known/oauth-*", "/api/oauth/*", "/api/v1/*"):
    i = at(path)
    if i is None: items.insert(at("/api/*"), {**copy.deepcopy(like), "PathPattern": path})   # CloudFront takes the first path that matches
    elif i > at("/api/*") or items[i]["TargetOriginId"] != "lambda-app-connector": sys.exit(f"{path} is there, but not as it should be: stopping")
c["CacheBehaviors"]["Quantity"] = len(items)
# the order in which AWS lists the two halves of an association means nothing
json.dump(c, open(sys.argv[2], "w")); open(sys.argv[2] + ".changed", "w").write("0" if json.dumps(c, sort_keys=True) == before else "1")
print("    " + "  ".join(b["PathPattern"] for b in items))
PY
if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
  echo "    waiting for CloudFront (a few minutes)"
  aws cloudfront wait distribution-deployed --id "$DIST"
else
  echo "    already there"
fi

echo "==> From outside"
say() { printf '    %-22s %s\n' "$1" "$2"; }
code() { curl -sS -o /dev/null -w '%{http_code}' "$@" || true; }
say "who signs people in" "$(curl -sS "$SITE/.well-known/oauth-protected-resource/api/mcp" | head -c 160)"
say "the sign-in" "$(code "$SITE/.well-known/oauth-authorization-server") (200 is right)"
say "with no token" "$(curl -sS -o /dev/null -D - -X POST -H 'content-type: application/json' -d '{}' "$SITE/api/mcp" | tr -d '\r' | grep -i '^HTTP\|^www-authenticate' | tr '\n' ' ')"
say "registering" "$(code -X POST -H 'content-type: application/json' -d '{"client_name":"Check","redirect_uris":["http://127.0.0.1/callback"]}' "$SITE/api/oauth/register") (201 is right)"
say "a made-up code" "$(curl -sS -X POST -d 'grant_type=authorization_code&code=x&code_verifier=x&client_id=x' "$SITE/api/oauth/token" | head -c 120) (invalid_grant is right)"
say "REST, no key" "$(code "$SITE/api/v1/me") (401 is right)"
say "REST, described" "$(code "$SITE/api/v1/openapi.json") (200 is right)"
echo "==> Done. Now connect once from Claude: $SITE/connect"
