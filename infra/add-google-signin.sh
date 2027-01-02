#!/usr/bin/env bash
# Adds "Continue with Google" to the app's sign-in (app.flexmywork.com only, never the admin console).
# Run once by the owner, after making an OAuth client in the Google Cloud console:
#   type "Web application", authorised redirect URI
#   https://flexmywork.auth.ap-south-1.amazoncognito.com/oauth2/idpresponse
#
#   infra/add-google-signin.sh <google client id>
#
# The client secret is asked for and never shown, stored only inside the user pool.
#
# Know before running: the emailed code is not asked of a person who comes with Google (Google has checked them). Who may join is
# decided by services/signin, which has to be there first (infra/create-signin-check.sh): without it anybody with a Google account would
# get in, and somebody with an account would get a second, empty one. The admin console is not affected: its client keeps the password and
# the emailed code, and the admin API checks the group on every call.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_DEFAULT_REGION=ap-south-1 AWS_PAGER=""
GOOGLE_ID="${1:?usage: $0 <google client id>}"
POOL=$(sed -n 's/.*POOL_ID || "\([^"]*\)".*/\1/p' "$ROOT/services/api/src/token.mjs")
APP_CLIENT=7anptoo7senphlgv70ihs3a2a8
[ -n "$POOL" ] || { echo "could not read the user pool id" >&2; exit 1; }
case "$(aws cognito-idp describe-user-pool --user-pool-id "$POOL" --query UserPool.LambdaConfig.PreSignUp --output text)" in
  *:flexmywork-signin-check) ;;
  *) echo "run infra/create-signin-check.sh first: it decides who may join" >&2; exit 1 ;;
esac
read -r -s -p "Google client secret: " GOOGLE_SECRET; echo
[ -n "$GOOGLE_SECRET" ] || { echo "no secret given" >&2; exit 1; }
TMP="$(mktemp -d)"; chmod 700 "$TMP"; trap 'rm -rf "$TMP"' EXIT

echo "==> Google as a way to sign in"
# passed as a file, so the secret is never on a command line
GOOGLE_ID="$GOOGLE_ID" GOOGLE_SECRET="$GOOGLE_SECRET" python3 -c 'import json,os
print(json.dumps({"client_id": os.environ["GOOGLE_ID"], "client_secret": os.environ["GOOGLE_SECRET"], "authorize_scopes": "openid email"}))' > "$TMP/details.json"
if aws cognito-idp describe-identity-provider --user-pool-id "$POOL" --provider-name Google >/dev/null 2>&1; then
  aws cognito-idp update-identity-provider --user-pool-id "$POOL" --provider-name Google \
    --provider-details "file://$TMP/details.json" --attribute-mapping email=email,email_verified=email_verified >/dev/null
else
  aws cognito-idp create-identity-provider --user-pool-id "$POOL" --provider-name Google --provider-type Google \
    --provider-details "file://$TMP/details.json" --attribute-mapping email=email,email_verified=email_verified >/dev/null
fi

echo "==> The app's client accepts it"
# update-user-pool-client resets what is left out, so every setting is read first and sent back
aws cognito-idp describe-user-pool-client --user-pool-id "$POOL" --client-id "$APP_CLIENT" --query UserPoolClient --output json > "$TMP/client.json"
python3 - "$TMP/client.json" "$TMP/new.json" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
for k in ("ClientSecret", "LastModifiedDate", "CreationDate"): c.pop(k, None)
c["SupportedIdentityProviders"] = sorted(set(c.get("SupportedIdentityProviders") or ["COGNITO"]) | {"Google"})
json.dump(c, open(sys.argv[2], "w"))
PY
aws cognito-idp update-user-pool-client --cli-input-json "file://$TMP/new.json" --query UserPoolClient.SupportedIdentityProviders --output text
echo "==> Done. Publish the app with the button on: EXPO_PUBLIC_GOOGLE_SIGNIN=1 scripts/deploy-app.sh"
