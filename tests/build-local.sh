#!/bin/bash
# Builds a local copy of the server the same way the Dockerfile does (strip numeric prefixes), without Docker.
# usage: bash tests/build-local.sh <out dir>     then: SRC=<out dir> node --test tests/regression.test.js
set -e
OUT="${1:-/tmp/dax-build}"; rm -rf "$OUT"; mkdir -p "$OUT"; cp -r "$(dirname "$0")/.." "$OUT/"; cd "$OUT"; rm -rf tests .git .github
for d in . public; do for f in $(ls $d 2>/dev/null | grep -E '^[0-9]+-' | sort -t- -k1,1n); do [ -f "$d/$f" ] && mv -n "$d/$f" "$d/$(echo $f | sed 's/^[0-9]*-//')"; done; done
npm install --omit=dev --silent
echo "built in $OUT"
