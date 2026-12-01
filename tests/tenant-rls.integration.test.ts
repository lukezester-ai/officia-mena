import { describe, expect, it } from 'vitest';
import { and, eq, sql } from 'drizzle-orm';
import { db, withTenantDb } from '@/lib/db/db';
import { tenants } from '@/lib/db/schema/tenants';
import { clients } from '@/lib/db/schema/clients';
import { bankingConsents } from '@/lib/db/schema/bank';
import { aiTrainingData } from '@/lib/db/schema/ai_extensions';
import { employees } from '@/lib/db/schema/hr';
import { leaveBalances, leaveRequests, leaveTypes } from '@/lib/db/schema/hr_extensions';

const databaseUrl = process.env.TENANT_RLS_TEST_DATABASE_URL;
const integration = databaseUrl ? describe : describe.skip;

integration('PostgreSQL tenant RLS integration', () => {
  const tenantA = crypto.randomUUID();
  const tenantB = crypto.randomUUID();
  const clientA = crypto.randomUUID();
  const employeeA = crypto.randomUUID();
  const leaveTypeA = crypto.randomUUID();
  const leaveBalanceA = crypto.randomUUID();
  const leaveRequestA = crypto.randomUUID();
  const consentA = crypto.randomUUID();
  const trainingA = crypto.randomUUID();

  it('prevents cross-tenant read, update and forged inserts on core and sensitive tables', async () => {
    if (!databaseUrl) return;
    process.env.DATABASE_URL = databaseUrl;
    process.env.POSTGRES_URL = databaseUrl;
    process.env.STORAGE_POSTGRES_URL = databaseUrl;
    const roleRows = await db.execute(sql`select rolsuper as superuser, rolbypassrls as bypass from pg_roles where rolname = current_user`);
    if (roleRows[0]?.superuser || roleRows[0]?.bypass) throw new Error('TENANT_RLS_TEST_DATABASE_URL must use a non-superuser role without BYPASSRLS.');

    await db.insert(tenants).values([
      { id: tenantA, name: 'RLS test A', crn: `RLS-${tenantA}` },
      { id: tenantB, name: 'RLS test B', crn: `RLS-${tenantB}` },
    ]);
    try {
      await withTenantDb(tenantA, async () => db.insert(clients).values({ id: clientA, tenantId: tenantA, companyName: 'Tenant A client' }));
      await withTenantDb(tenantA, async () => db.insert(employees).values({ id: employeeA, tenantId: tenantA,
        employeeId: `RLS-${employeeA}`, firstName: 'RLS', lastName: 'Employee', basicSalary: '1000', joinDate: '2026-01-01' }));
      await withTenantDb(tenantA, async () => db.insert(leaveTypes).values({ id: leaveTypeA, tenantId: tenantA,
        name: 'RLS leave', code: `RLS${leaveTypeA.slice(0, 6)}`, daysPerYear: 10 }));
      await withTenantDb(tenantA, async () => db.insert(leaveBalances).values({ id: leaveBalanceA, tenantId: tenantA,
        employeeId: employeeA, leaveTypeId: leaveTypeA, year: 2026, totalDays: 10, usedDays: 1 }));
      await withTenantDb(tenantA, async () => db.insert(leaveRequests).values({ id: leaveRequestA, tenantId: tenantA,
        employeeId: employeeA, leaveTypeId: leaveTypeA, startDate: '2026-12-10', endDate: '2026-12-11', totalDays: 2 }));
      await withTenantDb(tenantA, async () => db.insert(bankingConsents).values({ id: consentA, tenantId: tenantA,
        provider: 'rls-test', externalConsentId: consentA, scopes: ['accounts:read'] }));
      await withTenantDb(tenantA, async () => db.insert(aiTrainingData).values({ id: trainingA, tenantId: tenantA,
        dataType: 'user_feedback', version: 'rls-test', data: { private: true } }));

      const visibleToB = await withTenantDb(tenantB, async () => db.select().from(clients).where(eq(clients.id, clientA)));
      expect(visibleToB).toHaveLength(0);
      const updatedByB = await withTenantDb(tenantB, async () => db.update(clients).set({ companyName: 'cross-tenant edit' })
        .where(eq(clients.id, clientA)).returning({ id: clients.id }));
      expect(updatedByB).toHaveLength(0);
      await expect(withTenantDb(tenantB, async () => db.insert(clients).values({ tenantId: tenantA, companyName: 'forged tenant row' })))
        .rejects.toThrow();
      const protectedRows = await Promise.all([
        withTenantDb(tenantB, async () => db.select().from(leaveBalances).where(eq(leaveBalances.id, leaveBalanceA))),
        withTenantDb(tenantB, async () => db.select().from(leaveRequests).where(eq(leaveRequests.id, leaveRequestA))),
        withTenantDb(tenantB, async () => db.select().from(bankingConsents).where(eq(bankingConsents.id, consentA))),
        withTenantDb(tenantB, async () => db.select().from(aiTrainingData).where(eq(aiTrainingData.id, trainingA))),
      ]);
      for (const rows of protectedRows) expect(rows).toHaveLength(0);
      const blockedUpdates = await Promise.all([
        withTenantDb(tenantB, async () => db.update(leaveBalances).set({ usedDays: 9 }).where(eq(leaveBalances.id, leaveBalanceA)).returning({ id: leaveBalances.id })),
        withTenantDb(tenantB, async () => db.update(leaveRequests).set({ reason: 'cross-tenant edit' }).where(eq(leaveRequests.id, leaveRequestA)).returning({ id: leaveRequests.id })),
        withTenantDb(tenantB, async () => db.update(bankingConsents).set({ status: 'revoked' }).where(eq(bankingConsents.id, consentA)).returning({ id: bankingConsents.id })),
        withTenantDb(tenantB, async () => db.update(aiTrainingData).set({ data: { private: false } }).where(eq(aiTrainingData.id, trainingA)).returning({ id: aiTrainingData.id })),
      ]);
      for (const rows of blockedUpdates) expect(rows).toHaveLength(0);
      const stillOwnedByA = await withTenantDb(tenantA, async () => db.select().from(clients).where(and(eq(clients.id, clientA), eq(clients.tenantId, tenantA))));
      expect(stillOwnedByA).toHaveLength(1);
    } finally {
      await withTenantDb(tenantA, async () => {
        await db.delete(leaveBalances).where(eq(leaveBalances.id, leaveBalanceA));
        await db.delete(leaveRequests).where(eq(leaveRequests.id, leaveRequestA));
        await db.delete(leaveTypes).where(eq(leaveTypes.id, leaveTypeA));
        await db.delete(employees).where(eq(employees.id, employeeA));
        await db.delete(bankingConsents).where(eq(bankingConsents.id, consentA));
        await db.delete(aiTrainingData).where(eq(aiTrainingData.id, trainingA));
        await db.delete(clients).where(eq(clients.id, clientA));
      });
      await db.delete(tenants).where(sql`${tenants.id} in (${tenantA}::uuid, ${tenantB}::uuid)`);
    }
  });
});
