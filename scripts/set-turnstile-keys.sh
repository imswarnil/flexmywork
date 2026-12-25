#!/usr/bin/env bash
# Gives the API your Cloudflare Turnstile secret key, so the public forms (join the list, contact, guestbook
# note, score) are checked. Run it yourself: it asks for the secret without showing it, and the secret is
# kept only in the function's settings, never in this repository. An empty answer takes the check off again.
#
# The other key, the site key, is public and goes to the page when the site is built:
#   PUBLIC_TURNSTILE_SITE_KEY   a repository variable in GitHub (Settings, Variables), read by the site's build
# Put the site key in first and let the site deploy, then run this. A page without the widget cannot
# pass a check the server already asks for.
#   scripts/set-turnstile-keys.sh
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-subscribe
read -r -s -p "Turnstile secret key (empty to switch the check off): " KEY; echo
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# The settings go in as a file, so the secret is not on a command line and is not echoed if the call fails.
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | KEY="$KEY" python3 -c 'import json,os,sys
v=json.load(sys.stdin) or {}; k=os.environ["KEY"]
if k: v["TURNSTILE_SECRET"]=k
else: v.pop("TURNSTILE_SECRET",None)
print(json.dumps({"Variables":v}))' > "$TMP/env.json"
chmod 600 "$TMP/env.json"
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
if [ -n "$KEY" ]; then echo "Saved. The forms are checked within a minute."; else echo "Removed. The forms are no longer checked."; fi
