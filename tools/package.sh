#!/bin/sh
# Builds the installable zip (runtime files only) plus a copy of module.json in dist/.
set -e
cd "$(dirname "$0")/.."
rm -rf dist && mkdir -p dist
zip -qr dist/darkstar-system-map.zip module.json README.md LICENSE CHANGELOG.md scripts styles assets lang
cp module.json dist/module.json
echo dist/darkstar-system-map.zip
