#!/usr/bin/env bash
# The Claude connector's way in. It has been run once; docs/connector.md says how it all fits. Safe to run again.
# infra/connector-easy.sh comes after it: that is what lets a person connect with only the address.
#   AWS_PROFILE=<administrator profile> infra/create-connector.sh
# Run infra/create-app-api.sh before it (that writes what the function's role may do).
#
# Why it is needed. Everything under app.flexmywork.com/api/* reaches the app API through an origin
# that CloudFront signs (origin access control). Signing does two things a connector cannot live with:
# it replaces the `Authorization` header, and it needs the SHA-256 of the body in a header Claude does
# not send. A CloudFront Function cannot fix the second (it never sees the body). So the connector gets
# its own way in, and nothing else changes:
#   1. a sign-in client for it in the user pool (no secret; code flow with PKCE; Claude's return address);
#   2. a second function, flexmywork-app-connector: the SAME code and role as flexmywork-app-api, set to
#      serve the connector only (CONNECTOR_ONLY). Its address is not signed, so it is not secret, but it
#      answers only requests carrying a header only CloudFront knows (EDGE_SECRET), and every call must
#      still carry a token from the user pool made for the connector's client;
#   3. on app.flexmywork.com, ahead of /api/*: `/api/mcp` and `/.well-known/oauth-protected-resource*`
#      go to that function, with `Authorization` passed through as the visitor sent it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-app-connector MAIN=flexmywork-app-api ROLE=flexmywork-app-api-role CLIENT_NAME=claude-connector
DIST=E2QJTY9IJ5H3JA          # app.flexmywork.com
POOL=$(sed -n 's/.*POOL_ID || "\([^"]*\)".*/\1/p' "$ROOT/services/api/src/token.mjs")   # an identifier, not a secret
[ -n "$POOL" ] || { echo "could not read the user pool id" >&2; exit 1; }
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "==> Sign-in client for the connector"
CLIENT=$(aws cognito-idp list-user-pool-clients --user-pool-id "$POOL" --max-results 60 --query "UserPoolClients[?ClientName=='$CLIENT_NAME'].ClientId | [0]" --output text)
if [ -z "$CLIENT" ] || [ "$CLIENT" = None ]; then
  # Claude sends people back to one of these two addresses. No secret: Claude proves itself with PKCE.
  CLIENT=$(aws cognito-idp create-user-pool-client --user-pool-id "$POOL" --client-name "$CLIENT_NAME" --no-generate-secret \
    --allowed-o-auth-flows-user-pool-client --allowed-o-auth-flows code --allowed-o-auth-scopes openid \
    --supported-identity-providers COGNITO --prevent-user-existence-errors ENABLED --enable-token-revocation \
    --callback-urls "https://claude.ai/api/mcp/auth_callback" "https://claude.com/api/mcp/auth_callback" \
    --explicit-auth-flows ALLOW_USER_SRP_AUTH ALLOW_REFRESH_TOKEN_AUTH \
    --token-validity-units AccessToken=minutes,IdToken=minutes,RefreshToken=days \
    --access-token-validity 60 --id-token-validity 60 --refresh-token-validity 30 \
    --query UserPoolClient.ClientId --output text)
fi
echo "    client id: $CLIENT"

