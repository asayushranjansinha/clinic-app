#!/bin/zsh
# Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

# Builds a clinic's Android app as one file that can be sent to people.
# Needs EXPO_PUBLIC_CLINIC_NAME, EXPO_PUBLIC_API_URL, CLINIC_APP_ID and SIGNING_DIR.
set -euo pipefail
cd "${0:a:h}/.."
: "${EXPO_PUBLIC_CLINIC_NAME:?}" "${EXPO_PUBLIC_API_URL:?}" "${CLINIC_APP_ID:?}" "${SIGNING_DIR:?}"
export EXPO_PUBLIC_CLINIC_NAME EXPO_PUBLIC_API_URL CLINIC_APP_ID EXPO_NO_TELEMETRY=1 EXPO_NO_GIT_STATUS=1
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"

# Phones accept an update only when it is signed with the same key, so the key is made once and kept.
key="$SIGNING_DIR/app.jks" password_file="$SIGNING_DIR/password"
if [[ ! -e $key ]]; then
  (umask 077; mkdir -p "$SIGNING_DIR"; openssl rand -hex 24 > "$password_file")
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$key" -storepass:file "$password_file" -alias app \
    -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=$EXPO_PUBLIC_CLINIC_NAME"
  chmod 600 "$key"
fi

npx expo prebuild -p android --clean --no-install
cd android
# Through the environment, so the password never shows in the list of running programs.
signing=ORG_GRADLE_PROJECT_android.injected.signing
env "$signing.store.file=$key" "$signing.store.password=$(<"$password_file")" \
  "$signing.key.alias=app" "$signing.key.password=$(<"$password_file")" \
  ./gradlew :app:assembleRelease --max-workers=8 -PreactNativeArchitectures="${ARCHITECTURES:-arm64-v8a,armeabi-v7a}"

mkdir -p ../dist
file="../dist/${CLINIC_APP_ID##*.}.apk"
cp app/build/outputs/apk/release/app-release.apk "$file"
"$(ls -d "$ANDROID_HOME"/build-tools/* | tail -1)/apksigner" verify --print-certs "$file" | head -2
ls -lh "$file"
