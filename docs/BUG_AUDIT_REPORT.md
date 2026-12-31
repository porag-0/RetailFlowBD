# RetailFlow BD — Baseline Bug Audit Report

**Audit Date:** 2026-12-31  
**Scope:** Full-repository static audit, architecture review, database/transaction review, security audit, and dependency audit performed **before** making code modifications.  
**Stack:** React 19, Vite 8, TypeScript 7, Tailwind CSS v4, Express 4 (`server.ts`), Firebase Auth + Firestore (`ai-studio-retailflowbd-53450cf9-e5bd-446c-8c40-69978dcac31b`), `vite-plugin-pwa`, `tsx` / `node:test`.

---

## Baseline Health Summary

| Severity | Count | Summary |
| --- | ---: | --- |
| **P0 — Critical** | 9 | Unauthenticated AI endpoints, duplicate SKU overwrites in transactions, return double-refund & AR/VAT corruption, missing PO/order idempotency guards, sale transaction validation gaps, incomplete logout state reset, overpayment ledger mismatch, Firestore rules privilege escalation |
| **P1 — High** | 7 | Non-transactional shift cash/close & stock adjustment races, silent unhandled promises & missing loading/error states across pages, dashboard chart bug, Express error/timeout/header/shutdown hardening, POS manual qty ceiling, negative `roundMoney` rounding asymmetry, AI forecast counting refunded sales & missing upload error/size checks |
| **P2 — Medium** | 3 | Settings org form sync on async tenant load, inactive products included in stock valuation, branch-scoped filtering review |
| **Dependency Advisories** | 5 (4 mod, 1 low) | Transitive build-time packages (`glob`, `minimatch`) via `vite-plugin-pwa`, `eslint`, and `@firebase/eslint-plugin-security-rules`; 0 critical/high |

**Dangerous DOM Sinks Scan:** `grep -rnIE 'dangerouslySetInnerHTML|innerHTML|outerHTML|document\.write|eval\(|new Function' src/ server.ts` returned **0 matches**.

---

## P0 — Critical Issues

### BUG-001: Unauthenticated AI endpoints & missing rate limiting
- **Location:** `server.ts` (`/api/ai/assistant`, `/api/ai/forecast`, `/api/ai/invoice-ocr`, `/api/ai/anomalies`) & `src/pages/AiAssistantPage.tsx` (lines 94, 126, 156, 177)
- **Root Cause:** Unlike `/api/integrations/whatsapp/send-receipt`, none of the four `/api/ai/*` endpoints enforce `verifyFirebaseBearer` or per-user rate limiting. The client calls them without an `Authorization: Bearer <ID token>` header.
- **Impact:** Any unauthenticated caller can invoke paid Gemini API endpoints and exhaust quota/billing.
- **Fix Plan:** Require `verifyFirebaseBearer` and per-UID rate limiting (`allowAiRequest`) on all four `/api/ai/*` routes; attach fresh Firebase ID token in `AiAssistantPage.tsx`.

### BUG-002: Duplicate `productId` overwrite bug inside Firestore transactions
- **Location:** `src/hooks/useRetailStore.ts` (`completeSale`, `processReturn`, `receivePurchaseOrder`, `createOrder`, `updateOrder`)
- **Root Cause:** Each transaction loops over line items and calls `tx.get(prodRef)` / `tx.update(prodRef)` per line. When the same `productId` appears more than once (e.g., two serialized phones with distinct IMEIs, split lines, or duplicate PO lines), every `tx.update` computes from the pre-transaction snapshot, so only the last line's stock delta persists (and weighted average cost is miscomputed).
- **Impact:** Silent inventory overstatement/understatement and wrong COGS valuation.
- **Fix Plan:** Aggregate quantities (and purchase cost/landed share) per unique `productId` in a `Map` before reading each product doc once and issuing a single `tx.update` per document.

### BUG-003: `processReturn` double-refund race, stale shift cash, missing AR/ledger sync, and VAT reversal gap
- **Location:** `src/hooks/useRetailStore.ts` (`processReturn`), `src/lib/retailEngine.ts` (`buildReturnJournalLines`)
- **Root Cause:**
  1. Never executes `tx.get(saleRef)` inside the transaction to confirm `sale.status !== 'refunded'`.
  2. When `refundMethod === 'store_credit'`, journal credits `1100 Accounts Receivable` without decrementing `customer.balanceDue` or inserting a `ledgerEntries` record.
  3. Updates `activeShift.expectedCash` using stale React state instead of reading `shiftRef` inside the transaction and checking `status === 'open'`.
  4. `buildReturnJournalLines` debits 100% of `refundAmount` to `4020 Sales Returns & Allowances` instead of proportionally reversing `2100 VAT Payable`.
- **Impact:** Double-clicking refund can double-refund cash and double-restock items; Bakir Khata diverges from the General Ledger; VAT Payable is overstated after returns.
- **Fix Plan:** Read `saleRef`, `custRef`, `shiftRef`, and all unique `prodRefs` via `tx.get` before any write; block already-refunded sales; decrement `balanceDue` + add `ledgerEntries` on `store_credit`; compute proportional `vatReversal` in `buildReturnJournalLines`.

