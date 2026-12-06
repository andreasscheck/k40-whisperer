#!/bin/zsh
# Erzeugt build/icon.icns aus build/icon.svg (macOS: AppKit-Renderer + iconutil)
set -e
cd "$(dirname "$0")/../build"
rm -rf icon.iconset && mkdir icon.iconset
for s in 16 32 128 256 512; do
  swift ../tools/svg2png.swift icon.svg icon.iconset/icon_${s}x${s}.png $s
  swift ../tools/svg2png.swift icon.svg icon.iconset/icon_${s}x${s}@2x.png $((s * 2))
done
iconutil -c icns icon.iconset -o icon.icns
rm -rf icon.iconset
echo "build/icon.icns erzeugt"
