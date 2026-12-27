#!/usr/bin/env bash
# Staging's own API, so that the site and the app on staging can save things without touching a real person.
# Everything has the live name with `staging-` in it: flexmywork-app is flexmywork-staging-app, and so on. The rights are
# the same policy files as the live ones with the names changed, so staging can reach nothing that is live, and it may
# not send email at all. The tables start empty. Nothing is ever copied from the live ones.
#   infra/create-staging-api.sh
# It makes roles. A sign-in without that right stops there and says so: run it again with AWS_PROFILE=<administrator
# profile>. Safe to run again, and needed after a change to one of the three policy files.
# Afterwards: put APP_MODE=live and the printed APP_CLIENT in infra/environments.sh, and push to staging.
# Later changes to the code: scripts/deploy-staging-api.sh.
# Left out: payments, files, pictures of public pages, the Claude connector and the admin console (it has no staging).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
source "$ROOT/infra/environments.sh" staging
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION AWS_DEFAULT_REGION="$AWS_REGION" AWS_PAGER=""
POOL=ap-south-1_UdlcFcDxy LAMBDA_OAC=E20QRR7BELLW7 S=flexmywork-staging
ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT

echo "==> Tables"
table() { # name, then the arguments that say its shape
  local T="$S-$1"; shift
  aws dynamodb describe-table --table-name "$T" >/dev/null 2>&1 && return
  aws dynamodb create-table --table-name "$T" "$@" --billing-mode PAY_PER_REQUEST --sse-specification Enabled=true,SSEType=KMS --query TableDescription.TableName --output text
  aws dynamodb wait table-exists --table-name "$T"
  aws dynamodb update-time-to-live --table-name "$T" --time-to-live-specification Enabled=true,AttributeName=expiresAt >/dev/null
}
for N in app support sitechat signals billing projects; do
  table "$N" --attribute-definitions AttributeName=pk,AttributeType=S AttributeName=sk,AttributeType=S --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE
done
table contact --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH
table newsletter --attribute-definitions AttributeName=email,AttributeType=S AttributeName=game,AttributeType=S AttributeName=noteAt,AttributeType=S AttributeName=score,AttributeType=N AttributeName=wall,AttributeType=S \
  --key-schema AttributeName=email,KeyType=HASH --global-secondary-indexes \
  '[{"IndexName":"score-index","KeySchema":[{"AttributeName":"game","KeyType":"HASH"},{"AttributeName":"score","KeyType":"RANGE"}],"Projection":{"ProjectionType":"INCLUDE","NonKeyAttributes":["wpm","player"]}},{"IndexName":"wall-index","KeySchema":[{"AttributeName":"wall","KeyType":"HASH"},{"AttributeName":"noteAt","KeyType":"RANGE"}],"Projection":{"ProjectionType":"INCLUDE","NonKeyAttributes":["gif","message"]}}]'

echo "==> The app's client at the sign-in service"
# The same accounts as live (only invited people have one), and a client of its own: a sign-in made for staging is
# refused by the live API, and the other way round.
CLIENT=$(aws cognito-idp list-user-pool-clients --user-pool-id "$POOL" --max-results 60 --query "UserPoolClients[?ClientName=='staging-app'].ClientId | [0]" --output text)
if [ "$CLIENT" = None ]; then
  aws cognito-idp describe-user-pool-client --user-pool-id "$POOL" --client-id 7anptoo7senphlgv70ihs3a2a8 --query UserPoolClient --output json > "$TMP/live-client.json"
  URL="$APP_URL/" python3 - "$TMP/live-client.json" "$TMP/client.json" <<'PY'
import json, os, sys
c = json.load(open(sys.argv[1])); url = os.environ["URL"]
for k in ("ClientId", "ClientSecret", "LastModifiedDate", "CreationDate", "DefaultRedirectURI"): c.pop(k, None)
c.update(ClientName="staging-app", CallbackURLs=[url], LogoutURLs=[url])
json.dump(c, open(sys.argv[2], "w"))
PY
  CLIENT=$(aws cognito-idp create-user-pool-client --cli-input-json "file://$TMP/client.json" --query UserPoolClient.ClientId --output text)
