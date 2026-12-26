---
name: tenant-rls-security
description: >-
  Enforces multi-tenant isolation, PostgreSQL Row Level Security (RLS) context,
  NextAuth fail-closed authentication, and RBAC authorization across Officia MENA.
  Use this skill when adding or auditing Server Actions, API routes, cron handlers,
  webhooks, or database queries in Officia MENA, or when investigating cross-tenant
  or IDOR security issues.
---

# Tenant Isolation, RLS & RBAC Security

Officia MENA is a multi-tenant ERP serving financial, tax, and HR data. Tenant isolation is **fail-closed** at both the application layer (`AsyncLocalStorage`) and the database layer (PostgreSQL RLS via `app.tenant_id`).

## Core Invariants

1. **Never trust client-supplied `tenantId`**:
   - Always resolve the active tenant from the authenticated session via `getTenant()` / `requireTenant()` in `src/lib/auth/get-tenant.ts`.
   - In Server Actions and API routes, never accept `tenantId` from request body, query params, or form fields.
2. **Always execute DB operations inside tenant context**:
   - `db` in `src/lib/db/db.ts` is a Proxy backed by `AsyncLocalStorage`.
   - Prefer `withTenantDb(tenantId, async (tenantDb) => ...)` for multi-statement transactions, cron loops, and webhooks. It executes `set_config('app.tenant_id', tenantId, true)` and enforces a `30000ms` `statement_timeout`.
   - Never cross tenant boundaries inside a single request (`setTenantContext` and `withTenantDb` throw `Tenant context mismatch.`).
   - For pre-authentication email lookup only, use `withUserLookupDb(email, cb)` (sets `app.user_email` with `10000ms` timeout).
3. **Defense-in-depth `WHERE` clauses**:
   - Even with RLS active, every `select`, `update`, and `delete` on tenant-owned tables MUST explicitly include `eq(table.tenantId, tenant.id)` alongside resource ID predicates to prevent IDOR if a superuser/bypass role is accidentally used.
4. **RBAC Enforcement**:
   - Roles defined in `src/lib/auth/rbac.ts`: `'admin' | 'finance' | 'manager' | 'member'`.
   - Guard privileged mutations (accounting postings, approvals, billing, ZATCA submissions, HR/payroll, company-wide AI memory) with `requireRole(...)`.
   - Ensure `requireTenant()` (or `setTenantContext`) is established before calling `requireRole(...)` so the `users` lookup executes within the proper context.
5. **API & Cron Authentication (`src/lib/auth/api.ts`)**:
   - Dashboard/user API routes: use `requireApiUser()` + `requireTenant()`.
   - Scheduled/admin bearer routes: use `requireBearerSecret(request, 'CRON_SECRET')` (uses `timingSafeEqual` and fails closed with `503` when unset).
   - Never ship demo login enabled (`ENABLE_DEMO_LOGIN` must default to `"false"`).

## Security Audit Workflow

When creating or modifying any route (`src/app/api/**`) or Server Action (`src/app/dashboard/**/actions.ts`, `*-actions.ts`):

1. **Auth & Role Check**: Confirm `requireTenant()` / `requireApiUser()` / `requireBearerSecret()` and `requireRole(...)` run at the very top of the handler.
2. **Input Validation**: Parse all external inputs with Zod v4 schemas (`zod`) before touching the database; validate UUIDs, numeric bounds, and enum values.
3. **Tenant Scope Check**: Verify every query/mutation is wrapped in tenant context (`requireTenant()` or `withTenantDb(tenantId, ...)`) and filters by `tenantId`.
4. **Error Hygiene**: Return sanitized messages via `getErrorMessage` (`src/lib/errors.ts`); never leak stack traces, SQL errors, or cross-tenant existence hints (`404`/generic error on unauthorized IDs).
5. **Audit Logging**: Record sensitive mutations in `auditLogs` (`src/lib/db/schema/audit_logs.ts`) with `tenantId`, `userId`, `entityType`, `entityId`, and `action`.

## Verification

Run the tenant isolation and security test suites plus typecheck:

```bash
npx vitest run tests/tenant-security.test.ts tests/tenant-db-context.test.ts
npm run typecheck
```
