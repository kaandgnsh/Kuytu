# Kuytu Android (APK)

Kuytu Android uses Mozilla GeckoView (Firefox ESR mobile engine) with Kuytu's branding, privacy defaults, and built-in WebExtensions (`gecko/newtab`, `extension/`).

## Prerequisites (Arch / CachyOS)

Building a signed or debug Android APK requires the Android SDK, Build-Tools, and Gradle (approx. 3–4 GB download):

```bash
yay -S android-sdk android-sdk-cmdline-tools-latest android-sdk-build-tools android-sdk-platform-tools gradle jdk17-openjdk
export ANDROID_HOME=/opt/android-sdk
sdkmanager "platforms;android-35" "build-tools;35.0.0"
```

## Build

```bash
bash scripts/android-build-apk.sh
```

The script checks the toolchain, bundles Kuytu's extensions into `android/app/src/main/assets/extensions/`, and runs `./gradlew assembleDebug` (or `gradle assembleDebug`) to output `dist/android/kuytu-android-debug.apk`.
