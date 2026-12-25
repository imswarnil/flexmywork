#!/usr/bin/env bash
# Gives the API your GIPHY key, so the guestbook can search for GIFs. Run it yourself: it asks for the
# key without showing it, and the key is kept only in the function's settings, never in this repository.
#   scripts/set-giphy-key.sh        then publish the API again: scripts/deploy-api.sh
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-subscribe
read -r -s -p "GIPHY API key: " KEY; echo
[ -n "$KEY" ] || { echo "No key given." >&2; exit 1; }
VARS=$(aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | KEY="$KEY" python3 -c 'import json,os,sys; v=json.load(sys.stdin); v["GIPHY_KEY"]=os.environ["KEY"]; print(json.dumps({"Variables":v}))')
aws lambda update-function-configuration --function-name "$FN" --environment "$VARS" --query LastModified --output text
echo "Saved. GIF search works within a minute."