echo "==> Function"
(cd "$ROOT/services" && zip -q "$TMP/app.zip" app/index.mjs app/src/*.mjs app/src/mcp/*.mjs api/src/token.mjs api/src/gif.mjs api/src/giphy.mjs api/src/signals.mjs api/src/captcha.mjs)
if ! aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then
  aws logs create-log-group --log-group-name "/aws/lambda/$FN" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 30
  aws lambda create-function --function-name "$FN" --runtime nodejs24.x --architectures arm64 --handler app/index.handler \
    --role "arn:aws:iam::$ACCOUNT:role/$ROLE" --timeout 20 --memory-size 512 --zip-file "fileb://$TMP/app.zip" --query FunctionArn --output text
  aws lambda wait function-active --function-name "$FN"
fi
# Its settings: the main function's (the table, the data role, where embeddings are made), then its own.
# The header value CloudFront will send is made here once and kept; it is never printed.
aws lambda get-function-configuration --function-name "$MAIN" --query "Environment.Variables" --output json > "$TMP/main.json"
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json > "$TMP/own.json"
CLIENT="$CLIENT" python3 - "$TMP/main.json" "$TMP/own.json" "$TMP/env.json" "$TMP/edge" <<'PY'
import json, os, secrets, sys
main = json.load(open(sys.argv[1])) or {}; own = json.load(open(sys.argv[2])) or {}
v = {k: main[k] for k in ("TABLE_NAME", "DATA_ROLE_ARN", "EMBED_MODEL", "EMBED_REGION", "PLAN_LIMITS", "BILLING_ENVIRONMENT") if k in main}
v.update(CONNECTOR_ONLY="1", CONNECTOR_CLIENT=os.environ["CLIENT"], EDGE_SECRET=own.get("EDGE_SECRET") or secrets.token_urlsafe(32))
json.dump({"Variables": v}, open(sys.argv[3], "w")); open(sys.argv[4], "w").write(v["EDGE_SECRET"])
PY
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
aws lambda wait function-updated --function-name "$FN"

echo "==> Address"
aws lambda get-function-url-config --function-name "$FN" >/dev/null 2>&1 || aws lambda create-function-url-config --function-name "$FN" --auth-type NONE >/dev/null
HOST=$(aws lambda get-function-url-config --function-name "$FN" --query FunctionUrl --output text | sed -e 's|https://||' -e 's|/$||')
# both statements are needed for an address anyone can reach; a second run finds them there and carries on
aws lambda add-permission --function-name "$FN" --statement-id FunctionURLAllowPublicAccess --action lambda:InvokeFunctionUrl --principal "*" --function-url-auth-type NONE >/dev/null 2>&1 || true
aws lambda add-permission --function-name "$FN" --statement-id FunctionURLInvokeAllowPublicAccess --action lambda:InvokeFunction --principal "*" --invoked-via-function-url >/dev/null 2>&1 || true

echo "==> /api/mcp and /.well-known/oauth-protected-resource* on app.flexmywork.com"
aws cloudfront get-distribution-config --id "$DIST" > "$TMP/dist.json"
HOST="$HOST" python3 - "$TMP/dist.json" "$TMP/new.json" "$TMP/edge" <<'PY'
import json, os, sys
d = json.load(open(sys.argv[1])); c = d["DistributionConfig"]; edge = open(sys.argv[3]).read()
before = json.dumps(c, sort_keys=True)
origin = {"Id": "lambda-app-connector", "DomainName": os.environ["HOST"], "OriginPath": "",
    "CustomHeaders": {"Quantity": 1, "Items": [{"HeaderName": "x-fmw-edge", "HeaderValue": edge}]},
    "CustomOriginConfig": {"HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only", "OriginSslProtocols": {"Quantity": 1, "Items": ["TLSv1.2"]}, "OriginReadTimeout": 30, "OriginKeepaliveTimeout": 5},
    "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": ""}   # not signed: Authorization passes through
c["Origins"]["Items"] = [o for o in c["Origins"]["Items"] if o["Id"] != origin["Id"]] + [origin]
c["Origins"]["Quantity"] = len(c["Origins"]["Items"])
b = c.setdefault("CacheBehaviors", {"Quantity": 0}); b.setdefault("Items", [])
for n, path in enumerate(["/api/mcp", "/.well-known/oauth-protected-resource*"]):
    if any(x["PathPattern"] == path for x in b["Items"]): continue
    # ahead of /api/*: CloudFront takes the first path that matches
    b["Items"].insert(n, {"PathPattern": path, "TargetOriginId": origin["Id"], "ViewerProtocolPolicy": "https-only", "Compress": True,
        "AllowedMethods": {"Quantity": 7, "Items": ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"], "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}},
        "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",            # managed: caching disabled
        "OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac",    # managed: all viewer headers except Host, Authorization among them
        "ResponseHeadersPolicyId": c["DefaultCacheBehavior"].get("ResponseHeadersPolicyId", ""),
        "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": {"Quantity": 0},
        "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}})
b["Quantity"] = len(b["Items"])
json.dump(c, open(sys.argv[2], "w"))
open(sys.argv[2] + ".changed", "w").write("0" if json.dumps(c, sort_keys=True) == before else "1")
PY
if [ "$(cat "$TMP/new.json.changed")" = 1 ]; then
  aws cloudfront update-distribution --id "$DIST" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
else
  echo "already there"
fi
echo "==> Done. The connector's address: https://app.flexmywork.com/api/mcp   client id: $CLIENT"
echo "    Later changes to the code reach it too: scripts/deploy-app-api.sh"