### BUG-004: `receivePurchaseOrder` missing idempotency/status guard
- **Location:** `src/hooks/useRetailStore.ts` (`receivePurchaseOrder`)
- **Root Cause:** Does not `tx.get(poRef)` inside the transaction to reject POs already marked `received` or `cancelled`.
- **Impact:** Double-clicking "Receive Stock" doubles inventory, doubles `supplier.balancePayable`, and doubles accounting entries.
- **Fix Plan:** Read `poRef` inside `runTransaction` and reject if `status === 'received' || status === 'cancelled'`.

### BUG-005: `updateOrder` missing status transition guard & missing delivery stock movements
- **Location:** `src/hooks/useRetailStore.ts` (`updateOrder`) & `src/pages/OrdersPage.tsx`
- **Root Cause:** Reads stale client `order.status` instead of `tx.get(orderRef)` inside the transaction, enabling double stock release or double deduction. Also skips `stockMovements` audit entries on delivery and allows invalid post-cancellation/post-delivery transitions.
- **Impact:** Reserved/available stock corruption and incomplete inventory audit trail.
- **Fix Plan:** Read `orderRef` atomically, enforce strict status transition rules, aggregate quantities per unique `productId`, and record `stockMovements` when delivering.

### BUG-006: `completeSale` transaction integrity gaps
- **Location:** `src/hooks/useRetailStore.ts` (`completeSale`)
- **Root Cause:**
  1. Does not re-validate customer `creditLimit` against fresh `custSnap.data().balanceDue` inside transaction.
  2. Does not re-check `isExpiredDate(data.expiryDate)` inside transaction.
  3. Does not verify serial/IMEI doc availability via `tx.get` inside transaction (two cashiers can sell the same IMEI concurrently).
  4. Does not verify `qty > 0`, finite amounts, or payment total consistency inside transaction.
  5. Idempotent replay returns a newly generated `invoiceNo` instead of the existing persisted `invoiceNo`.
  6. Offline sale path overwrites `params.note`, losing embedded `WA: <phone>` metadata.
- **Impact:** Credit-limit bypass, expired pharmacy product sales, duplicate IMEI assignment, wrong receipt invoice number on retry, lost WhatsApp phone on offline recovery.
- **Fix Plan:** Enforce all checks inside `runTransaction` (all reads before writes), return stored `invoiceNo` on replay, preserve `params.note` offline.

### BUG-007: Incomplete state reset on `logout()` & `auditLogs` retention
- **Location:** `src/hooks/useRetailStore.ts` (`logout`, `loadTenantData`)
- **Root Cause:** `logout()` only resets a subset of slices (`userProfile`, `tenant`, `member`, `branches`, `products`, `sales`), leaving `customers`, `suppliers`, `orders`, `journals`, `accounts`, `shifts`, `tickets`, `returns`, `ledgerEntries`, `purchaseOrders`, `serials`, `stockMovements`, `members`, `auditLogs`, `activeBranchId`, and `errorBanner` in memory across account switches. `loadTenantData` also fails to clear `auditLogs` for non-manager/owner members.
- **Impact:** Cross-account in-memory data leakage on shared POS devices.
- **Fix Plan:** Reset every tenant state slice on logout and clear `auditLogs` whenever the signed-in role lacks manager/owner access.

### BUG-008: `recordDuePayment` silently clamps balance while posting full journal amount
- **Location:** `src/hooks/useRetailStore.ts` (`recordDuePayment`)
- **Root Cause:** Clamps `balanceDue`/`balancePayable` with `Math.max(0, cur - safeAmt)` while still posting full `safeAmt` to `ledgerEntries` and `journalEntries`.
- **Impact:** Overpayments silently break reconciliation between Bakir Khata / Supplier Payables and the Trial Balance.
- **Fix Plan:** Reject payments exceeding the live open balance (with `0.01` floating-point tolerance) inside the transaction.

### BUG-009: `firestore.rules` privilege escalation on tenant SaaS fields & cashier product edits
- **Location:** `firestore.rules` (tenant `update` and product `update` rules)
- **Root Cause:** Managers can update SaaS billing/quota fields (`planId`, `status`, `maxBranches`, `maxUsers`) on the tenant document; cashiers can modify product master/cost fields if updating product docs directly.
- **Impact:** Unauthorized self-upgrade of SaaS quotas or tampering with product `costPrice`/COGS.
- **Fix Plan:** Restrict `planId`, `status`, `maxBranches`, `maxUsers` edits to prevent manager self-escalation, tighten cashier product updates to stock/reservation fields only, lint with `@firebase/eslint-plugin-security-rules`, and deploy rules to Firestore.

---

## P1 — High Issues

### BUG-010: `adjustShiftCash` and `closeShift` race conditions
- **Location:** `src/hooks/useRetailStore.ts`
- **Root Cause:** Uses `updateDoc` with stale React `shift` snapshot instead of `runTransaction` reading `shiftRef` and verifying `status === 'open'`.
- **Fix Plan:** Convert both to `runTransaction` with fresh reads and `status === 'open'` guard.

