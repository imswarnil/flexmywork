#!/usr/bin/env bash
# Gives the admin API a GitHub token, so "Rebuild the site now" in the console can start the site's
# deploy workflow. Without it nothing breaks: published posts reach the site within half an hour.
# Run it yourself: it asks for the token without showing it, and the token is kept only in the admin
# function's settings, never in this repository. Deploys of the admin API leave it in place.
#
# Make the token at github.com/settings/personal-access-tokens: fine-grained, only the repository
# imswarnil/flexmywork, one permission: Actions, read and write. Give it an expiry date.
#   scripts/set-github-token.sh          save or replace the token
#   scripts/set-github-token.sh remove   take it away
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-admin-api
KEY=""
if [ "${1:-}" != "remove" ]; then
  read -r -s -p "GitHub token: " KEY; echo
  [ -n "$KEY" ] || { echo "No token given." >&2; exit 1; }
fi
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# the settings travel as a file, so the token never shows in the list of running programs
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | KEY="$KEY" python3 -c '
import json, os, sys
v = json.load(sys.stdin) or {}
v.pop("GITHUB_DISPATCH_TOKEN", None)
if os.environ["KEY"]: v["GITHUB_DISPATCH_TOKEN"] = os.environ["KEY"]
print(json.dumps({"Variables": v}))' > "$TMP/env.json"
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
[ -n "$KEY" ] && echo "Saved. The console can rebuild the site within a minute." || echo "Removed."
