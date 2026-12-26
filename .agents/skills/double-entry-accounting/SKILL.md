---
name: double-entry-accounting
description: >-
  Enforces double-entry bookkeeping invariants, integer-cents arithmetic,
  idempotent postings, immutable journal reversals, and modular decomposition in
  Officia MENA's accounting engine. Use this skill when modifying journal entries,
  postings, chart of accounts, trial balance, bank reconciliation, POS, invoices,
  or expense accounting flows.
---

# Double-Entry Accounting Engine

Officia MENA maintains an auditable double-entry general ledger under `src/lib/accounting/` backed by `accounts`, `journal_entries`, and `journal_lines` (`src/lib/db/schema/accounting.ts`).

## Key Modules

- `src/lib/accounting/journals/create-journal.ts` — `createJournalEntry`, `createJournalEntryOnce`, `findJournalEntryBySource`
- `src/lib/accounting/journals/reverse-journal.ts` — `reverseJournalEntry`
- `src/lib/accounting/postings.ts` — Domain posting facade (invoices, POS sales, expenses, payments; scheduled for modular decomposition)
- `src/lib/accounting/accounts.ts` & `default-chart.ts` — Chart of Accounts provisioning (`ensureDefaultChartOfAccounts`, `getAccountIdByCode`)
- `src/lib/accounting/utils.ts` — `moneyToCents`, `centsToMoney`, `nextEntryNumber`
- `src/lib/accounting/reports/overview.ts`, `src/app/api/accounting/trial-balance/route.ts`

## Non-Negotiable Ledger Invariants

1. **Always Balance Debits and Credits**:
   - Every journal entry MUST have at least 2 lines, strictly positive `totalDebit === totalCredit`, and each line must have **either** a debit **or** a credit (never both, never zero, never negative).
2. **No Floating-Point Money Arithmetic**:
   - Convert all monetary inputs through `moneyToCents()` before summing, splitting VAT, or comparing totals, and format back with `centsToMoney()`. Never use raw JS float arithmetic (`+`, `-`, `*`) to validate journal balance.
3. **Immutable Posted Ledger (Reversals Only)**:
   - Never `DELETE` or mutate amounts/accounts on a `posted` `journal_entries` / `journal_lines` row.
   - To correct an error, call `reverseJournalEntry(tenantId, journalEntryId)` (which creates a balanced `sourceType: 'journal.reversal'` entry swapping debits and credits and blocks reversing an existing reversal), then post a new corrected entry.
4. **Idempotent Domain Postings**:
   - Always post business events through `createJournalEntryOnce(...)` with deterministic `(sourceType, sourceId)` (which builds `idempotencyKey = "${sourceType}:${sourceId}"`) so retries, double-clicks, or webhook replays never duplicate ledger entries.
5. **Supported Currencies & Multi-Tenant Context**:
   - Supported currencies: `SAR`, `AED`, `BHD`, `QAR`, `OMR`, `KWD`, `USD`, `EUR` (default `SAR`). Watch 3-decimal GCC currencies (`BHD`, `OMR`, `KWD`) when adding multi-currency precision support.
   - Execute all ledger writes inside `withTenantDb(tenantId, ...)` and ensure `ensureDefaultChartOfAccounts(tenantId)` has run before looking up account codes.
6. **Modular Decomposition of `postings.ts`**:
   - Avoid growing `src/lib/accounting/postings.ts` further. Extract new posting flows into focused submodules under `src/lib/accounting/postings/` (e.g., `invoices.ts`, `expenses.ts`, `payroll.ts`, `bank.ts`) and re-export cleanly from `src/lib/accounting/index.ts`.
   - Protect manual journal entries (`src/app/dashboard/accounting/actions.ts`) with `requireTenant()` + `requireRole('admin', 'finance')`.

## Verification

```bash
npm run typecheck
npm run test
```

Whenever adding or changing a posting function, write a Vitest unit test verifying:
1. Debits equal credits in cents (including VAT rounding edge cases).
2. Repeated calls with the same `(sourceType, sourceId)` return the existing entry without duplicating lines.
3. Reversal entries net the affected accounts back to zero.
