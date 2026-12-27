#!/usr/bin/env bash
# Makes the browser extension (apps/extension) into a folder to load and a zip for the Chrome Web Store.
#   scripts/pack-extension.sh                                       for app.flexmywork.com only: this is the one for the store
#   scripts/pack-extension.sh https://work.example.com              for your own copy of the app (docs/self-hosting.md)
#   scripts/pack-extension.sh http://localhost:8081 https://staging-app.flexmywork.com     for trying it out
# With addresses, the extension listens to those and to nothing else. Plain http is taken for this computer only.
# Nothing is sent anywhere. Out: apps/extension/dist/ (not in git).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"; FROM="$ROOT/apps/extension"; OUT="${OUT:-$FROM/dist}"
rm -rf "$OUT"; mkdir -p "$OUT/flexmywork-apply"
cp -R "$FROM"/{manifest.json,packet.js,match.js,page.js,fill.js,bridge.js,background.js,popup.html,popup.css,popup.js,icons,fonts} "$OUT/flexmywork-apply/"
python3 - "$OUT/flexmywork-apply/manifest.json" "$@" <<'PY'
import json, re, sys
path, *apps = sys.argv[1:]
m = json.load(open(path))
for a in apps:
    if not re.fullmatch(r"https://[a-z0-9.-]+(:\d+)?|http://(localhost|127\.0\.0\.1)(:\d+)?", a): sys.exit(f"{a} is not an address like https://work.example.com")
if apps:
    m["content_scripts"][0]["matches"] = [f"{a}/*" for a in apps]
    m["host_permissions"] = [f"{a}/*" for a in apps] + [h for h in m["host_permissions"] if "app.flexmywork.com" not in h]
    m["name"] += " (own copy)"
json.dump(m, open(path, "w"), indent=2)
print("Listens to:", " ".join(m["content_scripts"][0]["matches"]))
PY
(cd "$OUT/flexmywork-apply" && zip -qr ../flexmywork-apply.zip . -x '.*')
echo "Folder to load: ${OUT#"$ROOT"/}/flexmywork-apply"
echo "Zip for the store: ${OUT#"$ROOT"/}/flexmywork-apply.zip"
