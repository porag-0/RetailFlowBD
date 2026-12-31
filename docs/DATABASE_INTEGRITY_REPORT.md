# RetailFlow BD — Database Integrity Report

**Database:** Cloud Firestore (`ai-studio-retailflowbd-53450cf9-e5bd-446c-8c40-69978dcac31b`)  
**Project ID:** `firm-implement-76pck`  
**Rules Status:** Updated, linted (0 errors/warnings), and deployed on 2026-12-31.

## Schema & Isolation Architecture

- All business records are tenant-scoped under `/tenants/{tenantId}/*` and guarded by `isTenantMember(tenantId)` and role helpers (`isTenantOwner`, `isTenantManager`, `isTenantAccountant`).
- User profile PII is isolated under `/users/{userId}` with `list: false`.
- Default-deny safety net (`match /{document=**} { allow read, write: if false; }`) rejects any undeclared path.
- Strict field allowlists (`hasOnly` + `hasAll`) and `affectedKeys()` checks prevent shadow-field injection and unauthorized column tampering.
- Immutable ledgers: `stockMovements`, `returns`, `ledgerEntries`, `journalEntries`, and `auditLogs` prohibit `update` and `delete`.

## Integrity Fixes Verified

1. **Atomic Inventory Deduction & Deduplication:** All multi-item transactions (`completeSale`, `processReturn`, `receivePurchaseOrder`, `createOrder`, `updateOrder`) now aggregate duplicate `productId` lines before performing a single read and single atomic write per product document.
2. **Idempotent Checkout & Returns:** `completeSale` uses `saleId` as idempotency key and returns the persisted `invoiceNo` on replay. `processReturn` verifies live `sale.status !== 'refunded'` inside the transaction before writing. `receivePurchaseOrder` verifies `status` is not `received` or `cancelled`.
3. **Sub-Ledger to General Ledger Reconciliation:**
   - Opening seed journal now dynamically totals `SAMPLE_PRODUCTS` (৳142,962), `SAMPLE_CUSTOMERS` (৳3,250), and `SAMPLE_SUPPLIERS` (৳12,400), eliminating a prior ৳4,158 Inventory GL discrepancy.
   - `recordDuePayment` rejects overpayments above the live open balance (`+ 0.01` tolerance).
   - `processReturn` reverses `2100 VAT Payable` proportionally and syncs `customer.balanceDue` + `ledgerEntries` on `store_credit` refunds.
   - `adjustStock` rejects negative stock and adjustments dropping below `reservedQty`.
4. **Live Expiry & Serial Enforcement:** `completeSale` re-validates `expiryDate`, customer `creditLimit`, and `serials.status === 'in_stock'` inside the transaction (all reads performed before any writes).
5. **Multi-Branch Scope:** Shift selection (`activeShift`), sales, orders, and stock movements record `branchId`. Note: product catalog is currently loaded tenant-wide up to 200 SKUs (`limit(200)`) and dashboard KPIs summarize tenant-wide records; stores exceeding 200 SKUs or requiring strict per-branch P&L segmentation should add server-side pagination and branch query filters in a future phase.
