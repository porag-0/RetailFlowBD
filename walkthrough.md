# Security Summary

We completed a full stability and security audit of RetailFlow BD and resolved all verified high-priority issues across the backend server, database rules, financial transactions, and user interface.

### Protections Added
- **Protected AI Endpoints:** All four AI routes (`/api/ai/assistant`, `/api/ai/forecast`, `/api/ai/invoice-ocr`, `/api/ai/anomalies`) now require a signed-in verified account and apply per-user rate limiting (20 requests/minute), matching the WhatsApp receipt endpoint.
- **Tightened Database Permissions:** Updated `firestore.rules` so managers cannot change workspace billing/plan quotas, owners cannot alter system status/branch/user caps from the browser, and cashiers cannot modify product cost prices. Rules passed linting with zero issues and were deployed live.
- **Safer Account Switching:** Signing out now clears all cached store data from memory, and audit logs are cleared whenever a non-manager account loads a workspace.
- **Transaction & Accounting Integrity:** Prevented duplicate product lines from overwriting stock counts during checkout, returns, purchase receiving, and order fulfillment; blocked double refunds, double PO receiving, overpayments beyond open dues, expired-batch sales, and negative stock adjustments; synced store credit refunds with customer balances and reversed VAT proportionally; and fixed a ৳4,158 opening inventory balance mismatch in the starter sample data.
- **Server Hardening:** Added standard HTTP security headers (while keeping preview iframe embedding working), disabled server software fingerprinting, added timeouts for outbound Gemini and Meta API requests, safe JSON parsing for AI outputs, clean JSON error responses for invalid payloads, and graceful shutdown handling.
- **UI Reliability:** Added inline error feedback and double-submit protection across Inventory, Orders, Customers, Suppliers, Accounting, Shifts, Settings, and AI Assistant pages, enforced live stock ceilings on manual cart quantity edits, synced Settings fields when workspace data loads, and fixed dashboard sales chart sorting to exclude refunded sales.

### Dependency & Code Scan Notes
- A scan of `src/` and `server.ts` found zero unsafe HTML/script injection patterns.
- `bun audit` reported 0 critical/high issues and 5 build/lint-time transitive advisories (4 moderate, 1 low) in `glob` and `minimatch` inside `vite-plugin-pwa`, `eslint`, and `@firebase/eslint-plugin-security-rules`. Major-version forced overrides were skipped to preserve build stability.

### Residual External Items
- Background WhatsApp delivery and live courier/MFS settlement require merchant API credentials in **Settings → Secrets**; manual one-click/reconciliation fallbacks work cleanly without them.
- Interactive authenticated browser E2E testing (Google Sign-In flows) was not executed because no headless browser driver is installed in this container.

---

## PoC Verification

### 1. Build, Typecheck, Rules Lint & Unit Tests
- `lint_applet` (`tsc --noEmit`) — **PASS** (0 errors).
- `compile_applet` (`npm run build`) — **PASS** (`Build succeeded - the applet is compiled`).
- `npx eslint firestore.rules` — **PASS** (0 errors, 0 warnings).
- `deploy_firebase` — **PASS** (`Firestore rules deploy completed`).
- `npm test` (`tsx --test tests/*.test.ts`) — **PASS** (14/14 passing, 0 failing), including new tests for symmetric rounding, duplicate SKU aggregation, proportional VAT reversal, and dynamic sample data opening balance reconciliation (`৳142,962` inventory, `৳3,250` AR, `৳12,400` AP, Trial Balance difference = `0`).

### 2. Live HTTP & Access Control Verification (`http://localhost:3000`)
- `GET /api/health` → **HTTP 200** with `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, and no `X-Powered-By` or `X-Frame-Options` header.
- `GET /api/integrations/whatsapp/status` → **HTTP 200**.
- Unauthenticated `POST` to `/api/ai/assistant`, `/api/ai/forecast`, `/api/ai/invoice-ocr`, `/api/ai/anomalies`, and `/api/integrations/whatsapp/send-receipt` → **HTTP 401** on all 5 endpoints.
- `POST /api/integrations/courier/quote` (Pathao, Inside Dhaka, 1kg, COD 1000) → **HTTP 200** (`totalEstimatedFee: 60`, `mode: "manual_booking_mode"`).
- `POST /api/integrations/payments/verify-ref` (bKash, `9K3L2M8P`) → **HTTP 200** (`formatValid: true`, `settlementStatus: "manual_reconciliation_required"`).
- Malformed JSON body `POST /api/integrations/courier/quote` → **HTTP 400** (`{"error":"Invalid JSON request body."}` — no HTML stack trace).
