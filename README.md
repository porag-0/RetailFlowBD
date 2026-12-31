# RetailFlow BD

**Live App:** [https://retailflow-bd.ai.studio](https://retailflow-bd.ai.studio)

A bilingual (**English & বাংলা**) multi-branch retail POS, inventory intelligence, double-entry accounting, Bakir Khata (credit ledger), WhatsApp digital receipt, Bangladesh courier/payment operations, and AI-assisted analytics platform — with an installable **PWA** and companion **Android APK (`bd.retailflow.app`)** sharing the exact same backend and Firebase database.

---

## Key Features

- **POS & Billing** — Barcode/EAN-13/weighted-scale & IMEI scanning, FEFO expiry blocking, item/order discounts, VAT inclusive/exclusive math, split tenders (`Cash`, `bKash`, `Nagad`, `Rocket`, `Card`, `Bank`, and customer credit/Baki), held/suspended tickets, customer-facing display preview, and keyboard shortcuts (`F2`, `F4`, `F9`).
- **Inventory Intelligence** — Multi-mode SKU catalog (Grocery, Pharmacy/Batch/FEFO, Electronics/IMEI/Warranty, Clothing/Variants, Hardware), stock adjustments, serial tracking, and movement history.
- **Bakir Khata (Customers & Credit)** — Customer directory, credit limits, loyalty points, due collection journal postings, and bKash/Nagad/Rocket TrxID format validation.
- **Suppliers & Purchase Orders** — Supplier directory, payable balances, PO creation with landed cost allocation, and stock receiving.
- **Omnichannel Orders & Couriers** — Facebook, Instagram, Messenger, Website, and Phone orders with stock reservation, tracking IDs, and Pathao / Steadfast / RedX / In-house tariff estimates.
- **Double-Entry Accounting** — Balanced journal postings, trial balance variance tracking, expense recording, and revenue/COGS reporting.
- **Shifts, Cash Drawer & Returns** — Shift open/close float reconciliation, cash in/out tracking, and invoice refund/return reversals.
- **WhatsApp Digital Receipts** — Bilingual `80mm`, `58mm`, and `A4` receipt views, downloadable/shareable JPG receipts, one-click WhatsApp link sharing, and optional silent background sending via Meta WhatsApp Business Cloud API.
- **AI Business Suite** — Grounded read-only business Q&A, demand forecasting & reorder recommendations, supplier invoice OCR extraction, and anomaly review reports (server-side Gemini API proxy, gated by verified Firebase ID tokens).
- **Real-Time Sync & Offline Resilience** — Firestore persistent multi-tab cache, live `onSnapshot` listeners across devices, and an offline POS queue that syncs automatically when connectivity returns.
- **Bilingual Web + PWA + Android APK** — Dynamic English/Bangla UI and receipts, light/dark themes, 4 quick shortcuts (`Dashboard`, `POS`, `Inventory`, `Customers`), and direct APK download from Settings.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, Recharts, Lucide icons, `vite-plugin-pwa`
- **Backend:** Express 4 (`server.ts`), Zod validation, `@google/genai` (server-side AI proxy)
- **Auth & Database:** Firebase Authentication (Google Sign-In) & Cloud Firestore (`firestore.rules` with security lint rules)
- **Android Companion:** Native Java 17 + Gradle Trusted Web Activity (`bd.retailflow.app`, `minSdk 24`, `targetSdk 35`) with Bangla/English resources, home-screen shortcuts, and an offline `/api/health` fallback screen

---

## Project Structure

```text
.
├── src/
│   ├── components/       # AuthGate, ReceiptModal, PWAInstallButton
│   ├── hooks/            # useRetailStore (Firestore sync + offline queue)
│   ├── lib/              # firebase, i18n, retailEngine, receiptImage, whatsapp
│   ├── pages/            # Dashboard, POS, Inventory, Customers, Suppliers,
│   │                     # Orders, Accounting, Shifts, AI Assistant, Settings
│   ├── types/            # Shared TypeScript retail models
│   └── App.tsx           # Shell, routing (?tab=), theme & shortcut sync
├── android/              # Native Java + Gradle Android project & build-apk.sh
├── public/
│   ├── .well-known/      # Digital Asset Links (assetlinks.json) for TWA
│   └── downloads/        # Staged RetailFlow-BD.apk for direct download
├── tests/                # Unit tests (retail engine & WhatsApp helpers)
├── docs/                 # Audits, roadmap, security & Android APK guides
├── server.ts             # Express API + static/Vite server
├── firestore.rules       # Firestore security rules
├── firebase-blueprint.json
├── firebase-applet-config.json
├── twa-manifest.json
└── .env.example
```

---

## Local Development

### Prerequisites
- **Node.js 20+** and **npm**
- *(Optional for Android builds)* **Java 17**, **Gradle 8.x**, and **Android SDK** (`platform-tools`, `platforms;android-35`, `build-tools;35.0.0`)

### Setup & Run
1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file from `.env.example` and configure your keys:
   ```bash
   cp .env.example .env
   ```
3. Start the full-stack dev server (Express API + Vite middleware on port `3000`):
   ```bash
   npm run dev
   ```
4. Open `http://localhost:3000`.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start development server (`tsx server.ts`) on port `3000` |
| `npm run build` | Build production frontend & PWA bundle into `dist/` |
| `npm start` | Start Express production server (`NODE_ENV=production`) |
| `npm test` | Run unit tests (`tsx --test tests/*.test.ts`) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |

---

## Environment Variables

See `.env.example` for the full template. Never commit `.env` or secret keys.

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For AI routes | Server-side Gemini API key used by `/api/ai/*` |
| `APP_URL` | Recommended | Public HTTPS URL of your deployed app |
| `PORT` | Auto on hosts | Server port (defaults to `3000`) |
| `WHATSAPP_ACCESS_TOKEN` | Optional | Meta WhatsApp Business Cloud API token for background receipts |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional | Meta WhatsApp Business sender phone number ID |
| `WHATSAPP_GRAPH_VERSION` | Optional | Graph API version (defaults to `v21.0`) |
| `ANDROID_APK_URL` | Optional | External HTTPS download URL for `RetailFlow-BD.apk` (fallback if `public/downloads/RetailFlow-BD.apk` is absent) |

---

## Backend API Overview

All unknown `/api/*` paths return HTTP `404` JSON. Full specification: `GET /api/docs/openapi.json`.

| Endpoint | Method | Auth | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Service health & AI configuration check |
| `/api/docs/openapi.json` | `GET` | Public | OpenAPI 3.1 specification |
| `/api/integrations/courier/quote` | `POST` | Public | Pathao / Steadfast / RedX / In-house delivery estimate |
| `/api/integrations/payments/verify-ref` | `POST` | Public | bKash / Nagad / Rocket TrxID format validation |
| `/api/integrations/whatsapp/status` | `GET` | Public | Checks whether background WhatsApp Cloud API is configured |
| `/api/integrations/whatsapp/send-receipt` | `POST` | Firebase Bearer | Sends WhatsApp receipt via Meta Cloud API |
| `/api/ai/assistant` | `POST` | Firebase Bearer | Grounded business Q&A |
| `/api/ai/forecast` | `POST` | Firebase Bearer | Demand forecast & reorder recommendations |
| `/api/ai/invoice-ocr` | `POST` | Firebase Bearer | Supplier invoice image OCR extraction |
| `/api/ai/anomalies` | `POST` | Firebase Bearer | Executive summary & anomaly review alerts |
| `/api/app/apk-status` | `GET` | Public | Checks whether a downloadable APK is available |
| `/api/app/download-apk` | `GET` | Public | Serves `public/downloads/RetailFlow-BD.apk` or redirects to `ANDROID_APK_URL` |
| `/.well-known/assetlinks.json` | `GET` | Public | Digital Asset Links for verified Android TWA |

---

## Deployment Guide

### Option 1: Live AI Studio Deployment
- Open the live app at **[https://retailflow-bd.ai.studio](https://retailflow-bd.ai.studio)**.
- Use the **Publish** panel in AI Studio to update the live hosted instance, and configure optional secrets (`WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`) in **Settings → Secrets**.

### Option 2: Self-Host on Railway (Recommended for Express Backend)
Because `server.ts` runs a persistent Express server serving both `/api/*` endpoints and `dist/`, **Railway** works directly without refactoring:

1. Push this repository to GitHub. (`android/*.keystore` and `.env*` are gitignored; `public/downloads/RetailFlow-BD.apk` and `firebase-applet-config.json` stay included.)
2. In **Railway → New Project → Deploy from GitHub repo**, select this repository.
3. Configure service settings:
   - **Build Command:** `npm ci --include=dev && npm run build` *(includes `devDependencies` because `tsx` is currently listed there)*
   - **Start Command:** `npm start`
   - **Healthcheck Path:** `/api/health`
4. Add environment variables in **Variables**:
   - `NODE_ENV=production`
   - `GEMINI_API_KEY=<your key>`
   - `APP_URL=https://<your-railway-domain>.up.railway.app`
   - Optional: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_GRAPH_VERSION=v21.0`
   - Leave `PORT` unset (Railway injects it automatically).
5. **Firebase Authorized Domains:** In Firebase Console → **Authentication → Settings → Authorized domains**, add your deployed domain (e.g., `retailflow-bd.ai.studio` or `<your-domain>.up.railway.app`) so Google Sign-In works on both web and Android.
6. Verify live endpoints:
   - `https://<your-host>/api/health` → HTTP `200`
   - `https://<your-host>/.well-known/assetlinks.json` → HTTP `200`

### Note on Vercel
Vercel uses serverless functions rather than a persistent `app.listen(...)` Express process. Deploying to Vercel requires adapting `server.ts` into serverless handler functions under `/api/`.

---

## Android APK (`bd.retailflow.app`)

The Android app in `/android` is a signed Trusted Web Activity pointing to the live HTTPS backend so web and mobile share the same accounts, roles, APIs, and Cloud Firestore database.

- **Rebuild for your live domain** (for example `retailflow-bd.ai.studio` or your Railway domain):
  ```bash
  ./android/build-apk.sh retailflow-bd.ai.studio 1.1.1 3
  ```
  This builds the signed release APK, updates `android/app/src/main/res/xml/shortcuts.xml`, and copies the binary to `public/downloads/RetailFlow-BD.apk`.
- **Digital Asset Links:** Keep the signing certificate SHA-256 fingerprint synced in `public/.well-known/assetlinks.json` so the app launches full-screen without a browser URL bar.
- **Alternative builds:** Open `/android` in Android Studio or run the GitHub Actions workflow. See [`android/README.md`](./android/README.md) and [`docs/ANDROID_APK_GUIDE.md`](./docs/ANDROID_APK_GUIDE.md) for full details.

---

## Testing & Verification

```bash
# Unit tests (retail math, double-entry accounting, FEFO, WhatsApp helpers)
npm test

# TypeScript check
npm run lint

# Firestore security rules lint
npx eslint firestore.rules

# Production build (frontend + PWA service worker)
npm run build
```

---

## Documentation Index

- [`android/README.md`](./android/README.md) — Android Java + Gradle project guide
- [`docs/ANDROID_APK_GUIDE.md`](./docs/ANDROID_APK_GUIDE.md) — APK signing, shortcuts & TWA setup
- [`docs/ARCHITECTURE_AUDIT.md`](./docs/ARCHITECTURE_AUDIT.md) — System architecture overview
- [`docs/SECURITY_AUDIT_REPORT.md`](./docs/SECURITY_AUDIT_REPORT.md) — Security audit & hardening notes
- [`docs/PRODUCTION_READINESS_REPORT.md`](./docs/PRODUCTION_READINESS_REPORT.md) — Launch readiness checklist
- [`docs/COMPETITIVE_GAP_ANALYSIS.md`](./docs/COMPETITIVE_GAP_ANALYSIS.md) — Market comparison
- [`docs/PRODUCT_UPGRADE_ROADMAP.md`](./docs/PRODUCT_UPGRADE_ROADMAP.md) — Planned feature roadmap
