# RetailFlow BD — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Multi-Tenancy**: Every business document lives under `/tenants/{tenantId}/...`. Access requires an active membership document at `/tenants/{tenantId}/members/{request.auth.uid}`.
2. **Email Verification Gate**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Financials**: `journalEntries`, `stockMovements`, `ledgerEntries`, `returns`, and `auditLogs` are append-only (`update: false`, `delete: false`).
4. **Balanced Journals**: Every `journalEntry` written via client transactions must satisfy `totalDebit == totalCredit && totalDebit > 0` and contain between 2 and 24 lines.
5. **No Self-Escalation**: A member cannot change their own `role` field. Only an `owner` or `manager` may manage branches, members, suppliers, POs, or settings.
6. **Temporal Integrity**: `createdAt` (on create) and `updatedAt` (on update) must match `request.time`.
7. **ID Poisoning & Shadow Field Defense**: All single-document path IDs must match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and creates enforce exact `hasAll` + `hasOnly` key allowlists.

## 2. The "Dirty Dozen" Attack Payloads (All Expected: `PERMISSION_DENIED`)
1. Unauthenticated read of `/tenants/t1/sales/s1`
2. Cross-tenant read: user of `t1` requesting `/tenants/t2/customers/c1`
3. Spoofed `ownerUid` when creating `/tenants/t_fake` (`ownerUid != request.auth.uid`)
4. Self-assigned `owner` role inside `/tenants/t1/members/attackerUid` by non-owner
5. Shadow field injection (`isAdmin: true`) inside `/tenants/t1/products/p1`
6. Unbalanced journal entry (`totalDebit: 500, totalCredit: 400`) inside `/tenants/t1/journalEntries/j1`
7. Modifying an already-posted journal entry (`update` on `/tenants/t1/journalEntries/j1`)
8. Deleting a completed sale (`delete` on `/tenants/t1/sales/s1`)
9. Forged client `createdAt` timestamp (`"2020-01-01T00:00:00Z"`) instead of `serverTimestamp()`
10. Over-length product ID (`"a".repeat(200)`) or invalid characters (`"../../etc"`)
11. Unverified email (`email_verified: false`) attempting write on `/tenants/t1/customers/c1`
12. Deleting an audit log entry (`delete` on `/tenants/t1/auditLogs/a1`)
