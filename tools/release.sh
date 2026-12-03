#!/bin/sh
# Archive the current version of the tool under versions/<VERSION>/ so it stays
# reachable after the next release (the site root always serves the latest).
#
# Release checklist:
#   1. Bump VERSION in js/version.js, "version" in version.json, and the
#      ?v=<VERSION> cache-busters in index.html (this script checks they match).
#   2. Add the release on top of CHANGELOG in js/version.js (archived: true)
#      and in CHANGELOG.md.
#   3. Run:  sh tools/release.sh
#   4. Commit, push to main — GitHub Pages publishes it within a minute or two.
set -eu
cd "$(dirname "$0")/.."

V=$(sed -n 's/.*"version" *: *"\([^"]*\)".*/\1/p' version.json)
JSV=$(sed -n 's/.*const VERSION = "\([^"]*\)".*/\1/p' js/version.js)
[ -n "$V" ] || { echo "no version in version.json" >&2; exit 1; }
[ "$V" = "$JSV" ] || { echo "version.json ($V) and js/version.js ($JSV) disagree" >&2; exit 1; }
grep -q "?v=$V\"" index.html || { echo "index.html cache-busters are not ?v=$V" >&2; exit 1; }
grep -q "v: \"$V\"" js/version.js || { echo "no CHANGELOG entry for $V in js/version.js" >&2; exit 1; }

DEST="versions/$V"
rm -rf "$DEST"
mkdir -p "$DEST"
cp -R index.html callback.html css js "$DEST/"
# The local dev override never ships (and is git-ignored anyway).
sed -i.bak '/oauth_config.local.js/d' "$DEST/index.html" && rm "$DEST/index.html.bak"
echo "Archived $V → $DEST/"
