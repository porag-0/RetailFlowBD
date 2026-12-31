# RetailFlow BD — Security Audit Report

**Audit Date:** 2026-12-31  
**Status:** Hardened & deployed (rules + server + client).

## Findings Resolved

1. **Unauthenticated AI API access (High → Fixed):** All four `/api/ai/*` endpoints now enforce verified Firebase Bearer token authentication (`emailVerified == true`) and per-user rate limiting (20 requests/minute). Client requests in `AiAssistantPage.tsx` attach fresh Firebase ID tokens.
2. **Tenant quota & product cost tampering in Firestore rules (High → Fixed):** Managers can no longer alter `planId`, `status`, `maxBranches`, or `maxUsers`. Owners can manage `planId` only (with `status`, `maxBranches`, `maxUsers` immutable from client). Cashiers can update only `stockQty` and `reservedQty` on products; `costPrice` adjustments are restricted to `owner`, `manager`, and `inventory_clerk`. Rules passed ESLint with 0 issues and were deployed live.
3. **Shared-device logout data leakage (High → Fixed):** `logout()` now clears every tenant state slice (`customers`, `suppliers`, `orders`, `journals`, `accounts`, `shifts`, `tickets`, `returns`, `ledgerEntries`, `purchaseOrders`, `serials`, `stockMovements`, `members`, `auditLogs`, `activeBranchId`, `errorBanner`). Non-manager sessions clear `auditLogs` on load.
4. **Server response hardening (Medium → Fixed):** Disabled `x-powered-by`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (omitting `X-Frame-Options` so embedded preview framing works). Added request timeouts on Firebase Auth lookup, Gemini calls, and Meta Graph API calls, safe JSON parsing for AI outputs, generic 500 responses with no stack traces, and clean 400/413 JSON errors for bad/oversized payloads.
5. **Client-side sink & secret scan:** Searched `src/` and `server.ts` for `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval(`, and `new Function` — **0 matches**. No API keys or secrets are hardcoded in source files or bundled into client code.

## Dependency Audit (`bun audit`)

- **Critical / High:** 0
- **Moderate / Low (build & lint dev tooling only):**
  - `glob@11.1.0` (2 moderate, 1 low) via `vite-plugin-pwa > workbox-build > glob`
  - `minimatch@11.0.31, 5.1.9, 10.2.6` (2 moderate) via `eslint`, `@firebase/eslint-plugin-security-rules`, and `workbox-build`
- Forced major-version overrides were intentionally avoided to prevent breaking Vite/PWA/ESLint builds. These packages do not execute on incoming user HTTP requests in production runtime.
