#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="$(pwd)/out"
name=WeekToDo-Next-2.4.0
bundle="$out/$name"
mkdir -p "$bundle/site"
cp "$here/start.py" "$here/Start WeekToDo Next.cmd" "$here/README.md" LICENSE WEBDAV.md "$bundle/"
cp -r dist/. "$bundle/site/"
find "$bundle/site" -type f -name '*.map' -delete
rm -f "$bundle/site/googled50c8321df2bd61b.html"
test -s "$bundle/site/wasm/planner-calendar.wasm"
test -s "$bundle/site/sw.js"
test -s "$bundle/site/index.html"
cd "$out"
zip -q -r "$name-web.zip" "$name"
unzip -tq "$name-web.zip"
sha256sum "$name-web.zip" > "$name-web.zip.sha256"
