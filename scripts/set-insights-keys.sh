#!/usr/bin/env bash
# Lets the Insights page of the console read Google Search Console, Google Analytics and PostHog. Run it yourself: what is secret is asked
# for without being shown, or read from the file Google gave you, and kept only in the admin function's settings, never in this repository.
# Deploys of the admin API leave it in place. How to get each key: docs/insights.md.
#   scripts/set-insights-keys.sh google <the JSON file of the service account> <number of the Analytics property>
#   scripts/set-insights-keys.sh posthog <number of the project>
#   scripts/set-insights-keys.sh remove google | posthog
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-admin-api WHAT="${1:-}" A="${2:-}" B="${3:-}" KEY=""
usage() { sed -n '5,7p' "$0" | sed 's/^# *//' >&2; exit 2; }
case "$WHAT" in
  google) [ -f "$A" ] && [[ "$B" =~ ^[0-9]{6,12}$ ]] || usage ;;
  posthog) [[ "$A" =~ ^[0-9]{1,10}$ ]] || usage
    read -r -s -p "PostHog personal API key: " KEY; echo
    [[ "$KEY" == phx_* ]] || { echo "a personal key begins with phx_" >&2; exit 1; } ;;
  remove) case "$A" in google|posthog) ;; *) usage ;; esac ;;
  *) usage ;;
esac
umask 077
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# the settings travel as a file, so no key shows in the list of running programs
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json | WHAT="$WHAT" A="$A" B="$B" KEY="$KEY" python3 -c '
import base64, json, os, sys
v = json.load(sys.stdin) or {}; what, a, b = os.environ["WHAT"], os.environ["A"], os.environ["B"]
ours = {"google": ["INSIGHTS_GOOGLE", "INSIGHTS_GA_PROPERTY"], "posthog": ["INSIGHTS_POSTHOG_KEY", "INSIGHTS_POSTHOG_PROJECT"]}
for k in ours[a if what == "remove" else what]: v.pop(k, None)
if what == "google":
    j = json.load(open(a))
    if j.get("type") != "service_account" or not j.get("private_key") or not j.get("client_email"): sys.exit("that file is not the key of a service account")
    v["INSIGHTS_GOOGLE"] = base64.b64encode(json.dumps({k: j[k] for k in ("client_email", "private_key")}).encode()).decode(); v["INSIGHTS_GA_PROPERTY"] = b
if what == "posthog": v["INSIGHTS_POSTHOG_KEY"] = os.environ["KEY"]; v["INSIGHTS_POSTHOG_PROJECT"] = a
if sum(len(k) + len(x) for k, x in v.items()) > 4000: sys.exit("the settings of the function would be too long (4 KB in all): nothing was changed")
print(json.dumps({"Variables": v}))' > "$TMP/env.json"
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
[ "$WHAT" = remove ] && echo "Removed." || echo "Saved. Open Insights in the console and press Ask again."
[ "$WHAT" != google ] || echo "You can delete the file Google gave you now: $A"
