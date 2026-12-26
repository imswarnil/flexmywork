#!/usr/bin/env bash
# Makes the Claude connector connect with nothing but its address: no client id to paste.
# NOT RUN YET. Safe to run again. Read docs/connector.md first.
#
#   infra/connector-easy.sh            look only: what is there, and what would change
#   infra/connector-easy.sh apply      change it
#   infra/connector-easy.sh undo       take it back (pasting the client id goes on working)
#
# Publish the code first (scripts/deploy-app-api.sh): it is what accepts the tokens Claude then brings.
#
# What it sets up, each step only when it is missing:
#   1. A look for the connector's sign-in page. Without one the user pool answers "Login pages unavailable",
#      so nobody could sign in from Claude at all. The app's own look is copied.
#   2. The connector's address as a name tokens can be made for (a resource server). Claude always asks for a
#      token in that name, and the user pool refuses names it does not know.
#   3. A policy in the user pool that knows Claude: exactly two client documents, published by Anthropic, one
#      for Claude and one for Claude Code. The pool reads from them where people may be sent back to. Any other
#      client is refused. Nobody can sign up or register anything through this.
#   4. A CloudFront Function on /api/mcp, and on no other path: a request with no token is told where to sign in.
#
# It changes no sign-in client: the settings of `claude-connector` are read and shown, and checked, but never
# written (the user pool would reset whatever a write leaves out).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
DO="${1:-show}"
case "$DO" in show|apply|undo) ;; *) echo "usage: $0 [apply | undo]" >&2; exit 2 ;; esac
DIST=E2QJTY9IJ5H3JA                          # app.flexmywork.com
RESOURCE=https://app.flexmywork.com/api/mcp
CLAUDE=https://claude.ai/oauth/mcp-oauth-client-metadata
CLAUDE_CODE=https://claude.ai/oauth/claude-code-client-metadata
POLICY=flexmywork-claude FUNCTION=flexmywork-connector-viewer CLIENT_NAME=claude-connector
CODE="$ROOT/infra/cf-connector-viewer.js"
POOL=$(sed -n 's/.*POOL_ID || "\([^"]*\)".*/\1/p' "$ROOT/services/api/src/token.mjs")
APP=$(sed -n 's/.*APP_CLIENT[^"]*"\([a-z0-9]*\)".*/\1/p' "$ROOT/services/api/src/token.mjs" | head -1)   # identifiers, not secrets
[ -n "$POOL" ] && [ -n "$APP" ] || { echo "could not read the user pool and the app's client from services/api/src/token.mjs" >&2; exit 1; }
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pool() { local what="$1"; shift; aws cognito-idp "$what" --user-pool-id "$POOL" "$@"; }
# true: it is there. false: AWS says it is not. Anything else (no rights, no network) stops the script.
there() { if "$@" >"$TMP/out" 2>"$TMP/err"; then return 0; elif grep -q "ResourceNotFound\|NoSuchFunctionExists" "$TMP/err"; then return 1; else cat "$TMP/err" >&2; exit 1; fi; }
say() { printf '    %-16s %s\n' "$1" "$2"; }

aws cognito-idp list-cimd-policies --generate-cli-skeleton >/dev/null 2>&1 || {
  echo "This AWS command line ($(aws --version 2>&1 | cut -d' ' -f1)) is too old to know client documents. It needs 2.41.2 or newer: brew upgrade awscli" >&2; exit 1; }

