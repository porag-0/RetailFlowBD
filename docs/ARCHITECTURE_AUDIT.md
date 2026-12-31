# RetailFlow BD — Architecture Audit, Inventory & Security Assessment

**Audit Date:** 2026-12-31  
**Auditor:** Principal Software Architect / Full-Stack Engineering Team  
**Repository State:** Greenfield Starter Scaffold (no pre-existing RetailFlow BD business modules present)

---

## 1. Existing Application Architecture Report

Every file in the repository was inspected directly prior to writing application code.

| File | Actual Implementation | Finding |
| :--- | :--- | :--- |
| `package.json` | React `^19.0.1`, Vite `^8.3.0`, Tailwind CSS `^4.3.3` (`@tailwindcss/vite`), Express `^4.21.2`, `@google/genai ^2.4.0`, `lucide-react ^0.546.0`, `dotenv ^17.2.3`, TypeScript `^7.0.2`, `tsx ^4.21.0`. Dev script is `vite --port=3000 --host=0.0.0.0`. | Express and `@google/genai` are installed, but no `server.ts` entrypoint exists yet. No test framework or Firebase SDK is installed yet. |
| `vite.config.ts` | Standard React + Tailwind v4 Vite configuration with `copy-unbundled-src-assets` plugin and `DISABLE_HMR` handling. | Healthy baseline. Must remain unmodified regarding asset copying and HMR flags. |
| `tsconfig.json` | `ES2022`, `moduleResolution: "bundler"`, `jsx: "react-jsx"`, `@/*` alias, `noEmit: true`. | Ready for strict TypeScript checking. |
| `src/App.tsx` | Returns `<div></div>` (10 lines). | Empty placeholder — zero RetailFlow BD pages, routes, components, or state exist yet. |
| `src/main.tsx` | Mounts `<App />` to `#root` via `createRoot`. | Minimal valid entry point. |
| `src/index.css` | Contains only `@import "tailwindcss";`. | Missing `@custom-variant dark` rule, theme tokens, print styles for thermal/Bangla receipts, and typography variables. |
| `index.html` | Default template placeholder title/description (`My Google AI Studio App`). | Needs synchronization with `metadata.json`. |
| `metadata.json` | Empty `name` and `description`; declares `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API`. | Needs product identity populated. |
| `.env.example` | Declares `GEMINI_API_KEY` and `APP_URL`. | No secret leaks present. |

### Architectural Conclusion
Because the repository currently contains only a blank React + Vite starter scaffold rather than a legacy RetailFlow BD codebase, **there are no existing working modules to preserve or migrate away from, and no dead buttons, fake stats, or broken legacy SQL schemas currently exist in the repo.** All retail modules must be engineered cleanly from the ground up while preserving the existing React 19 + Vite 8 + Tailwind v4 + Express + `@google/genai` stack.

---

## 2. Existing Feature Inventory

Status Legend:
- **A** = Fully implemented and verified
- **B** = Implemented but incomplete
- **C** = Visually implemented, not connected to backend
- **D** = Implemented with bugs / architectural weaknesses
- **E** = Completely missing
- **F** = Not applicable

| Domain | Feature Group | Status | Evidence |
| :--- | :--- | :---: | :--- |
| Platform | Frontend shell, navigation, dark/light theme | **E** | `src/App.tsx` renders an empty `<div></div>` |
| Platform | Express server entrypoint (`server.ts`) & API routes | **E** | No `server.ts` or `/api/*` handlers exist |
| Auth & Tenancy | Authentication, RBAC, tenant isolation, audit logs | **E** | No auth provider, user model, or security rules exist |
| POS | Checkout, barcode scan, variants, split/credit pay, shifts, receipts, returns | **E** | Not present |
| Inventory | Stock levels, batches/FEFO, IMEI/serial, transfers, counts, POs, valuation | **E** | Not present |
| BD Ecosystem | bKash/Nagad/Rocket, Pathao/Steadfast/RedX, Bakir Khata, VAT, Bangla invoices | **E** | Not present |
| Omnichannel | Unified orders (Facebook/Instagram/Website/Phone), stock reservation | **E** | Not present |
| CRM | Customer profiles, loyalty points, membership tiers, gift cards, reminders | **E** | Not present |
| Suppliers | Supplier catalog, POs, partial receiving, payables ledger, performance | **E** | Not present |
| Accounting | Double-entry chart of accounts, journal entries, P&L, Balance Sheet, Trial Balance | **E** | Not present |
| Workforce | Employees, shift scheduling, clock-in/out, targets, commissions | **E** | Not present |
| AI Layer | Assistant Q&A, demand forecasting, smart reorder, invoice OCR, anomaly alerts | **E** | `@google/genai` installed but unused |
| SaaS Admin | Tenant lifecycle, plan entitlements, usage limits, feature flags | **E** | Not present |
| QA & CI | Unit, integration, E2E tests, OpenAPI docs, security rules linting | **E** | No `tests/` directory or test script |

