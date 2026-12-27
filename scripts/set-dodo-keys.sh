#!/usr/bin/env bash
# Gives the billing function its Dodo Payments settings, TEST MODE only. Run it yourself: it asks for each value (the
# secret ones without showing them), and they are kept only in the function's settings, never in this repository.
#   scripts/set-dodo-keys.sh          asks for all eight. An empty answer keeps what is there, a single - takes it off
#   scripts/set-dodo-keys.sh off      takes the keys off: nobody can pay any more. Who has a paid plan keeps it
# Where they come from, in the Dodo dashboard with "Test Mode" on: docs/payments.md.
# A live key is refused here, and by the function itself.
set -euo pipefail
export AWS_PROFILE="${AWS_PROFILE:-flexmywork}" AWS_REGION=ap-south-1 AWS_PAGER=""
FN=flexmywork-billing
umask 077
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
no() { echo "$1 Nothing was saved." >&2; exit 1; }
# asks for one value and keeps it in a file of its own: printf is built into the shell, so it is never on a command line
ask() { # name, how it is shown (secret or plain), the words, the pattern it must fit, what to say when it does not
  local V
  if [ "$2" = secret ]; then read -r -s -p "$3: " V; echo; else read -r -p "$3: " V; fi
  if [ -n "$V" ] && [ "$V" != "-" ]; then
    [[ "$V" != dodo_live_* ]] || no "That is a live key. This is test mode only."
    [[ "$V" =~ $4 ]] || no "$5"
  fi
  printf '%s' "$V" > "$TMP/$1"
}
case "${1:-}" in
  off) for N in DODO_PAYMENTS_API_KEY DODO_PAYMENTS_WEBHOOK_KEY; do printf '%s' - > "$TMP/$N"; done ;;
  "")
    echo "Test mode. Empty keeps what is there, a single - removes it."
    ask DODO_PAYMENTS_API_KEY secret "API key (starts with dodo_test_)" '^dodo_test_[A-Za-z0-9._-]{8,250}$' "That does not look like a test key: it starts with dodo_test_."
    ask DODO_PAYMENTS_WEBHOOK_KEY secret "Signing secret of the webhook endpoint (starts with whsec_)" '^whsec_[A-Za-z0-9+/=_-]{16,200}$' "That does not look like a signing secret: it starts with whsec_."
    ask DODO_PAYMENTS_PRODUCT_ID plain "Product id, Pro monthly" '^[A-Za-z0-9_-]{6,80}$' "That does not look like a product id."
    ask DODO_PAYMENTS_PRODUCT_ID_YEARLY plain "Product id, Pro yearly (optional)" '^[A-Za-z0-9_-]{6,80}$' "That does not look like a product id."
    ask DODO_PAYMENTS_PRODUCT_ID_PLUS plain "Product id, Plus monthly" '^[A-Za-z0-9_-]{6,80}$' "That does not look like a product id."
    ask DODO_PAYMENTS_PRODUCT_ID_PLUS_YEARLY plain "Product id, Plus yearly (optional)" '^[A-Za-z0-9_-]{6,80}$' "That does not look like a product id."
    ask DODO_PAYMENTS_PRODUCT_ID_BOOST plain "Product id, boost of a project (one payment, pay what you want, optional)" '^[A-Za-z0-9_-]{6,80}$' "That does not look like a product id."
    ask BILLING_TESTERS plain "Account ids that may pay with a test card, with commas between (the team always may)" '^[A-Za-z0-9-]+( *, *[A-Za-z0-9-]+)*$' "Those do not look like account ids."
    ;;
  *) echo "usage: scripts/set-dodo-keys.sh [off]" >&2; exit 2 ;;
esac
aws lambda get-function-configuration --function-name "$FN" --query "Environment.Variables" --output json > "$TMP/own"
python3 - "$TMP" <<'PY'
import json, os, sys
t = sys.argv[1]; v = json.load(open(f"{t}/own")) or {}
for n in ("DODO_PAYMENTS_API_KEY", "DODO_PAYMENTS_WEBHOOK_KEY", "DODO_PAYMENTS_PRODUCT_ID", "DODO_PAYMENTS_PRODUCT_ID_YEARLY", "DODO_PAYMENTS_PRODUCT_ID_PLUS", "DODO_PAYMENTS_PRODUCT_ID_PLUS_YEARLY", "DODO_PAYMENTS_PRODUCT_ID_BOOST", "BILLING_TESTERS"):
    p = f"{t}/{n}"
    if not os.path.exists(p): continue
    x = open(p).read().strip()
    if x == "-": v.pop(n, None)
    elif x: v[n] = x
v["DODO_PAYMENTS_ENVIRONMENT"] = "test_mode"; v.pop("BILLING_ALLOW_LIVE", None)   # this script only ever leaves test mode behind
json.dump({"Variables": v}, open(f"{t}/env.json", "w"))
print("    set:", " ".join(sorted(k for k in v if k.startswith(("DODO_", "BILLING_TESTERS")))))   # names only
PY
aws lambda update-function-configuration --function-name "$FN" --environment "file://$TMP/env.json" --query LastModified --output text
echo "Saved. No deploy is needed: the function picks it up within a minute."