echo "==> The user pool"
pool describe-user-pool --query UserPool --output json > "$TMP/pool.json"
python3 - "$TMP/pool.json" <<'PY'
import json, sys
p = json.load(open(sys.argv[1]))
print("    kind            ", p.get("UserPoolTier")); print("    sign-up closed  ", p.get("AdminCreateUserConfig", {}).get("AllowAdminCreateUserOnly"))
if p.get("UserPoolTier") not in ("ESSENTIALS", "PLUS"): sys.exit("client documents need the Essentials or Plus kind of user pool: stopping")
if not p.get("AdminCreateUserConfig", {}).get("AllowAdminCreateUserOnly"): sys.exit("sign-up is open on this pool, which is not how we run it: stopping")
PY
DOMAIN=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("Domain") or "")' "$TMP/pool.json")
LOGIN=$(aws cognito-idp describe-user-pool-domain --domain "$DOMAIN" --query DomainDescription.ManagedLoginVersion --output text)
say "sign-in pages" "$DOMAIN, version $LOGIN"
[ "$LOGIN" = 2 ] || { echo "tokens in a server's name need the new sign-in pages (version 2): stopping" >&2; exit 1; }

echo "==> The sign-in client $CLIENT_NAME (read only)"
CLIENT=$(pool list-user-pool-clients --max-results 60 --query "UserPoolClients[?ClientName=='$CLIENT_NAME'].ClientId | [0]" --output text)
[ -n "$CLIENT" ] && [ "$CLIENT" != None ] || { echo "it is not there: run infra/create-connector.sh first" >&2; exit 1; }
pool describe-user-pool-client --client-id "$CLIENT" --query UserPoolClient --output json > "$TMP/client.json"
python3 - "$TMP/client.json" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
if c.pop("ClientSecret", None): sys.exit("this client has a secret, and it must be a public one: stopping")
for k in ("ClientId", "CallbackURLs", "AllowedOAuthFlows", "AllowedOAuthScopes", "ExplicitAuthFlows", "SupportedIdentityProviders", "AccessTokenValidity", "RefreshTokenValidity"): print(f"    {k:<26} {c.get(k)}")
if c.get("AllowedOAuthFlows") != ["code"]: sys.exit("only the code flow belongs here: stopping")
if sorted(c.get("AllowedOAuthScopes", [])) != ["openid"]: sys.exit("only the scope openid belongs here: stopping")
PY

look() {   # sets HAS_LOOK, HAS_NAME, POLICY_ID, POLICY_OK, HAS_FN, ON_PATH and prints them
  HAS_LOOK=no; there pool describe-managed-login-branding-by-client --client-id "$CLIENT" && HAS_LOOK=yes
  HAS_NAME=no; there pool describe-resource-server --identifier "$RESOURCE" && HAS_NAME=yes
  POLICY_ID=$(pool list-cimd-policies --output json | python3 -c 'import json,sys;print(next((p["CIMDPolicyId"] for p in json.load(sys.stdin).get("CIMDPolicies",[]) if p["PolicyName"]==sys.argv[1]),""))' "$POLICY")
  POLICY_OK=no
  if [ -n "$POLICY_ID" ]; then
    pool describe-cimd-policy --cimd-policy-id "$POLICY_ID" --output json > "$TMP/policy.json"
    POLICY_OK=$(python3 - "$TMP/policy.json" "$CLIENT" "$CLAUDE" "$CLAUDE_CODE" <<'PY'
import json, sys
p = json.load(open(sys.argv[1])); p = p.get("CIMDPolicy", p)
print("yes" if p.get("ClientId") == sys.argv[2] and sorted(p.get("URLPatterns", [])) == sorted(sys.argv[3:]) else "no")
PY
)
  fi
  HAS_FN=no; there aws cloudfront describe-function --name "$FUNCTION" --stage LIVE && HAS_FN=yes
  if [ "$HAS_FN" = yes ]; then aws cloudfront get-function --name "$FUNCTION" --stage LIVE "$TMP/live.js" >/dev/null; cmp -s "$TMP/live.js" "$CODE" || HAS_FN="another version"; fi
  aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
  ON_PATH=$(python3 - "$TMP/dist.json" <<'PY'
import json, sys
b = [x for x in json.load(open(sys.argv[1]))["DistributionConfig"].get("CacheBehaviors", {}).get("Items", []) if x["PathPattern"] == "/api/mcp"]
if len(b) != 1: sys.exit("/api/mcp has no path of its own: run infra/create-connector.sh first")
print(", ".join(f'{i["EventType"]} {i["FunctionARN"].split("/")[-1]}' for i in b[0].get("FunctionAssociations", {}).get("Items", [])) or "none")
PY
)
  say "1 page look" "$HAS_LOOK"; say "2 own name" "$HAS_NAME"; say "3 knows Claude" "$([ -n "$POLICY_ID" ] && echo "policy there, as it should be: $POLICY_OK" || echo no)"
  say "4 function" "$HAS_FN"; say "  on /api/mcp" "$ON_PATH"
}
# Puts the function on /api/mcp, or takes it off, and changes nothing else. AWS refuses if someone saved in between.
path() {
  python3 - "$TMP/dist.json" "$TMP/new.json" "$1" "$FUNCTION" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))["DistributionConfig"]; arn, name = sys.argv[3], sys.argv[4]
