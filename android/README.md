# RetailFlow BD — Native Android Java + Gradle Project

This `/android` folder is a complete **Android Studio Java + Gradle** project (`bd.retailflow.app`) connected directly to the **exact same backend**, **Firebase Auth**, and **Cloud Firestore database** as the RetailFlow BD web application.

## Why It Uses Trusted Web Activity (TWA)
- **Google Sign-In works natively:** Google blocks OAuth inside embedded `WebView`s (`disallowed_useragent`). Using Chrome-backed TWA lets owners and cashiers sign in with their exact same Google account and role permissions.
- **Same backend & real-time sync:** Every POS bill, inventory update, Bakir Khata entry, and WhatsApp JPG receipt reads/writes the exact same `server.ts` `/api/*` endpoints and Firestore database (`firm-implement-76pck` / `ai-studio-retailflowbd-53450cf9-e5bd-446c-8c40-69978dcac31b`).
- **Native Android features:** Includes Bangla/English localized resources (`values/` & `values-bn/`), an offline health-check fallback screen (`OfflineFallbackActivity.java`), Android home-screen shortcuts (`বিক্রয় / POS` and `মজুদ / Stock`), and HTTPS-only transport (`usesCleartextTraffic="false"`).
- **Zero-reinstall updates:** Changes deployed to the web app show up automatically inside the Android app.

## Project Structure
- `settings.gradle`, `build.gradle`, `gradle.properties` — Root Gradle 8.7 / AGP 8.7.3 setup (Java 17, compileSdk 35, minSdk 24)
- `app/build.gradle` — Injects `BACKEND_HOST`, `BASE_URL`, `API_HEALTH_URL`, and Firebase project metadata (override via `-PbackendHost=your-domain.com`)
- `app/src/main/java/bd/retailflow/app/BackendConfig.java` — Central backend constants (no private secrets)
- `app/src/main/java/bd/retailflow/app/MainActivity.java` — Connectivity router & HTTPS deep link entry
- `app/src/main/java/bd/retailflow/app/TwaLauncherActivity.java` — Full-screen Trusted Web Activity launcher
- `app/src/main/java/bd/retailflow/app/OfflineFallbackActivity.java` — Native offline/retry screen probing `/api/health`

## Option A — Build in Android Studio
1. Open the **`/android`** folder in **Android Studio** (Ladybug or newer with JDK 17).
2. Let Gradle sync.
3. Click **Build → Generate Signed App Bundle / APK → APK**.
4. To target a custom domain, pass `-PbackendHost=pos.yourstore.com` in Gradle arguments.

## Option B — Build Signed APK Automatically on GitHub Actions
1. Push/sync this repository to GitHub.
2. Open **Actions → Build RetailFlow BD Android APK → Run workflow**.
3. The workflow compiles `/android` using **Java 17 + Gradle + Android SDK**, signs the APK, and uploads **`RetailFlow-BD.apk`** and **`app-release.aab`** under **Artifacts**.
4. Optional GitHub Secrets for permanent release signing:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS` (default: `retailflow`)
   - `ANDROID_KEY_PASSWORD`

## Enable the In-App Download Button
Once built, copy `RetailFlow-BD.apk` to `public/downloads/RetailFlow-BD.apk` (≥ 100 KB) or set `ANDROID_APK_URL` in **Settings → Secrets**. The **Download Android APK** button in Settings activates automatically.