### BUG-011: `adjustStock` lacks transaction and negative-stock guard
- **Location:** `src/hooks/useRetailStore.ts`
- **Root Cause:** Uses `writeBatch` with stale `product.stockQty` and allows stock to become negative or drop below `reservedQty`.
- **Fix Plan:** Convert to `runTransaction` rejecting `newQty < 0` or `newQty < reservedQty`.

### BUG-012: Unhandled async rejections & missing error/busy UI states across pages
- **Location:** `InventoryPage.tsx`, `OrdersPage.tsx`, `CustomersPage.tsx`, `SuppliersPage.tsx`, `AccountingPage.tsx`, `ShiftsPage.tsx`, `SettingsPage.tsx`, `AiAssistantPage.tsx`
- **Root Cause:** Multiple event handlers invoke `void store.*` or `fetch(...)` without `try/catch`, inline error banners, or double-submit `busy` guards.
- **Fix Plan:** Add consistent `try/catch`, visible error feedback, and `busy` states to mutating and remote actions.

### BUG-013: `DashboardPage` chart includes refunded sales & slices before sorting
- **Location:** `src/pages/DashboardPage.tsx`
- **Root Cause:** `dailySalesChart` aggregates `refunded` invoices and calls `.slice(0, 7)` on map insertion order rather than sorting chronologically by `YYYY-MM-DD` date key first.
- **Fix Plan:** Exclude `refunded` sales, group by ISO date key, sort ascending, then take the last 7 days. Also filter `p.active` on stock valuation.

### BUG-014: `server.ts` operational & security hardening gaps
- **Location:** `server.ts`
- **Root Cause:** Missing security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`), missing `AbortSignal.timeout` on outbound Gemini/Meta Graph API calls, missing global JSON error handler (invalid JSON payloads can emit HTML errors), and missing graceful `SIGTERM`/`SIGINT` shutdown.
- **Fix Plan:** Add headers (omitting `X-Frame-Options` for iframe compatibility), timeouts, global error handler, and graceful shutdown.

### BUG-015: `PosPage` manual quantity input bypasses available stock ceiling
- **Location:** `src/pages/PosPage.tsx`
- **Root Cause:** Manual `<input type="number">` qty editing allows setting qty beyond `stockQty - reservedQty`, deferring rejection until final transaction.
- **Fix Plan:** Validate/clamp qty changes against live available stock and surface inline error toast before checkout.

### BUG-016: `roundMoney` negative rounding asymmetry & `AiAssistantPage` minor bugs
- **Location:** `src/lib/retailEngine.ts`, `src/pages/AiAssistantPage.tsx`
- **Root Cause:** `Math.round((value + Number.EPSILON) * 100) / 100` rounds negative half-cents toward zero asymmetrically. `AiAssistantPage.runForecast` counts `refunded` sales in `soldMap`, includes inactive products in valuation, lacks file-size/onerror guards for invoice OCR, and lacks `try/catch` + confirmation when saving draft POs.
- **Fix Plan:** Fix sign-symmetric `roundMoney`, exclude refunded sales & inactive products in AI snapshot/forecast, add 4MB client check + `reader.onerror` + input reset + `try/catch` on draft PO save.

---

## P2 — Medium Issues

- **BUG-017:** `SettingsPage.tsx` initializes org form state once from `store.tenant` without `useEffect` sync when tenant loads/updates asynchronously.
- **BUG-018:** `DashboardPage.tsx`, `InventoryPage.tsx`, and `AiAssistantPage.tsx` include inactive products (`active: false`) in total inventory valuation.
- **BUG-019:** Verify branch-scoped filtering consistency (`store.activeBranchId`) on operational views and document current multi-branch scope in `docs/DATABASE_INTEGRITY_REPORT.md`.

---

## Dependency Audit Baseline (`bun audit`)

- `glob@11.1.0` (2 moderate, 1 low) via `vite-plugin-pwa > workbox-build > glob` (build-time only).
- `minimatch@11.0.31, 5.1.9, 10.2.6` (2 moderate) via `eslint`, `@firebase/eslint-plugin-security-rules`, and `workbox-build` (build/lint-time only).
- No critical or high vulnerabilities reported. Major-version forced overrides are avoided to preserve build compatibility.

---

## Resolution Status (Updated 2026-12-31)

All verified baseline defects (**BUG-001 through BUG-018**, plus the additional ৳4,158 seeded opening inventory journal discrepancy logged as **BUG-019**) have been fixed and verified. See `docs/FIX_IMPLEMENTATION_LOG.md`, `docs/REGRESSION_TEST_REPORT.md`, `docs/DATABASE_INTEGRITY_REPORT.md`, `docs/SECURITY_AUDIT_REPORT.md`, `docs/PRODUCTION_READINESS_REPORT.md`, and `walkthrough.md` for full details and live verification output.