for b in c["CacheBehaviors"]["Items"]:
    if b["PathPattern"] != "/api/mcp": continue
    items = [i for i in b.get("FunctionAssociations", {}).get("Items", []) if i["FunctionARN"].split("/")[-1] != name]
    if arn and any(i["EventType"] == "viewer-request" for i in items): sys.exit("another function is already on /api/mcp: stopping")
    if arn: items.append({"EventType": "viewer-request", "FunctionARN": arn})
    b["FunctionAssociations"] = {"Quantity": len(items), **({"Items": items} if items else {})}
json.dump(c, open(sys.argv[2], "w"))
PY
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
}
etag() { aws cloudfront describe-function --name "$FUNCTION" ${1:+--stage "$1"} --query ETag --output text; }

echo "==> Now"
look

if [ "$DO" = show ]; then echo "==> Nothing was changed. To change it: $0 apply"; exit 0; fi

if [ "$DO" = undo ]; then
  if [ -n "$POLICY_ID" ]; then echo "==> Forgetting Claude's client documents"; pool delete-cimd-policy --cimd-policy-id "$POLICY_ID"; fi
  if [ "$HAS_NAME" = yes ]; then echo "==> Taking away the connector's name"; pool delete-resource-server --identifier "$RESOURCE"; fi
  if [[ "$ON_PATH" == *"$FUNCTION"* ]]; then echo "==> Taking the function off /api/mcp (a few minutes)"; path ""; aws cloudfront wait distribution-deployed --id "$DIST"; fi
  if [ "$HAS_FN" != no ]; then aws cloudfront delete-function --name "$FUNCTION" --if-match "$(etag)"; fi
  echo "==> After"; look
  echo "==> Done. The look of the sign-in page was left: connecting with a pasted client id needs it."
  echo "    People already connected may have to connect again. The code may stay as it is: with the policy gone no such token is made."
  exit 0
fi

if [ "$HAS_LOOK" = no ]; then
  echo "==> 1. The sign-in page's look, copied from the app's"
  pool describe-managed-login-branding-by-client --client-id "$APP" --query ManagedLoginBranding --output json > "$TMP/look.json"
  python3 - "$TMP/look.json" "$TMP/make.json" "$POOL" "$CLIENT" <<'PY'
import json, sys
b = json.load(open(sys.argv[1])); out = {"UserPoolId": sys.argv[3], "ClientId": sys.argv[4]}
if b.get("UseCognitoProvidedValues"): out["UseCognitoProvidedValues"] = True
else: out.update({k: b[k] for k in ("Settings", "Assets") if b.get(k)})
json.dump(out, open(sys.argv[2], "w"))
PY
  aws cognito-idp create-managed-login-branding --cli-input-json "file://$TMP/make.json" --query ManagedLoginBranding.ManagedLoginBrandingId --output text
fi
if [ "$HAS_NAME" = no ]; then
  echo "==> 2. The connector's own name"
  pool create-resource-server --identifier "$RESOURCE" --name "Flexmywork connector" --query ResourceServer.Identifier --output text
