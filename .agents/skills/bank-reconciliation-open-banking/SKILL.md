---
name: bank-reconciliation-open-banking
description: >-
  Guides Open Banking ingestion, bank account/transaction storage, consent
  ownership checks, AI-assisted statement matching and reconciliation posting in
  Officia MENA, plus the durable integration job queue that delivers outbound
  connector work. Use this skill when editing src/app/dashboard/bank/,
  src/lib/integrations/, the integration-worker cron, bank schemas, or adding a
  new connector job type. Never used to initiate payments.
---

# Bank Sync, Reconciliation & Integration Jobs

Bank data enters through a certified Open Banking provider, lands in `bank_accounts` / `bank_transactions`, and is matched read-only against expenses, invoices and payroll runs before deterministic posting. The platform **does not initiate payments or bank transfers**; no tool, job type or action may be added that moves money out of a bank account.

## Key Modules & Tables

- `src/lib/db/schema/bank.ts` — `bank_accounts` (unique `(tenant_id, provider, external_account_id)`, `last_synced_at`), `bank_transactions` (`type` `IN | OUT`, `status` `pending | reconciled`, `reconciled_expense_id`, `reconciled_invoice_id`), `banking_consents` (unique `(tenant_id, provider, external_consent_id)`, `status`, `scopes`, `expires_at`)
- `src/lib/integrations/open-banking-provider.ts` — `getOpenBankingProvider(tenantId)`, `health()`, `listTransactions(since)`, Zod account/transaction schemas
- `src/lib/integrations/bank-sync.ts` — `syncOpenBankingForTenant(tenantId, since)` (defaults to last 30 days)
- `src/app/dashboard/bank/` — `bank-actions.ts` (read queries), `reconcile-actions.ts` (`runSmartReconciliation`)
- `src/lib/integrations/connectors.ts` — `checkConnectors`, `sendIntegrationEmail`, `fetchOpenBankingTransactions`, `submitZatcaDocument`
- `src/lib/integrations/jobs.ts` — `integrationJobTypeSchema` (`send_email | submit_zatca`), `enqueueIntegrationJob`, `processDueIntegrationJobs`, `retryDelayMs`
- `src/app/api/cron/integration-worker/route.ts`

## Rules

1. **Consent is the gate for every sync**:
   - `syncOpenBankingForTenant` must find a `banking_consents` row for the tenant and provider with `status = 'authorized'` and `expiresAt > now`; otherwise throw `"An active Open Banking consent is required."`. Never relax this to "latest consent" or bypass it for sandbox data.
   - `OPEN_BANKING_TENANT_ID` must equal the active tenant (enforced in connectors); `OPEN_BANKING_ENV=production` is required before any real bank data is touched. The provider endpoint/token come only from `OPEN_BANKING_API_URL` / `OPEN_BANKING_ACCESS_TOKEN`.
   - All provider responses are parsed through the Zod schemas before insert; treat them as untrusted input.
2. **Idempotent ingestion**:
   - Accounts upsert on `(tenantId, provider, externalAccountId)`; transactions are inserted inside a transaction with the account upsert in `bank-sync.ts`. Preserve both so repeated cron runs do not duplicate rows.
   - Update `bank_accounts.lastSyncedAt` and `banking_consents.lastSyncedAt` only after a successful sync.
   - Keep tenant filters on every read: `getBankAccounts` selects an explicit column list; do not widen it to `SELECT *` (IBANs and balances are sensitive).
3. **Reconciliation matches, then posts deterministically**:
   - `runSmartReconciliation` requires `requireRole('admin', 'finance')` and a resolved tenant. It loads `pending` transactions, candidate expenses/invoices/payroll runs for the same tenant, and asks the model for matches with `generateObject` + a Zod schema.
   - The model may only propose a match within the pre-filtered candidate set. Re-validate that the chosen IDs belong to the tenant and that amounts/currency/direction are compatible before writing anything.
   - Compare money in integer cents (`moneyToCents` / `centsToMoney` helpers); never compare floats directly.
   - On a match, set `bank_transactions.status = 'reconciled'` with the matching `reconciledExpenseId` / `reconciledInvoiceId` and post through the existing posting functions (`postApprovedExpense`, `postExpensePayment`, `postInvoicePayment`, `postPayrollPayment`). Payroll settlement sets `payrollRuns.wpsStatus = 'SUBMITTED'`. Do not create journals directly from the reconciliation action.
   - If the model returns no confident match, leave the transaction `pending`; never force-assign the closest amount.
4. **Durable integration jobs**:
   - Only `send_email` and `submit_zatca` are valid job types; payloads are validated by `jobPayloadSchemas`. A new connector is a new enum member **plus** a payload schema **plus** an executor branch — never a free-form JSON job.
   - `enqueueIntegrationJob` computes a SHA-256 idempotency key over `{ tenantId, jobType, payload }` and writes an audit log; enqueue only after human approval for outbound email or ZATCA submission.
   - `processDueIntegrationJobs` claims rows by transitioning `pending|retry -> processing` with a conditional `UPDATE ... RETURNING`, retries with `retryDelayMs` (30s * 2^(attempt-1), capped at 1h), and moves exhausted jobs to `dead_letter`. Preserve the conditional claim; do not process the same job twice.
   - ZATCA job execution only accepts invoices in `issued` or `paid` and records `zatcaStatus` (`cleared` for clearance, `reported` for reporting) plus `isZatcaReported = true`; see `zatca-phase2-compliance`.
5. **Cron boundary**:
   - `/api/cron/integration-worker` requires `requireBearerSecret(request, 'CRON_SECRET')`, iterates tenants explicitly and wraps each tenant in `withTenantDb(tenant.id, ...)` (see `hardening-webhooks-and-ci`).
6. **Failure handling**:
   - Provider/connector errors are surfaced as `{ status: 'error' | 'blocked', message }` health entries or job `lastError` (truncated), never as raw tokens or provider payloads in logs. Keep `sendIntegrationEmail` idempotency keys stable across retries.

## Verification

```bash
npx vitest run tests/integration-jobs.test.ts src/lib/integrations/open-banking-provider.test.ts
npx tsc --noEmit
```

When changing matching logic, add a unit test that feeds a mixed `IN`/`OUT` pending set and asserts: no cross-tenant IDs accepted, unmatched rows stay `pending`, and a matched row produces exactly one posting call per transition.
