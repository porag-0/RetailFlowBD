# RetailFlow BD — Regression Test Report

**Execution Date:** 2026-12-31  
**Environment:** Linux container, Node.js, Vite 8, `tsx --test`

## Commands Executed & Results

| Check | Command / Tool | Result |
| --- | --- | --- |
| TypeScript Type Check | `lint_applet` (`tsc --noEmit`) | **PASS** (0 errors) |
| Production Build (SPA + PWA) | `compile_applet` (`npm run build`) | **PASS** (`Build succeeded - the applet is compiled`) |
| Firestore Rules Lint | `npx eslint firestore.rules` | **PASS** (0 errors, 0 warnings) |
| Firestore Rules Deploy | `deploy_firebase` | **PASS** (`Firestore rules deploy completed`) |
| Automated Unit & Accounting Tests | `npm test` (`tsx --test tests/*.test.ts`) | **PASS** (14/14 passing, 0 failing) |
| Live HTTP & Security Header Smoke Test | `curl` against `http://localhost:3000` | **PASS** (all checks matched expected status & body) |

## Unit Test Coverage (`14 / 14 passed`)

1. `parseWeightedBarcode` — EAN-13 scale weight & embedded price parsing
2. `calculateCartTotals` — item/order discounts, exclusive & inclusive VAT, COGS
3. `validateSplitPayments` — underpayment rejection & credit limit enforcement
4. `double-entry journals` — sale, PO receive, due payment, return & Trial Balance diff = 0
5. `computeWeightedAverageCost` — landed cost share allocation
6. `FEFO sorting and expiry blocking` — pharmacy batch ordering & expired rejection
7. `computeShiftExpectedCash` — drawer reconciliation math
8. `roundMoney` — symmetric positive/negative half-paisa rounding & NaN/Infinity guard (**new**)
9. `aggregateQtyByProduct` — deduplication of repeated product lines (**new**)
10. `buildReturnJournalLines` — proportional VAT Payable reversal & Trial Balance = 0 (**new**)
11. `opening balance sample data reconciliation` — exact match against `SAMPLE_PRODUCTS` (৳142,962), `SAMPLE_CUSTOMERS` (৳3,250), `SAMPLE_SUPPLIERS` (৳12,400) (**new**)
12. `normalizeWhatsAppPhone` — BD local, Bangla digits, and international E.164 normalization
13. `appendWhatsAppPhoneToNote` / `extractWhatsAppPhoneFromNote` — round-trip persistence
14. `buildWhatsAppReceiptText` / `buildWhatsAppUrl` — bilingual EN/বাংলা formatting & `wa.me` fallback

## Live API Smoke Verification

- `GET /api/health` → `200 OK` with `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `aiConfigured: true`.
- `GET /api/integrations/whatsapp/status` → `200 OK`.
- `POST /api/ai/assistant` (unauthenticated) → `401`.
- `POST /api/ai/forecast` (unauthenticated) → `401`.
- `POST /api/ai/invoice-ocr` (unauthenticated) → `401`.
- `POST /api/ai/anomalies` (unauthenticated) → `401`.
- `POST /api/integrations/whatsapp/send-receipt` (unauthenticated) → `401`.
- `POST /api/integrations/courier/quote` → `200 OK` (`manual_booking_mode`, `totalEstimatedFee: 60`).
- `POST /api/integrations/payments/verify-ref` → `200 OK` (`formatValid: true`, `manual_reconciliation_required`).
- Malformed JSON `POST /api/integrations/courier/quote` → `400` clean JSON (`{"error":"Invalid JSON request body."}`).

## Testing Limitations (Honest Disclosure)

- **Headless browser E2E (Playwright / Chromium):** Not executed in this container because no browser binary/driver is installed and authenticated Google Sign-In sessions cannot be driven autonomously. Live interactive UI flows with a signed-in Google account should be smoke-tested in the preview browser.
- **Live external carrier/messaging providers:** Meta WhatsApp Cloud API, Pathao/Steadfast/RedX APIs, and bKash/Nagad/Rocket merchant gateways are honestly configured in manual/fallback mode because production API credentials are not present in environment secrets.