fi
if [ -z "$POLICY_ID" ]; then
  echo "==> 3. Claude's two client documents"
  pool create-cimd-policy --client-id "$CLIENT" --policy-name "$POLICY" --url-patterns "$CLAUDE" "$CLAUDE_CODE" --query CIMDPolicy.CIMDPolicyId --output text
elif [ "$POLICY_OK" = no ]; then
  echo "==> 3. Claude's two client documents: putting the policy right"
  pool update-cimd-policy --cimd-policy-id "$POLICY_ID" --client-id "$CLIENT" --policy-name "$POLICY" --url-patterns "$CLAUDE" "$CLAUDE_CODE" >/dev/null
fi
if [ "$HAS_FN" != yes ]; then
  echo "==> 4. The function"
  if [ "$HAS_FN" = no ] && ! there aws cloudfront describe-function --name "$FUNCTION"; then
    aws cloudfront create-function --name "$FUNCTION" --function-config Comment="Where to sign in for the Claude connector",Runtime=cloudfront-js-2.0 --function-code "fileb://$CODE" >/dev/null
  else
    aws cloudfront update-function --name "$FUNCTION" --if-match "$(etag)" --function-config Comment="Where to sign in for the Claude connector",Runtime=cloudfront-js-2.0 --function-code "fileb://$CODE" >/dev/null
  fi
  aws cloudfront publish-function --name "$FUNCTION" --if-match "$(etag)" --query FunctionSummary.Status --output text
fi
if [[ "$ON_PATH" != *"$FUNCTION"* ]]; then
  echo "    putting it on /api/mcp (a few minutes)"
  path "$(aws cloudfront describe-function --name "$FUNCTION" --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text)"
  aws cloudfront wait distribution-deployed --id "$DIST"
fi

echo "==> After"
look
# The user pool reads the documents in its own time. It is asked again for one it has not read yet.
for TRY in 1 2 3 4 5 6; do
  pool list-client-metadata-urls --cimd-policy-id "$POLICY_ID" --output json > "$TMP/urls.json"
  LEFT=$(python3 -c 'import json,sys;have={u["URL"] for u in json.load(open(sys.argv[1])).get("ClientMetadataURLs",[]) if u.get("CachedDate")};print(" ".join(u for u in sys.argv[2:] if u not in have))' "$TMP/urls.json" "$CLAUDE" "$CLAUDE_CODE")
  [ -z "$LEFT" ] && break
  [ "$TRY" = 3 ] && for URL in $LEFT; do pool update-client-metadata-url-state --cimd-policy-id "$POLICY_ID" --url "$URL" --action REFRESH || true; done
  sleep 10
done
say "documents read" "$([ -z "$LEFT" ] && echo both || echo "still waiting for: $LEFT (run this again in a few minutes)")"

echo "==> From outside"
say "the pool says" "$(curl -fsS "https://cognito-idp.$AWS_REGION.amazonaws.com/$POOL/.well-known/openid-configuration" | python3 -c 'import json,sys;d=json.load(sys.stdin);print("client documents:", d.get("client_id_metadata_document_supported"), " without a secret:", "none" in d.get("token_endpoint_auth_methods_supported",[]))')"
say "with no token" "$(curl -sS -o /dev/null -D - -X POST -H 'content-type: application/json' -d '{}' "$RESOURCE" | tr -d '\r' | grep -i '^HTTP\|^www-authenticate' | tr '\n' ' ')"
for WHO in "$CLIENT" "$CLAUDE"; do
  URL="https://$DOMAIN.auth.$AWS_REGION.amazoncognito.com/oauth2/authorize"
  say "sign-in page" "$(curl -sSL -G -o /dev/null -w '%{http_code}' "$URL" --data-urlencode "client_id=$WHO" --data-urlencode "redirect_uri=https://claude.ai/api/mcp/auth_callback" --data-urlencode "resource=$RESOURCE" \
    -d response_type=code -d scope=openid -d state=check -d code_challenge=E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbVGJSstw-cM -d code_challenge_method=S256) for $WHO (200 is right)"
done
echo "==> Done. Now connect once from Claude: https://app.flexmywork.com/connect"