---

## 3. Critical Bug & Technical Debt Report

Since no business code exists yet, identified defects are **baseline template/configuration gaps** that would break production readiness if left unaddressed:

1. **P0 — Missing Server Entrypoint**: `package.json` runs `vite --port=3000`, so `/api/*` routes cannot run without adding `server.ts` (Express serving `/api/*` with `vite.middlewares` in dev and `dist/` in production).
2. **P0 — Missing Persistent Database Layer**: No database is provisioned yet. Business records (sales, stock, journals, ledgers) must NOT be stored only in ephemeral React memory or unguarded `localStorage`.
3. **P0 — Missing Authentication & Tenant Scoping**: Multi-tenant isolation cannot be enforced until authenticated users carry verified `tenantId` / role memberships bound by Firestore Security Rules and server-side checks.
4. **P0 — Missing Double-Entry Integrity & Atomic Transactions**: Checkout and receiving flows must commit inventory deductions, payment splits, ledger dues, and balanced journal entries atomically (via `runTransaction` / `writeBatch` with idempotency keys) to prevent duplicate receipts and overselling.
5. **P1 — Missing Tailwind v4 Dark Mode Custom Variant**: `src/index.css` lacks `@custom-variant dark (&:where(.dark, .dark *));`, which causes `.dark` class toggles on `<html>` to fail in Tailwind CSS v4.
6. **P1 — Missing Automated Test Suite**: No test script exists beyond `tsc --noEmit`.
7. **P1 — Placeholder Metadata & SEO**: `metadata.json` and `index.html` contain empty/default placeholders.

---

## 4. Security & Data Integrity Assessment

Key architectural controls required from Day 1:

| Risk Area | Required Control |
| :--- | :--- |
| **Tenant Isolation** | Every record lives under `/tenants/{tenantId}/...` in Firestore. Rules enforce membership lookup (`isTenantMember(tenantId)`) and explicit role checks (`owner`, `manager`, `cashier`, `accountant`, `inventory_clerk`). No cross-tenant list/read permitted. |
| **Authentication** | Firebase Auth (Google Sign-In via `signInWithPopup` as configured by the platform). No hardcoded demo passwords or fake session bypasses for protected collections. |
| **Financial Immutability** | Posted `journalEntries` and completed `sales` cannot be silently mutated or deleted. Corrections occur via balanced **reversal entries** or **refund/exchange documents** linking back to `originalSaleId`. |
| **Idempotency & Duplicate Prevention** | Every POS checkout sends a client-generated `idempotencyKey` used as the document ID / transaction guard so double-clicks or offline retries never create duplicate invoices or double-deduct stock. |
| **Stock Accuracy & Overselling** | Stock deductions, batch FEFO consumption, serial/IMEI status changes (`in_stock` → `sold`), and reservation locks execute atomically inside Firestore transactions, rejecting quantities below zero unless tenant policy explicitly enables backorders. |
| **PII Isolation** | Employee payroll/salary fields and customer contact details are restricted to authorized roles (`owner`, `manager`, or creator where appropriate). Never logged to stdout or unauthenticated endpoints. |
| **AI Guardrails** | All `@google/genai` calls execute strictly server-side in `server.ts` using `process.env.GEMINI_API_KEY`. AI outputs are **read-only recommendations** (never directly mutating ledgers, payments, or stock without explicit human review and validation). |
| **Secret Management** | Payment (bKash/Nagad/Rocket), courier (Pathao/Steadfast/RedX), and SMS keys stay exclusively in server environment variables or encrypted merchant backend vaults—never exposed in client bundles or UI API key forms. |
| **Input Validation** | Synchronized JSON Schema validation (`firebase-blueprint.json` maxLength/pattern/range constraints) mirrored in TypeScript validators, Express API routes, and `firestore.rules`. |

---

## 5. Database Migration Requirements & Target Schema

