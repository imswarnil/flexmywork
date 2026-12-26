#!/usr/bin/env bash
# Writes infra/api-role-policy.json onto the role the public API runs as. Until now this was done by hand.
# Run it after every change to that file. Changing a role needs an administrator's sign-in.
#   AWS_PROFILE=<administrator profile> infra/set-api-role.sh           shows the difference, changes nothing
#   AWS_PROFILE=<administrator profile> infra/set-api-role.sh apply     writes it
#   AWS_PROFILE=<administrator profile> infra/set-api-role.sh undo <file that apply saved>
# It replaces the one policy written on the role, under the name it has today. If there is more than one it
# stops: say which with POLICY_NAME=... Policies attached from outside (the budget stop) are not touched.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
DO="${1:-show}" FILE="$ROOT/infra/api-role-policy.json"
case "$DO" in show|apply) ;; undo) FILE="${2:?give the file that apply saved}" ;; *) echo "usage: $0 [apply | undo <file>]" >&2; exit 2 ;; esac
FILE="$(cd "$(dirname "$FILE")" && pwd)/$(basename "$FILE")"
ROLE=$(aws lambda get-function-configuration --function-name flexmywork-subscribe --query Role --output text); ROLE="${ROLE##*/}"
NAMES=$(aws iam list-role-policies --role-name "$ROLE" --query 'PolicyNames' --output text)
NAME="${POLICY_NAME:-$NAMES}"
[ "$NAME" != None ] && [ -n "$NAME" ] || NAME=api
case "$NAME" in *[[:space:]]*) echo "the role $ROLE has more than one policy: $NAMES. Say which with POLICY_NAME=..." >&2; exit 1 ;; esac
TMP="$(mktemp -d)"
aws iam get-role-policy --role-name "$ROLE" --policy-name "$NAME" --query PolicyDocument --output json > "$TMP/before.json" 2>/dev/null || echo '{}' > "$TMP/before.json"
tidy() { python3 -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1])), indent=2, sort_keys=True))' "$1"; }
echo "==> Role $ROLE, policy $NAME. Lines with - go, lines with + come:"
diff -U2 <(tidy "$TMP/before.json") <(tidy "$FILE") && { echo "no difference"; rm -rf "$TMP"; exit 0; }
if [ "$DO" = show ]; then rm -rf "$TMP"; echo "==> Nothing was changed. To do it: $0 apply"; exit 0; fi
aws iam put-role-policy --role-name "$ROLE" --policy-name "$NAME" --policy-document "file://$FILE"
echo "==> Written. The policy as it was is in $TMP/before.json"
[ "$(cat "$TMP/before.json")" = "{}" ] || echo "    To undo: $0 undo $TMP/before.json"
