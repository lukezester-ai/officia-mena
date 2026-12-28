---
name: invoicing-receivables-lifecycle
description: >-
  Guides the document-to-cash lifecycle in Officia MENA: quotations, invoice
  issuance, VAT and late-fee handling, installment plans, POS checkout, the
  document approvals queue, and the GL posting hooks behind them. Use this skill
  when editing src/app/dashboard/invoices/, quotations/, pos/, approvals/,
  expenses/ or purchase-orders/ actions, invoice schema fields, print views, or
  any flow that creates or transitions receivables.
---

# Invoicing & Receivables Lifecycle

Receivables move through `quotations -> invoices -> installments -> POS` in `src/app/dashboard/*` and all of them are tenant-scoped, role-gated server actions that post into the general ledger. Ledger rules themselves live in the `double-entry-accounting` skill; ZATCA stamping lives in `zatca-phase2-compliance`. This skill covers the document workflow between them.

## Key Modules & Tables

- `src/lib/db/schema/invoices.ts` — `invoices`: unique `(tenant_id, invoice_number)` and `(tenant_id, idempotency_key)`, `status` (`draft | issued | paid | overdue | cancelled`), `currency` default `SAR`, `vat_rate`/`vat_amount`/`total_amount` as `numeric(12,2)`, `late_fee_amount` + `late_fee_is_charity`, ZATCA columns (`zatca_hash`, `zatca_previous_hash`, `zatca_cryptographic_stamp`, `zatca_xml`, `zatca_qr_code`, `zatca_status`, `is_zatca_reported`), `embedding vector(768)`, `items` (stringified JSON).
- `src/app/dashboard/invoices/invoice-actions.ts` — `createInvoice`, `updateInvoiceStatus`, `getInvoiceById`
- `src/app/dashboard/invoices/installments-actions.ts` — `createInstallmentPlan`, `getInvoiceInstallments` (`src/lib/db/schema/installments.ts`)
- `src/app/dashboard/quotations/quotation-actions.ts` — `createQuotation`, `convertToInvoice`
- `src/app/dashboard/pos/actions.ts` — `checkoutSchema`, `getPosProducts`, POS sale posting
- `src/app/dashboard/approvals/approval-actions.ts` — document approvals (`src/lib/db/schema/approvals.ts`, types `purchase_order | invoice | quotation | expense`)
- `src/lib/accounting/postings.ts` — `postIssuedInvoice`, `postInvoicePayment`, `postPosSale`, `postInventoryCogs`, `postApprovedExpense`, `postPayrollPayment`
- Print view: `src/app/dashboard/invoices/[id]/print/page.tsx`

## Rules

1. **Every mutation is a guarded server action**:
   - Resolve tenant with `requireTenant()` (never accept `tenantId` from the client) and gate money-touching writes with `requireRole('admin', 'finance')`; approvals use `requireRole('admin', 'finance', 'manager')`. Quotation creation currently skips both role check and Zod parsing — add them when touching that file rather than copying the omission.
   - Validate input with a Zod schema (see `invoiceInputSchema` / `checkoutSchema` / `invoiceStatusSchema`) using bounded numbers (`finite()`, `max(999_999_999.99)`) and trimmed strings.
   - Every `db.select`/`update` on invoice-scoped rows must include `eq(table.tenantId, tenant.id)` in the `and(...)` filter; return `{ success: false, error }` instead of throwing raw DB errors to the client.
2. **Numbering and idempotency**:
   - Numbers are generated in the action: invoices `INV-YYYYMMDD-NNNN`, quotations `QT-YYYYMMDD-NNNN`, POS invoices prefixed `POS-`. The 4-digit suffix is random, so rely on the unique indexes and handle the conflict instead of assuming uniqueness.
   - A `(tenantId, idempotencyKey)` unique index exists on `invoices`; set `idempotencyKey` on any new programmatic/API issue path so retries cannot double-issue and double-post.
   - POS-originated invoices are identified by the `POS-` prefix and are skipped by manual re-posting in `updateInvoiceStatus`; keep that guard if you change the prefix.
3. **Status machine**:
   - Allowed transitions are validated against `invoiceStatusSchema`; `draft` invoices must not carry a QR code or ledger entry. QR generation and `postIssuedInvoice` happen only when the document becomes `issued` (or `paid`).
   - `paid` additionally triggers `postInvoicePayment`. Do not post payment for `draft`, `cancelled` or `overdue`.
   - Corrections to an issued document must be a new document or a reversing entry — never an in-place edit of amounts (see `double-entry-accounting`).
4. **Amount arithmetic**:
   - `vatAmount = subtotal * vatRate / 100`; `totalAmount = subtotal + vatAmount + lateFeeAmount`. Late fees default to charity treatment (`lateFeeIsCharity: true`) per Islamic finance handling — preserve the flag and never post late fees as VAT-bearing revenue by default.
   - Column values are stored with `.toFixed(2)` strings; do not mix floats across the action/posting boundary. Convert with the cents helpers used in reconciliation when comparing.
   - Installment planning divides evenly with `toFixed(2)`; when changing it, allocate the rounding residual to the last installment, validate `numberOfInstallments` (integer, positive, bounded), and never delete rows that are already paid. The current implementation deletes and re-inserts all rows for the invoice — fix that before adding payment tracking.
5. **Quotation -> invoice conversion**:
   - `convertToInvoice` must copy client/VAT fields, create a fresh `INV-` number, set the quotation status, and go through the same issue path as `createInvoice` (QR only when issued, posting only once).
6. **Document approvals vs Maestro approvals**:
   - `approvals` (document queue, `referenceId` + `referenceNumber` + `referenceAmount`) is separate from Maestro's proposal governance in `ai_governance`. Do not merge the two tables; approved documents still post through deterministic posting functions.
7. **POS checkout**:
   - `checkoutSchema` takes line items `{ id: uuid, qty: int positive <= 10_000 }` (1..200 lines), `subtotal`, `vatRate` 0..100 and `paymentMethod` `cash | card | bank_transfer`. Server recomputes VAT and totals from product rows; never trust client-supplied prices. Stock levels and COGS movement must be written in the same transaction as the invoice.
8. **Arabic-first UI**: labels, statuses and error strings on these pages are Arabic (`dir="rtl"`); see `arabic-first-rtl-ui` before editing JSX. Keep error codes/messages consistent with the existing `{ success, error }` shape.

## Verification

```bash
npx tsc --noEmit
npx vitest run
npx eslint src/app/dashboard/invoices src/app/dashboard/quotations src/app/dashboard/pos src/app/dashboard/approvals
```

Manual smoke for any status/installment change: create a draft invoice, issue it, mark it paid, then confirm exactly one issued entry and one payment entry exist in `journal_entries` for that source.
