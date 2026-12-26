---
name: drizzle-rls-migrations
description: >-
  Guides schema changes and SQL migrations in Officia MENA using Drizzle ORM and
  PostgreSQL with mandatory Row Level Security (RLS), CHECK constraints, and
  pgvector support. Use this skill whenever creating or modifying Drizzle tables
  in src/lib/db/schema/* or adding SQL migrations in drizzle/.
---

# Drizzle Schema & PostgreSQL RLS Migrations

Database schemas live in `src/lib/db/schema/*` and SQL migrations in `drizzle/` (configured via `drizzle.config.ts` using `STORAGE_POSTGRES_URL`). Migrations are also traced into `/api/migrate` (`next.config.ts`).

## Mandatory Rules for Every Schema Change

1. **Idempotent DDL**:
   - Keep custom SQL migrations safe on both fresh and existing databases: use `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`, and `CREATE EXTENSION IF NOT EXISTS vector`.
   - Separate statements with Drizzle's `--> statement-breakpoint` marker when authoring SQL migrations.
2. **Explicit RLS on Every Tenant-Owned Table**:
   - Every table containing a `tenant_id` column MUST enable RLS and define an explicit policy matching the convention in `drizzle/0009_tenant_row_level_security.sql`:

   ```sql
   ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
   CREATE POLICY tenant_isolation ON <table_name>
     USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
     WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
   ```

   - **Never use dynamic SQL (`DO $$ ... EXECUTE ...`)** for RLS policies. Statements must remain explicit so migration runners and security audits can statically verify every protected table.
   - If a table holds shared global records (e.g., `document_chunks` for `zatca_regulation` where `tenant_id IS NULL`), document and verify the exact read/write split policy so tenants cannot write or mutate global rows.
3. **Database-Level Data Integrity**:
   - Add `CHECK (...) NOT VALID` constraints (or full `CHECK` on new tables) for domain enums (roles, invoice/expense/ZATCA statuses) and non-negative monetary invariants.
   - Enforce tenant-scoped uniqueness via composite unique indexes (e.g., `(tenant_id, invoice_number)`, `(tenant_id, idempotency_key)`).
   - Index foreign keys and `(tenant_id, created_at)` / `(tenant_id, status)` columns for dashboard queries.
4. **pgvector Columns**:
   - Embeddings use Google `text-embedding-004` with `vector(768)` (`document_chunks`, invoice embeddings). Keep dimensions consistent at `768` unless migrating all embeddings together.
5. **Schema Exports**:
   - Export every new table and relation from `src/lib/db/schema/index.ts` so `drizzle(client, { schema })` in `src/lib/db/db.ts` includes it.

## Workflow

1. Edit or add the Drizzle schema file under `src/lib/db/schema/` and re-export in `src/lib/db/schema/index.ts`.
2. Generate the migration (`npm run db:generate`) or author the next numbered SQL file in `drizzle/` (updating `drizzle/meta/_journal.json` if required by Drizzle Kit).
3. Audit the generated SQL for:
   - `ENABLE ROW LEVEL SECURITY` + `CREATE POLICY tenant_isolation` on every new tenant table.
   - Idempotency (`IF NOT EXISTS` where appropriate).
   - No destructive `DROP TABLE` / `DROP COLUMN` without an explicit deprecation step.
4. Check if `src/app/api/migrate/route.ts` or RLS tests (`tests/tenant-security.test.ts`) maintain a list of protected tables and update them.

## Verification

```bash
npm run typecheck
npx vitest run tests/tenant-security.test.ts tests/tenant-db-context.test.ts
```

When a local PostgreSQL instance is configured in `.env.local`, also verify migration execution with `npm run db:migrate`.
