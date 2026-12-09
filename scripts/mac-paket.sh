#!/bin/bash
# Mac için tek parça Kalibre.app üretir (Linux'ta da çalışır):  bash scripts/mac-paket.sh <cikti.zip>
set -euo pipefail
KOK="$(cd "$(dirname "$0")/.." && pwd)"
CIKTI="$(realpath -m "${1:-Kalibre-Mac.zip}")"
GECICI="$(mktemp -d)"
APP="$GECICI/Kalibre.app"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/kalibre"
SURUM="$(git -C "$KOK" rev-parse --short HEAD)-$(date +%Y%m%d%H%M)"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Kalibre</string>
  <key>CFBundleDisplayName</key><string>Kalibre</string>
  <key>CFBundleIdentifier</key><string>com.kalibre.erp</string>
  <key>CFBundleExecutable</key><string>Kalibre</string>
  <key>CFBundleIconFile</key><string>Kalibre</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>CFBundleVersion</key><string>$SURUM</string>
  <key>LSMinimumSystemVersion</key><string>11.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
PLIST
cp "$KOK/mac/paket/Kalibre" "$APP/Contents/MacOS/Kalibre"; chmod 755 "$APP/Contents/MacOS/Kalibre"
cp "$KOK/mac/Kalibre.icns" "$APP/Contents/Resources/Kalibre.icns"
git -C "$KOK" archive HEAD | tar -x -C "$APP/Contents/Resources/kalibre"
rm -rf "$APP/Contents/Resources/kalibre/windows" "$APP/Contents/Resources/kalibre/WINDOWS-"* "$APP/Contents/Resources/kalibre/docs/marka"
printf '%s\n' "$SURUM" > "$APP/Contents/Resources/kalibre/SURUM"
cp "$KOK/mac/OKU-BENI.txt" "$GECICI/OKU-BENI.txt"
rm -f "$CIKTI"; (cd "$GECICI" && zip -qry "$CIKTI" Kalibre.app OKU-BENI.txt)
rm -rf "$GECICI"
echo "$CIKTI ($SURUM)"
