-- Apply tenant isolation to every tenant-owned table, including extension tables
-- added after the original RLS migration. FORCE makes table owners obey RLS too.
DO $$
DECLARE
  target record;
BEGIN
  FOR target IN
    SELECT c.table_schema, c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.column_name = 'tenant_id'
      AND c.table_schema = 'public'
      AND c.table_name NOT LIKE 'drizzle_%'
      AND t.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', target.table_schema, target.table_name);
    EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', target.table_schema, target.table_name);
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = target.table_schema
        AND tablename = target.table_name
        AND policyname = 'tenant_isolation_v2'
    ) THEN
      EXECUTE format(
        'CREATE POLICY tenant_isolation_v2 ON %I.%I USING (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)',
        target.table_schema, target.table_name
      );
    END IF;
  END LOOP;
END $$;