fi
# its password and code pages look like the live app's: a client without a look of its own shows no page at all
if ! aws cognito-idp describe-managed-login-branding-by-client --user-pool-id "$POOL" --client-id "$CLIENT" >/dev/null 2>&1; then
  aws cognito-idp describe-managed-login-branding-by-client --user-pool-id "$POOL" --client-id 7anptoo7senphlgv70ihs3a2a8 --query ManagedLoginBranding --output json > "$TMP/look.json"
  CLIENT="$CLIENT" POOL="$POOL" python3 - "$TMP/look.json" "$TMP/new-look.json" <<'PY'
import json, os, sys
b = json.load(open(sys.argv[1]))
json.dump({"UserPoolId": os.environ["POOL"], "ClientId": os.environ["CLIENT"], "Settings": b["Settings"], "Assets": b.get("Assets", [])}, open(sys.argv[2], "w"))
PY
  aws cognito-idp create-managed-login-branding --cli-input-json "file://$TMP/new-look.json" --query ManagedLoginBranding.ManagedLoginBrandingId --output text >/dev/null
fi
echo "APP_CLIENT=$CLIENT"

echo "==> Roles"
LAMBDA_TRUST='{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
role() { # name, trust, the live policy file
  if ! aws iam get-role --role-name "$S-$1" >/dev/null 2>&1; then
    aws iam create-role --role-name "$S-$1" --description "Staging only: the live role's rights on staging's own things" --assume-role-policy-document "$2" >/dev/null 2>"$TMP/why" \
      || { echo "This sign-in may not make roles. Run it once more as an administrator:" >&2; echo "  AWS_PROFILE=<administrator profile> infra/create-staging-api.sh" >&2; exit 1; }
    sleep 10   # a new role takes a moment before anything can name it
  fi
  # the live names become staging's, and sending email is left out
  ACCOUNT="$ACCOUNT" python3 - "$ROOT/infra/$3" "$TMP/$1.json" <<'PY'
import json, os, sys
text = open(sys.argv[1]).read().replace("ACCOUNT_ID", os.environ["ACCOUNT"]).replace("flexmywork-", "flexmywork-staging-")
p = json.loads(text)
p["Statement"] = [s for s in p["Statement"] if "ses:" not in json.dumps(s["Action"])]
for s in p["Statement"]:
    for r in ([s["Resource"]] if isinstance(s["Resource"], str) else s["Resource"]):
        assert "flexmywork-staging-" in r or r == "*" or ":foundation-model/" in r, r   # nothing live may be named
json.dump(p, open(sys.argv[2], "w"))
PY
  aws iam put-role-policy --role-name "$S-$1" --policy-name staging --policy-document "file://$TMP/$1.json"
}
role app-api-role "$LAMBDA_TRUST" app-api-role-policy.json
role app-data-role "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"AWS\":\"arn:aws:iam::$ACCOUNT:role/$S-app-api-role\"},\"Action\":\"sts:AssumeRole\"}]}" app-data-role-policy.json
role subscribe-role "$LAMBDA_TRUST" api-role-policy.json
aws iam attach-role-policy --role-name "$S-subscribe-role" --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

echo "==> Functions"
"$ROOT/scripts/deploy-staging-api.sh" pack "$TMP"
umask 077
CLIENT="$CLIENT" S="$S" ACCOUNT="$ACCOUNT" APP_URL="$APP_URL" SITE="$URL" SALT="$(openssl rand -hex 24)" KEY="$(openssl rand -hex 32)" BOARD="$(openssl rand -hex 32)" python3 - "$TMP" <<'PY'
import json, os, sys
e = os.environ; s = e["S"]
shared = {"PEOPLE_TABLE": f"{s}-newsletter", "SIGNALS_TABLE": f"{s}-signals"}
json.dump({"Variables": {**shared, "TABLE_NAME": f"{s}-app", "SUPPORT_TABLE": f"{s}-support", "SITECHAT_TABLE": f"{s}-sitechat", "BILLING_TABLE": f"{s}-billing", "PROJECTS_TABLE": f"{s}-projects",
    "DATA_ROLE_ARN": f"arn:aws:iam::{e['ACCOUNT']}:role/{s}-app-data-role", "APP_CLIENT": e["CLIENT"], "APP_ORIGIN": e["APP_URL"], "SITECHAT_KEY": e["KEY"], "PROJECTS_KEY": e["BOARD"], "PROJECTS_SHOW_TEST": "yes", "PLAN_LIMITS": "on"}}, open(f"{sys.argv[1]}/app.env", "w"))
