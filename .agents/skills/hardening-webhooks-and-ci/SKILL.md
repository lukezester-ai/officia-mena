---
name: hardening-webhooks-and-ci
description: >-
  Guides security hardening of Next.js headers/CSP, Stripe and Resend webhooks,
  cron endpoints, Open Banking integrations, Vitest/Playwright CI checks, and
  repository hygiene in Officia MENA. Use this skill when editing next.config.ts,
  middleware, webhook/cron routes, integration jobs, CI workflows, E2E tests, or
  preparing production-readiness PRs.
---

# Security Hardening, Webhooks & CI Verification

This skill covers infrastructure hardening, external webhook/cron boundaries, and the CI verification pipeline for `officia-mena-hardening`.

## Key Files

- `next.config.ts`, `src/middleware.ts`, `vercel.json`
- `src/app/api/webhooks/stripe/route.ts`, `src/app/api/webhooks/resend/route.ts`
- `src/app/api/cron/maestro-monitor/route.ts`, `financial-analysis/route.ts`, `integration-worker/route.ts`
- `src/lib/integrations/open-banking-provider.ts`, `bank-sync.ts`, `connectors.ts`, `jobs.ts`
- `.github/workflows/ci.yml`, `playwright.config.ts`, `vitest.config.ts`

## Hardening Rules

1. **Webhooks — Verify Signature First, Deduplicate Atomically**:
   - **Stripe (`/api/webhooks/stripe`)**: Always read raw `await req.text()`, require `Stripe-Signature`, verify via `stripe.webhooks.constructEvent(body, signature, process.env.STRIPE_WEBHOOK_SECRET!)`, and insert into `stripeEvents` with `.onConflictDoNothing().returning()` before applying state changes inside `withTenantDb(tenantId, ...)`.
   - **Resend (`/api/webhooks/resend`)**: Fail closed (`503`) if `RESEND_API_KEY` or `RESEND_WEBHOOK_SECRET` is missing; verify Svix headers (`svix-id`/`webhook-id`, timestamp, signature) via `resend.webhooks.verify(...)`; deduplicate via `emailDeliveryEvents.providerEventId`; never persist sensitive email bodies in `metadata`.
2. **Cron & Integration Security**:
   - Every route under `src/app/api/cron/*` MUST call `requireBearerSecret(request, 'CRON_SECRET')` before any DB query.
   - Iterate tenants explicitly and wrap each tenant's work inside `withTenantDb(tenant.id, ...)`.
   - Open Banking (`OPEN_BANKING_TENANT_ID`, `OPEN_BANKING_ENV`) must verify consent ownership against the active tenant before syncing transactions.
3. **Security Headers & CSP (`next.config.ts`)**:
   - Maintain `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, HSTS preload, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, and `poweredByHeader: false` in production.
   - Keep `Content-Security-Policy` minimal (`unsafe-eval` ONLY in development). Remove unused legacy origins when auditing (e.g., stale `https://*.clerk.accounts.dev` in `img-src` now that auth uses NextAuth).
   - Keep Sentry sourcemaps disabled when `SENTRY_AUTH_TOKEN` is absent and never commit secrets or `.env.local`.
4. **Repository & Build Hygiene**:
   - Do not leave ad-hoc root debug scripts (`test-db.js`..`test-db-5.js`, `test-supabase.js`, `enable-vector.js`, `generate-sql.js`) in production branches; flag or remove them during release hardening.
   - `.github/workflows/ci.yml` runs with `submodules: false` (for `agrinexus-law`) and placeholder `DATABASE_URL` during `npm run ci`; ensure build and unit tests never require a live production database connection.

## Verification Pipeline

Run the full local CI gate before finalizing any PR:

```bash
npm run ci
```

(`npm run ci` executes `eslint` -> `tsc --noEmit` -> `vitest run` -> `next build`.)

For integration and E2E verification:

```bash
npx vitest run tests/integration-jobs.test.ts src/lib/integrations/open-banking-provider.test.ts
npm run test:e2e -- --project=public-chromium
```

For authenticated dashboard E2E tests, provide `PLAYWRIGHT_AUTH_STATE` and run `--project=authenticated-chromium`.
