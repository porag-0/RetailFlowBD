# RetailFlow BD — Downloadable Android APK Guide

RetailFlow BD uses a **Trusted Web Activity (TWA)** architecture so the Android APK connects directly to the **exact same backend (`server.ts` `/api/*`)**, **Firebase Authentication**, and **Cloud Firestore database** (`projectId: firm-implement-76pck`, `databaseId: ai-studio-retailflowbd-53450cf9-e5bd-446c-8c40-69978dcac31b`). Every sale, stock change, Bakir Khata ledger update, and WhatsApp receipt syncs **instantly in both directions** between the web app and the Android APK.

> **Why isn't an `.apk` binary already stored inside this repo?**
> This cloud web environment does not include the Java JDK, Gradle, or Android SDK required to compile signed Android binaries. The repository now includes everything needed to produce a real signed `.apk` in ~2 minutes via **PWABuilder** or the included **GitHub Actions workflow**.

---

## Option 1 — Fastest Downloadable APK (No Code, ~2 Minutes)

1. Publish your RetailFlow BD app so you have a live HTTPS URL (for example, your current shared URL:
   `https://ais-pre-4emxxfzgbskeyfbcappz2s-674995918499.asia-southeast1.run.app`).
2. Open **[https://www.pwabuilder.com](https://www.pwabuilder.com)** in your browser.
3. Paste your live HTTPS URL and click **Start**.
4. Click **Package for stores → Android → Download**.
5. Unzip the downloaded package — you get:
   - **`app-release-signed.apk`** (install directly on Android phones)
   - **`app-release-bundle.aab`** (upload to Google Play Store)
   - **`assetlinks.json`** (Digital Asset Links fingerprint file)

---

## Option 2 — Automated APK Build via GitHub Actions

This repository includes:
- `/twa-manifest.json` — pre-configured for `bd.retailflow.app`
- `/.github/workflows/build-android-apk.yml` — installs Java 17, Android SDK, and Bubblewrap CLI automatically

Steps:
1. Sync/push this project to GitHub.
2. In your GitHub repo, go to **Actions → Build RetailFlow BD Android APK → Run workflow**.
3. (Optional) Pass your custom published domain in `app_host` (without `https://`).
4. When the workflow finishes (~2–4 minutes), download **`RetailFlow-BD-Android-APK`** from the run's **Artifacts** section and extract `app-release-signed.apk`.

For permanent Google Play signing (recommended for production), add these GitHub repository secrets before running the workflow:
- `ANDROID_KEYSTORE_BASE64` — base64-encoded release `.keystore` file
- `ANDROID_KEYSTORE_PASSWORD` — keystore password
- `ANDROID_KEY_PASSWORD` — key password

*(If those secrets are omitted, the workflow generates a temporary signing key so you can still download and sideload a test APK immediately.)*

---

## Removing the Browser Bar Inside the APK (Digital Asset Links)

Once you have the SHA-256 fingerprint from PWABuilder or the GitHub Actions log, create:

`public/.well-known/assetlinks.json`

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "bd.retailflow.app",
      "sha256_cert_fingerprints": [
        "REPLACE_WITH_YOUR_SHA256_FINGERPRINT"
      ]
    }
  }
]
```

Redeploy the web app. Android Chrome will verify the file and open RetailFlow BD **100% full-screen with no URL bar**.

---

## Enabling the Direct "Download Android APK" Button Inside the Website

The website already includes live endpoints (`/api/app/apk-status` and `/api/app/download-apk`) and a Settings download card. Activate the button using **either** method:

1. **Host inside the app:** Save your signed `.apk` at `public/downloads/RetailFlow-BD.apk` (must be ≥ 100 KB) and rebuild/redeploy. It will be served with `Content-Type: application/vnd.android.package-archive`.
2. **Host externally (GitHub Releases / Cloud Storage):** Set `ANDROID_APK_URL` to your direct `https://...` `.apk` link in **Settings → Secrets**.

Once either is configured, the **Download Android APK** button in **Settings** activates automatically with no extra code changes.

---

## How Web ↔ Android Data Exchange Works

- **Same Database:** Both web and APK read/write the exact same Firestore database and tenant documents (`tenants/{tenantId}/...`) with live `onSnapshot` / transaction sync.
- **Same API Backend:** All `/api/ai/*`, `/api/integrations/whatsapp/*`, courier quotes, and MFS verification calls go straight to the same Express server with the signed-in Firebase ID token.
- **Same Account:** Staff sign in with the exact same Google account and role permissions on both devices.
- **Auto-Updates:** UI, bug fixes, and new features deployed to the web app appear automatically inside the APK without requiring users to reinstall a new `.apk`.