json.dump({"Variables": {**shared, "TABLE_NAME": f"{s}-newsletter", "CONTACT_TABLE": f"{s}-contact", "SITE_URL": e["SITE"], "SEND_WELCOME": "false", "VOTE_SALT": e["SALT"]}}, open(f"{sys.argv[1]}/subscribe.env", "w"))
PY
settle() { # function, settings: adds what is new here and leaves what it has. Values go by file, never on the screen
  aws lambda get-function-configuration --function-name "$1" --query Environment --output json > "$TMP/has.json"
  python3 - "$TMP" "$2" <<'PY' || { echo "$1 has every setting"; return 0; }
import json, sys
t, name = sys.argv[1:]; has = json.load(open(f"{t}/has.json"))["Variables"]; want = json.load(open(f"{t}/{name}.env"))["Variables"]
if not set(want) - set(has): sys.exit(1)
json.dump({"Variables": {**want, **has}}, open(f"{t}/now.json", "w"))
PY
  aws lambda update-function-configuration --function-name "$1" --environment "file://$TMP/now.json" --query FunctionName --output text
  aws lambda wait function-updated-v2 --function-name "$1"
}
make_fn() { # name, zip, role, handler, memory, seconds
  local FN="$S-$1"
  if aws lambda get-function --function-name "$FN" >/dev/null 2>&1; then settle "$FN" "$2"; return; fi
  aws logs create-log-group --log-group-name "/aws/lambda/$FN" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$FN" --retention-in-days 14
  aws lambda create-function --function-name "$FN" --runtime nodejs24.x --architectures arm64 --handler "$4" --role "arn:aws:iam::$ACCOUNT:role/$S-$3" --timeout "$6" --memory-size "$5" \
    --zip-file "fileb://$TMP/$2.zip" --environment "file://$TMP/$2.env" --query FunctionName --output text
  aws lambda wait function-active-v2 --function-name "$FN"
  aws lambda create-function-url-config --function-name "$FN" --auth-type AWS_IAM --query AuthType --output text
}
make_fn app-api app app-api-role app/index.handler 512 20
make_fn subscribe subscribe subscribe-role index.handler 256 10

