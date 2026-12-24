#!/bin/sh
# Builds out/non-steam-clip-fix.zip for Decky's "Install Plugin from ZIP or URL".
set -e
cd "$(dirname "$0")"
pnpm install --frozen-lockfile
pnpm run build
rm -rf out && mkdir -p out/non-steam-clip-fix
cp -r plugin.json package.json main.py dist LICENSE README.md out/non-steam-clip-fix/
(cd out && zip -qr non-steam-clip-fix.zip non-steam-clip-fix)
echo "Built out/non-steam-clip-fix.zip"
