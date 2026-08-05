#!/usr/bin/env bash
# Build the signed Play Store App Bundle (AAB) after editing the game.
# Usage (Git Bash):  bash build-release.sh
# Output: ../StickDuel-release.aab  (upload this to Play Console)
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

echo "==> Checking upload keystore ..."
[ -f android/keystore.properties ] || { echo "ERROR: android/keystore.properties is missing — the release build would be unsigned. See README (keystore backup)."; exit 1; }

echo "==> Building signed release bundle (gradlew bundleRelease) ..."
(cd android && ./gradlew bundleRelease --no-daemon)

echo "==> Copying AAB to project root + release folder ..."
cp android/app/build/outputs/bundle/release/app-release.aab ../StickDuel-release.aab
RELEASE_DIR="/e/Stick Duel Release"
if [ -d "$RELEASE_DIR" ]; then cp ../StickDuel-release.aab "$RELEASE_DIR/"; echo "   (also copied to $RELEASE_DIR/)"; fi

echo "==> Verifying signature ..."
"${JAVA_HOME:-C:/Program Files/Java/jdk-17}/bin/jarsigner" -verify ../StickDuel-release.aab && echo "SIGNED OK"
echo "DONE -> ../StickDuel-release.aab"