echo "==> Paths"
APP_DIST=$(aws cloudfront list-distributions --query "DistributionList.Items[?Comment=='${APP_URL#https://}'].Id | [0]" --output text)
[ "$APP_DIST" != None ] || { echo "run infra/create-staging-app.sh first" >&2; exit 1; }
VIEWER=$(aws cloudfront describe-function --name flexmywork-api-viewer --stage LIVE --query FunctionSummary.FunctionMetadata.FunctionARN --output text)
host_of() { aws lambda get-function-url-config --function-name "$S-$1" --query FunctionUrl --output text | sed -e 's|https://||' -e 's|/$||'; }
allow() { # function, distribution
  local SRC="arn:aws:cloudfront::$ACCOUNT:distribution/$2" OUT ONE
  for ONE in "InvokeFunctionUrl --function-url-auth-type AWS_IAM" "InvokeFunction"; do
    OUT=$(aws lambda add-permission --function-name "$S-$1" --statement-id "CloudFront-$2-${ONE%% *}" --action lambda:$ONE --principal cloudfront.amazonaws.com --source-arn "$SRC" --query Statement --output text 2>&1) \
      || case "$OUT" in *ResourceConflictException*) ;; *) echo "$OUT" >&2; exit 1 ;; esac
  done
}
paths() { # distribution, then pattern=function ...
  local ID="$1" P; shift
  for P in "$@"; do allow "${P#*=}" "$ID"; done
  aws cloudfront get-distribution-config --id "$ID" > "$TMP/dist.json"
  APP="$(host_of app-api)" SUB="$(host_of subscribe)" OAC="$LAMBDA_OAC" VIEWER="$VIEWER" python3 - "$TMP" "$@" <<'PY'
import json, os, sys
e = os.environ; t = sys.argv[1]; c = json.load(open(f"{t}/dist.json"))["DistributionConfig"]; before = json.dumps(c, sort_keys=True)
hosts = {"app-api": e["APP"], "subscribe": e["SUB"]}
origins = c["Origins"]["Items"]; b = c.setdefault("CacheBehaviors", {"Quantity": 0}); items = b.setdefault("Items", [])
for pair in sys.argv[2:]:
    pattern, fn = pair.split("="); oid = f"staging-{fn}"
    if not any(o["Id"] == oid for o in origins):
        origins.append({"Id": oid, "DomainName": hosts[fn], "OriginPath": "", "CustomHeaders": {"Quantity": 0}, "ConnectionAttempts": 3, "ConnectionTimeout": 10, "OriginShield": {"Enabled": False}, "OriginAccessControlId": e["OAC"],
            "CustomOriginConfig": {"HTTPPort": 80, "HTTPSPort": 443, "OriginProtocolPolicy": "https-only", "OriginSslProtocols": {"Quantity": 1, "Items": ["TLSv1.2"]}, "OriginReadTimeout": 30, "OriginKeepaliveTimeout": 5}})
    old = next((x for x in items if x["PathPattern"] == pattern), None)
    if old: old["TargetOriginId"] = oid; continue   # /api/public* on the site went to the live app API before this
    items.append({"PathPattern": pattern, "TargetOriginId": oid, "ViewerProtocolPolicy": "https-only", "Compress": True,
        "AllowedMethods": {"Quantity": 7, "Items": ["GET", "HEAD", "OPTIONS", "PUT", "PATCH", "POST", "DELETE"], "CachedMethods": {"Quantity": 2, "Items": ["GET", "HEAD"]}},
        "CachePolicyId": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad", "OriginRequestPolicyId": "b689b0a8-53d0-40ab-baf2-68738e2966ac", "ResponseHeadersPolicyId": "67f7725c-6f97-4210-82d7-5512b31e9d03",
        "SmoothStreaming": False, "FieldLevelEncryptionId": "", "LambdaFunctionAssociations": {"Quantity": 0}, "FunctionAssociations": {"Quantity": 1, "Items": [{"FunctionARN": e["VIEWER"], "EventType": "viewer-request"}]},
        "TrustedSigners": {"Enabled": False, "Quantity": 0}, "TrustedKeyGroups": {"Enabled": False, "Quantity": 0}})
used = {x["TargetOriginId"] for x in items} | {c["DefaultCacheBehavior"]["TargetOriginId"]}
c["Origins"] = {"Quantity": len([o for o in origins if o["Id"] in used]), "Items": [o for o in origins if o["Id"] in used]}; b["Quantity"] = len(items)
json.dump(c, open(f"{t}/new.json", "w")); open(f"{t}/changed", "w").write(str(int(json.dumps(c, sort_keys=True) != before)))
PY
  [ "$(cat "$TMP/changed")" = 1 ] || { echo "$ID already there"; return; }
  aws cloudfront update-distribution --id "$ID" --if-match "$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["ETag"])' "$TMP/dist.json")" --distribution-config "file://$TMP/new.json" --query Distribution.Status --output text
}
paths "$APP_DIST" "/api/*=app-api"
paths "$DISTRIBUTION" "/api/public*=app-api" "/api/*=subscribe"
echo "==> Done. In infra/environments.sh, under staging: APP_MODE=live and APP_CLIENT=$CLIENT. Then push to staging."
