import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../drizzle/0021_tenant_rls_coverage.sql', import.meta.url), 'utf8');

describe('tenant RLS migration coverage', () => {
  it('enables and forces row security for every public tenant-owned table', () => {
    expect(migration).toContain("column_name = 'tenant_id'");
    expect(migration).toContain('ENABLE ROW LEVEL SECURITY');
    expect(migration).toContain('FORCE ROW LEVEL SECURITY');
    expect(migration).toContain("current_setting(''app.tenant_id'', true)");
    expect(migration).toContain('WITH CHECK');
  });
});
