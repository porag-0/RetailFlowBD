# RetailFlow BD — Product Upgrade Roadmap, Testing & Deployment Strategy

**Date:** 2026-12-31  
**Design Identity:** Brand accent `#FF7A1A` · Crisp White Light Theme / Deep Charcoal Dark Theme · `Plus Jakarta Sans` + `DM Sans` + `JetBrains Mono` (tabular numerals)

---

## 1. Modern Feature Recommendations

1. **Unified Atomic Checkout Pipeline**: Every checkout generates a single transaction touching sale record, stock/batch FEFO decrement, IMEI status flip, customer Bakir Khata debit, loyalty points earned, shift cash drawer totals, and balanced double-entry journal (`Dr Cash/MFS/AR, Dr COGS, Cr Sales, Cr VAT Payable, Cr Inventory`).
2. **Idempotent Offline POS Queue**: When connectivity drops, cashiers continue scanning and completing cash/due tickets into a local persistent queue tagged with unique `idempotencyKey` UUIDs and replay safely upon reconnect without duplicating bills.
3. **Human-in-the-Loop AI Intelligence**: Powered server-side via `@google/genai` (`ai.interactions.create` with `gemini-helium`):
   - Grounded Business Assistant answering real tenant questions using live aggregated snapshots.
   - Invoice OCR extracting line items from photographed supplier bills into editable PO drafts.
   - Demand forecasting & anomaly alerts clearly labeled as **Review Alerts**, never automated accusations or silent ledger edits.
4. **Bangladesh Operational Readiness**: Configurable VAT/BIN, bilingual Bangla/English thermal receipts (58mm/80mm) and A4 invoices, bKash/Nagad/Rocket settlement reconciliation, Pathao/Steadfast/RedX shipment adapters with manual fallback when live credentials aren't attached, and Digital Bakir Khata with one-click due reminder drafts.
5. **Industry-Specific SKU Modes**: Single product model supporting Standard, Grocery (weight/unit conversion + expiry), Pharmacy (batch + expiry blocking + manufacturer + FEFO), Electronics (serial/IMEI + warranty months), Clothing (size/color matrix variants), and Hardware (bulk unit conversion + tiered pricing).

---

## 2. Prioritized Implementation Roadmap & Live Checklist

### Phase 0 — Audit, Architecture & Database Foundation (Immediate)
- [x] Inspect entire starter repository honestly (`docs/ARCHITECTURE_AUDIT.md`)
- [x] Complete competitor research: Hishab, Loyverse, Shopify POS, Lightspeed (`docs/COMPETITIVE_GAP_ANALYSIS.md`)
- [x] Publish roadmap, migration & testing strategy (`docs/PRODUCT_UPGRADE_ROADMAP.md`)
- [x] Update `metadata.json` and `index.html` branding + typography
- [ ] Provision Firebase Firestore & Google Auth (`firebase-blueprint.json`, `firestore.rules`)
- [ ] Add Express `server.ts` entrypoint (API proxy for Gemini AI, health check, webhook/courier adapters)

### Phase 1 — P0 Core Retail Platform (Critical Business Correctness)
- [ ] Multi-tenant auth, workspace onboarding & RBAC (`owner`, `manager`, `cashier`, `accountant`, `inventory_clerk`)
- [ ] Responsive RetailFlow BD shell: light/dark theme switch (`#FF7A1A` accent), branch switcher, sidebar nav
- [ ] Executive Dashboard (real aggregated KPIs from DB, low-stock alerts, overdue dues, payment breakdown, branch summary)
- [ ] Product & Inventory Catalog (variants, unit conversion, batch/expiry FEFO, serial/IMEI, configurable VAT)
- [ ] Modern POS Terminal (fast search, barcode/weighted barcode parser, item/bulk discounts, customer select, split/partial/credit tender, suspended tickets, keyboard shortcuts, customer-facing display)
- [ ] Cashier Shift Management (opening cash, cash in/out, closing count, variance reconciliation)
- [ ] Returns, Exchanges & Refunds (manager approval flag, restock toggle, linked reversal journal)
- [ ] Thermal 58mm/80mm & A4 Invoice Printing with Bangla/English toggle & configurable VAT/BIN
- [ ] Digital Bakir Khata (customer & supplier dues, credit limits, partial collections, aging view)
- [ ] Double-Entry Accounting Core (Chart of Accounts, immutable Journal Entries, Trial Balance, P&L, Balance Sheet, Cash Flow, AR/AP Aging)
- [ ] Offline POS Queue with idempotency sync & conflict banner
- [ ] Explicit one-time tenant sample data seeding action (never on mount/empty snapshot)

