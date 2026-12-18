#!/usr/bin/env bash
# Builds the signed Android installer outside the project.
# Usage: scripts/build-android.sh <versionCode> <versionName> <keystore> <keystore-password-file> [workdir]
# Every update must reuse the same keystore and a higher versionCode, or Android refuses it.
set -euo pipefail
CODE="$1"; NAME="$2"; KEYSTORE="$3"; PASSFILE="$4"; WORK="${5:-/tmp/apk-build}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-/tmp/android-sdk}"
BT="$ANDROID_HOME/build-tools/36.0.0"
rm -rf "$WORK/proj"; mkdir -p "$WORK/proj"; cd "$WORK/proj"
cp -r "$ROOT/package.json" "$ROOT/capacitor.config.ts" "$ROOT/capacitor-shell" \
  "$ROOT/capacitor-android-auto" "$ROOT/capacitor-local-music" .
ln -s "$ROOT/node_modules" node_modules
npx cap add android
RES=android/app/src/main/res
for spec in mdpi:48:108 hdpi:72:162 xhdpi:96:216 xxhdpi:144:324 xxxhdpi:192:432; do
  IFS=: read -r density size fore <<<"$spec"
  for icon in ic_launcher ic_launcher_round; do
    ffmpeg -loglevel error -y -i "$ROOT/public/icon-512.png" -vf "scale=$size:$size" "$RES/mipmap-$density/$icon.png"
  done
  inner=$((fore * 2 / 3))
  ffmpeg -loglevel error -y -i "$ROOT/public/icon-512.png" \
    -vf "scale=$inner:$inner,pad=$fore:$fore:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=rgba" \
    "$RES/mipmap-$density/ic_launcher_foreground.png"
done
sed -i 's/#FFFFFF/#232428/' "$RES/values/ic_launcher_background.xml"
sed -i -E "s/versionCode [0-9]+/versionCode $CODE/; s/versionName \"[^\"]*\"/versionName \"$NAME\"/" android/app/build.gradle
grep -q "versionCode $CODE" android/app/build.gradle
npx cap sync android
cd android
./gradlew --no-daemon -q assembleRelease -x lintVitalRelease
OUT=app/build/outputs/apk/release
"$BT/zipalign" -f -p 4 "$OUT/app-release-unsigned.apk" "$WORK/aligned.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "file:$PASSFILE" --out "$WORK/MusicOnline.apk" "$WORK/aligned.apk"
"$BT/apksigner" verify --print-certs "$WORK/MusicOnline.apk" | head -3
sha256sum "$WORK/MusicOnline.apk"
