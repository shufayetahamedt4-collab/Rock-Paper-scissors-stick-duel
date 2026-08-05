#!/usr/bin/env bash
# Rebuild StickDuel.apk after editing the game in the project root.
# Usage (Git Bash):  bash build-apk.sh
set -e
cd "$(dirname "$0")"

echo "==> Copying game files into www/ ..."
cp ../index.html ../style.css ../game.js www/
rm -rf www/assets && cp -r ../assets www/assets

echo "==> Syncing Capacitor ..."
[ -d node_modules ] || npm install --no-audit --no-fund
export JAVA_HOME="${JAVA_HOME:-C:/Program Files/Java/jdk-17}"
export ANDROID_HOME="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}"
npx cap sync android

echo "==> Building APK (gradlew assembleDebug) ..."
(cd android && ./gradlew assembleDebug --no-daemon)

echo "==> Copying APK to project root ..."
cp android/app/build/outputs/apk/debug/app-debug.apk ../StickDuel.apk
echo "DONE -> ../StickDuel.apk"
