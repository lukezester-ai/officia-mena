---
name: audit-trail-observability
description: >-
  Guides append-only audit logging, PII-safe error reporting with Sentry, client
  error intake, error-boundary UX and failure-handling conventions in Officia
  MENA. Use this skill when adding audit log writes, touching src/lib/errors.ts,
  the Sentry config/instrumentation files, src/app/global-error.tsx,
  src/app/dashboard/error.tsx, src/app/api/client-errors/, or any catch block in
  financial, HR, AI and integration code.
---

# Audit Trail & Observability

Financial and HR mutations must be reconstructable from `audit_logs`, while runtime failures go to Sentry and the client-error intake without ever carrying personal data, secrets or raw AI prompts. Logging is part of the compliance surface, not an afterthought.

## Key Modules & Tables

- `src/lib/db/schema/audit_logs.ts` — `audit_logs`: `tenantId` (not null), `userId` (nullable for system/webhook actors), `entityType` (<= 64 chars), `entityId`, `action` (<= 32 chars, e.g. `CREATE`, `UPDATE`, `DELETE`, `POST`, `AI_PROPOSE`, `INTEGRATION_DONE`), `oldValues` / `newValues` jsonb, `ipAddress`, `createdAt`; indexes on `(tenant_id, entity_type, entity_id)` and `(tenant_id, created_at)`
- `src/lib/errors.ts` — `getErrorMessage`, `getErrorStack`, `getErrorCause`, `isNextRedirectError`
- `src/instrumentation.ts`, `src/instrumentation-client.ts`, `src/sentry.server.config.ts`, `src/sentry.edge.config.ts`, `next.config.ts` (`withSentryConfig`)
- `src/app/global-error.tsx`, `src/app/dashboard/error.tsx`, `src/app/api/client-errors/route.ts`
- Existing audit writers: `src/lib/ai/actions.ts`, `src/lib/ai/memory.ts`, `src/lib/ai/monitoring.ts`, `src/lib/integrations/jobs.ts`, `src/app/dashboard/ai-maestro/inbox/actions.ts`

## Rules

1. **Audit logging is append-only**:
   - Never `UPDATE` or `DELETE` rows in `audit_logs`; corrections are new rows. Do not add cascading deletes that would drop audit history with a tenant or document.
   - Every write log carries `tenantId` resolved server-side. Use `userId: null` only for genuine system actors (webhook, cron worker); otherwise record the acting user from the session.
   - `entityType` and `action` are short uppercase tokens; `entityId` is the affected row's UUID (for action/proposal rows, the proposal ID).
2. **Write an audit entry for every state-changing boundary**:
   - Financial documents (invoice issued/paid/cancelled, journal posted/reversed, expense approved, payroll paid), document approvals, AI proposal creation/approval/execution, memory changes, and integration job completion/failure (including ZATCA submission) each require a row in the same logical operation as the mutation.
   - `oldValues` / `newValues` hold only the changed business fields (amounts, status, IDs). Never persist passwords, password hashes, session tokens, API keys, full request bodies, raw PDF text or raw chat content. Keep values small; jsonb payloads should be diffs, not full row dumps.
   - Combine the audit insert with the state change inside the same `db.transaction` where the code already uses one, so a failed mutation cannot leave a phantom audit row or vice versa.
3. **Error reporting is PII-safe**:
   - All Sentry configs keep `sendDefaultPii: false` and the existing sample rates (`tracesSampleRate` 0.1 in production, replays disabled). Do not enable session replay, `sendDefaultPii`, or attach request bodies/headers.
   - Server and edge Sentry stay disabled unless `SENTRY_DSN` is set; sourcemaps upload only when `SENTRY_AUTH_TOKEN` exists (see `hardening-webhooks-and-ci`). Do not hardcode a DSN or commit `.env.local`.
   - `global-error.tsx` captures the exception and posts `{ message, stack, digest, path }` to `/api/client-errors` with `keepalive`; the route requires an authenticated session, truncates `message` (500), `stack` (4000), `digest` (200) and `path` (500), and only `console.error`s the sanitized event. Keep those bounds if you add fields, and never echo the payload back.
4. **Catch-block conventions**:
   - Use `getErrorMessage(error)` for user/DB-facing messages and `getErrorStack` only in server logs. Do not leak raw driver errors, SQL or stack traces to clients — server actions return `{ success: false, error }` with a short message.
   - Before swallowing an error in a `catch`, ask whether it hides a financial inconsistency; best-effort side effects (receipt email after a verified Stripe event) may be caught and logged, core mutations must rethrow or return failure.
   - When rethrowing inside `try/catch` around Next.js navigation, rethrow redirect errors untouched using `isNextRedirectError(error)` instead of converting them into `{ success: false }`.
   - `console.error` is for sanitized structured context (operation, entity ID, digest) — not entire objects that may include credentials or PII.
5. **AI telemetry stays hashed**:
   - AI run records and `knowledgeRetrievalEvents` store `queryHash` (SHA-256), routing, token counts, latency and citation metrics only. Never add raw prompts, raw user queries, document chunks or completions to logs, Sentry breadcrumbs or audit rows (see `maestro-ai-governance`).
6. **Cron, webhooks and workers**:
   - Background paths log identifiers (`jobId`, `tenantId`, provider event ID) rather than payloads; external provider responses are trimmed to status codes and messages. Combine with the idempotency rows (`stripe_events`, `email_delivery_events`) for tracing.

## Verification

```bash
npx tsc --noEmit
npx eslint src/lib src/app
npx vitest run
```

For a new audit write, add or extend a unit test that asserts the row contains `tenantId`, the expected `action`, and no field values beyond the allowed business keys. For error-path changes, force the failure locally and confirm the client receives an Arabic fallback while the server log carries only the sanitized message and digest.
