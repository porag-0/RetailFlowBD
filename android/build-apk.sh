#!/usr/bin/env bash
set -euo pipefail

# Builds the native Java + Gradle RetailFlow BD Android APK and stages it at
# public/downloads/RetailFlow-BD.apk so the website Install App button serves it directly.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
APP_HOST="${1:-ais-pre-4emxxfzgbskeyfbcappz2s-674995918499.asia-southeast1.run.app}"
VERSION_NAME="${2:-1.0.0}"
VERSION_CODE="${3:-1}"

if [ -d "$HOME/.local/java" ] && [ -z "${JAVA_HOME:-}" ]; then
  export JAVA_HOME="$HOME/.local/java"
  export PATH="$JAVA_HOME/bin:$PATH"
fi

if [ -d "$HOME/.local/gradle/bin" ] && ! command -v gradle >/dev/null 2>&1; then
  export GRADLE_HOME="$HOME/.local/gradle"
  export PATH="$GRADLE_HOME/bin:$PATH"
fi

if [ -d "$HOME/.local/android-sdk" ] && [ -z "${ANDROID_HOME:-}" ]; then
  export ANDROID_SDK_ROOT="$HOME/.local/android-sdk"
  export ANDROID_HOME="$ANDROID_SDK_ROOT"
  export PATH="$ANDROID_SDK_ROOT/cmdline-tools/latest/bin:$ANDROID_SDK_ROOT/platform-tools:$PATH"
fi

if ! command -v java >/dev/null 2>&1; then
  echo "Error: Java 17 JDK is required (java not found)." >&2
  exit 1
fi

if ! command -v gradle >/dev/null 2>&1; then
  echo "Error: Gradle is required (gradle not found). Open /android in Android Studio or run GitHub Actions." >&2
  exit 1
fi

KEYSTORE_PATH="${ANDROID_KEYSTORE_PATH:-$SCRIPT_DIR/retailflow-upload.keystore}"
KEYSTORE_PASSWORD="${ANDROID_KEYSTORE_PASSWORD:-retailflow_preview}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-retailflow}"
KEY_PASSWORD="${ANDROID_KEY_PASSWORD:-$KEYSTORE_PASSWORD}"

if [ ! -f "$KEYSTORE_PATH" ]; then
  echo "Generating signing keystore at $KEYSTORE_PATH..."
  keytool -genkeypair -v \
    -keystore "$KEYSTORE_PATH" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA -keysize 2048 -validity 3650 \
    -storepass "$KEYSTORE_PASSWORD" \
    -keypass "$KEY_PASSWORD" \
    -dname "CN=RetailFlow BD, OU=Mobile, O=RetailFlow BD, L=Dhaka, S=Dhaka, C=BD"
fi

CLEAN_HOST="$(echo "$APP_HOST" | sed -E 's#^https?://##; s#/+$##')"
sed -i.bak "s#https://ais-pre-4emxxfzgbskeyfbcappz2s-674995918499.asia-southeast1.run.app#https://${CLEAN_HOST}#g" \
  "$SCRIPT_DIR/app/src/main/res/xml/shortcuts.xml"
rm -f "$SCRIPT_DIR/app/src/main/res/xml/shortcuts.xml.bak"

echo "Building RetailFlow BD signed APK for https://${CLEAN_HOST}..."
(
  cd "$SCRIPT_DIR"
  ANDROID_KEYSTORE_PATH="$KEYSTORE_PATH" \
  ANDROID_KEYSTORE_PASSWORD="$KEYSTORE_PASSWORD" \
  ANDROID_KEY_ALIAS="$KEY_ALIAS" \
  ANDROID_KEY_PASSWORD="$KEY_PASSWORD" \
  gradle assembleRelease \
    -PbackendHost="$CLEAN_HOST" \
    -PappVersionName="$VERSION_NAME" \
    -PappVersionCode="$VERSION_CODE" \
    --no-daemon
)

mkdir -p "$ROOT_DIR/public/downloads"
cp "$SCRIPT_DIR/app/build/outputs/apk/release/app-release.apk" "$ROOT_DIR/public/downloads/RetailFlow-BD.apk"

echo ""
echo "Success! Staged APK at: public/downloads/RetailFlow-BD.apk"
echo "SHA-256 fingerprint (copy into public/.well-known/assetlinks.json for full-screen TWA):"
keytool -list -v -keystore "$KEYSTORE_PATH" -alias "$KEY_ALIAS" -storepass "$KEYSTORE_PASSWORD" | grep -E "SHA256:" || true
