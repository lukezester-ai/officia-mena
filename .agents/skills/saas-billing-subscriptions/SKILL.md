---
name: saas-billing-subscriptions
description: >-
  Guides tenant subscription billing in Officia MENA: Stripe Checkout and Billing
  Portal sessions, the subscriptions table, plan identifiers, webhook-driven
  status sync, idempotent event handling and receipt emails. Use this skill when
  editing src/app/dashboard/settings/billing/, src/lib/stripe/, src/lib/db/schema/
  subscriptions.ts, the Stripe webhook route, pricing pages, or adding plan-based
  gating and entitlements.
---

# SaaS Billing & Subscriptions

Stripe is used only for tenant subscription plans (digital SaaS billing). It is separate from customer invoicing and ZATCA e-invoicing in `invoicing-receivables-lifecycle` / `zatca-phase2-compliance`. Webhook signature and dedupe hardening is described in `hardening-webhooks-and-ci`; this skill covers the subscription domain.

## Key Modules & Tables

- `src/lib/db/schema/subscriptions.ts` — `subscriptions`: one row per tenant (`subscriptions_tenant_unique`), plus unique `stripeCustomerId` and `stripeSubscriptionId`; `planId` (`free | pro | enterprise`, default `free`), `status`, `currentPeriodEnd`
- `src/lib/db/schema/stripe_events.ts` — `stripe_events` (`eventId` primary key, `eventType`, `processedAt`) for webhook idempotency
- `src/lib/stripe/server.ts` — lazy `Proxy` around `new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: '2026-06-24.dahlia' })`; throws at first use if the key is missing
- `src/lib/stripe/client.ts` — browser-side Stripe.js
- `src/app/dashboard/settings/billing/actions.ts` — `createCheckoutSession(planId)`, `createPortalSession()`
- `src/app/api/webhooks/stripe/route.ts` — handles `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`
- `src/lib/integrations/connectors.ts` — `sendIntegrationEmail` (Resend) used for the payment receipt

## Rules

1. **Plan -> price mapping is env-only**:
   - `pro` maps to `STRIPE_PRO_PRICE_ID`, `enterprise` to `STRIPE_ENTERPRISE_PRICE_ID`; `free` never gets a checkout session. Unknown `planId` must throw `Invalid plan` before any Stripe call.
   - Never hardcode amount, currency or price IDs in code. The SAR figures in `src/components/marketing/Pricing.tsx` are marketing copy, not a source of truth for billing logic or plan limits.
2. **Checkout & portal**:
   - Both actions require `requireRole('admin')` and `requireTenant()`. Checkout creates (or reuses) a Stripe customer keyed by `subscriptions.stripeCustomerId`, and stores `metadata.tenantId` on both the session and `subscription_data`. Only the authenticated tenant's own `tenant.id` may be written to metadata — never a client-supplied value.
   - Return URLs use `process.env.NEXT_PUBLIC_SITE_URL` with a `http://localhost:3000` fallback and keep the `?success=true` / `?canceled=true` marker params on `/dashboard/settings/billing`.
   - `createPortalSession` throws when no `stripeCustomerId` exists; do not create a customer there.
   - When creating a customer, persist the customer ID on the tenant's `subscriptions` row so retries do not create duplicate Stripe customers.
3. **Webhook sync is the only source of subscription state**:
   - Verify the raw body with `stripe.webhooks.constructEvent(body, signature, STRIPE_WEBHOOK_SECRET!)` and insert into `stripeEvents` with `.onConflictDoNothing({ target: stripeEvents.eventId }).returning()`. If nothing is returned, reply `200` immediately.
   - Apply subscription writes inside `withTenantDb(tenantId, ...)` using `tenantId` from Stripe `metadata`, and upsert against the unique `tenantId` row. `currentPeriodEnd` is `subscription.items.data[0].current_period_end * 1000`.
   - `customer.subscription.updated` and `customer.subscription.deleted` both update `status` and `currentPeriodEnd` for the tenant resolved from subscription metadata (abort with `400` if tenant metadata is missing). Deletion must not remove the `subscriptions` row, so `stripeCustomerId` survives for reactivation; because `planId` is not rewritten on cancellation, entitlement checks must fail closed to `free` whenever `status` is not an active/trialing value.
   - Receipt email is best-effort: catch failures so a Resend outage never rolls back or 500s a verified Stripe event. Never log the Stripe signature, secret key or full event payload.
4. **Entitlements are server-side**:
   - Any plan-based feature gate must read `subscriptions.planId`/`status` for the resolved tenant server-side (fail closed to `free` when no row exists or status is not active/trialing). Never trust a plan value from the client, query string, session metadata or Stripe checkout metadata alone.
   - `planId` values are lowercase `free`, `pro`, `enterprise`; `status` mirrors Stripe subscription status strings.
5. **Secrets and configuration**:
   - Required env: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_PRO_PRICE_ID`, `STRIPE_ENTERPRISE_PRICE_ID`, `NEXT_PUBLIC_SITE_URL`; optional `RESEND_API_KEY`/`REPORT_FROM_EMAIL` for receipts.
   - `src/lib/stripe/server.ts` is server-only; never import it from a client component. Browser code uses `src/lib/stripe/client.ts`.
   - Stripe hosts must stay allowlisted in CSP (`next.config.ts` `script-src`, `frame-src`, `connect-src`) before adding any new Stripe flow such as Elements.

## Verification

```bash
npx tsc --noEmit
npx eslint src/app/dashboard/settings/billing src/lib/stripe src/app/api/webhooks/stripe
npm run test
```

For webhook changes, replay two identical Stripe events with `stripe listen --forward-to localhost:3000/api/webhooks/stripe` and confirm only the first mutates `subscriptions`; then test `customer.subscription.deleted` and confirm the tenant reads as `free` through the server-side gate.
