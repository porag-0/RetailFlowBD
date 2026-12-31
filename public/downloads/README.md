# Android APK Download Directory

Place your compiled, signed Android APK file here with the exact filename:

`public/downloads/RetailFlow-BD.apk`

Once a valid signed APK file (`>= 100 KB`) exists at that path (and the app is rebuilt/redeployed), the server endpoint `/api/app/apk-status` automatically detects it, `/api/app/download-apk` serves it directly as an Android installer download, and the website's **Install App** button becomes a one-click direct APK download.

To build the real APK from the included Java + Gradle project (`/android`), run `./android/build-apk.sh` on a machine with Java 17 + Gradle + Android SDK, or run the **Build RetailFlow BD Android APK** workflow on GitHub Actions.