Because this repository starts with **no existing database tables**, no destructive legacy data migration is required. Instead, we establish a **schema-versioned Firestore multi-tenant blueprint** (`firebase-blueprint.json`) optimized for Firestore Enterprise quota efficiency (bounded queries, subcollections for growing lists, compact documents, no base64 blobs in Firestore).

### Multi-Tenant Collection Hierarchy

```
/users/{userId}                                 # User profile & activeTenantId
/tenants/{tenantId}                             # Organization profile, VAT/BIN, plan, settings
/tenants/{tenantId}/members/{userId}            # RBAC role, branchIds, pinHash (server/admin only)
/tenants/{tenantId}/branches/{branchId}         # Branches/warehouses, address, thermal header
/tenants/{tenantId}/products/{productId}        # SKU, barcode, variants, industry type, unit conversions, cost/price, taxRate
/tenants/{tenantId}/batches/{batchId}           # Batch #, expiry date, qty remaining, unit cost (FIFO/FEFO)
/tenants/{tenantId}/serials/{serialId}          # IMEI/serial #, warranty months, status, saleId
/tenants/{tenantId}/stockMovements/{movementId} # Immutable stock ledger (sale, receive, transfer, adjust, count)
/tenants/{tenantId}/shifts/{shiftId}            # Cashier shift: opening/closing cash, expected vs counted, variance
/tenants/{tenantId}/sales/{saleId}              # Idempotent invoice, items, discounts, VAT, split payments, status, customerId
/tenants/{tenantId}/tickets/{ticketId}          # Suspended / open POS tickets
/tenants/{tenantId}/returns/{returnId}          # Returns, exchanges, refunds referencing originalSaleId
/tenants/{tenantId}/customers/{customerId}      # CRM profile, loyaltyPoints, tier, creditLimit, balanceDue (Bakir Khata)
/tenants/{tenantId}/ledgerEntries/{entryId}     # Customer/Supplier Bakir Khata debit/credit timeline
/tenants/{tenantId}/suppliers/{supplierId}      # Supplier profile, lead time, payable balance
/tenants/{tenantId}/purchaseOrders/{poId}       # PO header, items, status (draft/ordered/partial/received), landedCost
/tenants/{tenantId}/orders/{orderId}            # Omnichannel/social orders (Facebook, Instagram, Web, Phone) + courier shipment data
/tenants/{tenantId}/accounts/{accountId}        # Chart of Accounts (Assets, Liabilities, Equity, Revenue, Expenses)
/tenants/{tenantId}/journalEntries/{journalId}  # Immutable balanced double-entry journals (sum(debits) === sum(credits))
/tenants/{tenantId}/auditLogs/{logId}           # Who/what/when for discounts, refunds, voids, price overrides, role edits
/tenants/{tenantId}/announcements/{id}          # Platform announcements & SaaS status notes
```

### Key Relational/SQL Migration Path (Future Enterprise Option)
If a merchant deployment later mandates hosted PostgreSQL/Cloud SQL for heavy multi-year SQL analytics, every entity uses UUID/slug IDs, explicit `tenantId`, `branchId`, ISO-8601 timestamps, integer minor-unit monetary values (paisa/BDT decimals safely rounded to 2dp), and foreign-key style ID references, enabling deterministic 1:1 export to PostgreSQL tables.

### Indexing Strategy
Composite indexes required in Firestore:
1. `sales`: `(branchId ASC, createdAt DESC)` and `(customerId ASC, createdAt DESC)`
2. `batches`: `(productId ASC, expiryDate ASC)` for FEFO picking
3. `stockMovements`: `(productId ASC, createdAt DESC)`
4. `journalEntries`: `(postedAt DESC, status ASC)`
5. `orders`: `(channel ASC, status ASC, createdAt DESC)`
6. `ledgerEntries`: `(partyType ASC, partyId ASC, createdAt DESC)`

---

## 6. Typography & Visual System Note

The user brief suggests a sharp retail accent (`#FF7A1A`), charcoal dark theme, and clean white light theme with modern cards and accessible contrast. While the brief mentions Inter as a suggested default, this upgrade adopts **Plus Jakarta Sans** (display & navigation) + **DM Sans** (high-legibility UI prose) + **JetBrains Mono** (tabular numerals, barcodes, SKUs, thermal receipts, and accounting ledgers) to give RetailFlow BD a distinctive, sharper commercial identity with rock-solid vertical numeric alignment.