### Phase 2 — P1 Competitive Parity & Bangladesh Ecosystem
- [ ] Supplier Management, Purchase Orders, Partial Receiving (with batch/IMEI capture & landed cost) & Vendor Returns
- [ ] Inter-Branch Stock Transfers, Partial Stocktakes & Dead-Stock / Inventory Aging Analytics
- [ ] BD Courier Module (Pathao, Steadfast, RedX adapter layer with shipment creation, COD, tracking, delivery failure/RTM & settlement reconciliation)
- [ ] Omnichannel & Social Commerce Order Hub (Facebook, Instagram, Website, Phone orders, Click & Collect, Local Delivery, stock reservation)
- [ ] CRM & Loyalty (customer segments, LTV, points earn/redeem, membership tiers, gift cards, coupons, consent preferences)
- [ ] Bangladesh Account Ledgers (Cash, Bank, bKash, Nagad, Rocket balances & settlement reconciliation)
- [ ] Sales & Purchase VAT Reports

### Phase 3 — P2 Modernization, AI Layer & Workforce
- [ ] RetailFlow AI Assistant (server-side Gemini Q&A over authorized tenant KPI snapshot)
- [ ] AI Demand Forecasting & Smart Reorder Drafts (approval required before PO creation)
- [ ] AI Supplier Invoice OCR (image upload → structured JSON → human review → PO draft)
- [ ] AI Anomaly Detection Alerts (unusual discounts, refunds, cash variance, expense spikes)
- [ ] Automated Business Summary Generator (Daily / Weekly / Monthly reports)
- [ ] Employee Management (profiles, clock-in/out, shifts, sales targets, commissions, activity audit logs)
- [ ] SaaS Platform Administration (plans, entitlements, usage limits, feature flags, announcements, tenant export)

### Phase 4 — P3 Future Expansion
- [ ] Public Versioned REST API (`/api/v1/*`) + OpenAPI/Swagger specification
- [ ] Scoped API keys, rate limiting, signed outbound webhooks with retry queue & delivery logs
- [ ] External live credential activation for bKash/Nagad/SSLCommerz, Pathao/Steadfast/RedX, WooCommerce & SMS/WhatsApp providers
- [ ] Self-service Customer Portal (invoice history, warranties, credit statement, delivery tracking)
- [ ] Self-service Supplier Portal (PO confirmation, invoice upload, payment status)

---

## 3. Testing & Verification Strategy

| Test Layer | Scope | Verification Criteria |
| :--- | :--- | :--- |
| **Static Type & Lint** | `npm run lint` (`tsc --noEmit`), ESLint security rules | Zero TypeScript errors; zero `@firebase/eslint-plugin-security-rules` issues |
| **Domain Logic Unit Tests** | `node --test` / `tsx --test` against pure accounting, pricing, FEFO, weighted barcode, VAT & commission modules | Double-entry balance (`debits === credits`), FEFO picks earliest non-expired batch & blocks expired, weighted barcode parses EAN-13 `20XXXXXYYYYYC` weight/price, discount caps enforce approval flags, split tenders reject imbalance, idempotent key guard prevents double-post |
| **Security Rules Audit** | `firebase-blueprint.json` ↔ `firestore.rules` synchronicity & Red Team checklist | Cross-tenant isolation enforced; unauthenticated denied; immutable journals cannot be updated/deleted; payroll restricted to authorized roles |
| **Production Build** | `npm run build` (`vite build`) | Clean bundle with zero missing imports or unresolved assets |
| **Manual / Integration QA** | Full checkout → split tender → baki → shift close → due collection → return → Trial Balance check | Trial Balance difference equals `৳0.00`; inventory decrements/restores accurately; Bangla thermal receipt prints cleanly |

---

## 4. Production Deployment & Operations Strategy

1. **Runtime Architecture**: Full-stack Node.js Express server (`server.ts`) hosting `/api/*` (AI routes, courier/payment adapter stubs, health probe) + compiled Vite SPA from `dist/` on port `3000` (or `process.env.PORT` in Cloud Run).
2. **Environment Configuration**:
   - `GEMINI_API_KEY` — injected server-side via platform secrets (never bundled into client).
   - `APP_URL` — hosting URL for self-referential links/webhooks.
   - Optional future merchant integration env keys (per-provider server vaults; never hardcoded).
3. **Database Backups & Recovery**: Enable scheduled Firestore managed exports to Cloud Storage (daily retention policy) and provide JSON/CSV tenant data export from Settings so merchants retain full ownership of their books.
4. **Monitoring & Auditability**: Immutable `/auditLogs` collection for sensitive operations (voids, refunds, manual price/discount overrides, cash adjustments, role changes) without logging PII or secrets.
5. **Commercial Readiness Checklist**: Before onboarding paying tenants, complete real merchant credential onboarding for live bKash/Nagad/courier APIs, run external penetration testing, finalize terms/privacy policies, and verify Firebase billing quotas match expected store transaction volume.
