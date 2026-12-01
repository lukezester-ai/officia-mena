import { eq } from 'drizzle-orm';
import { auth } from '@/auth';
import { withUserLookupDb } from '@/lib/db/db';
import { users } from '@/lib/db/schema/users';

export type UserRole = 'admin' | 'finance' | 'manager' | 'member' | 'ai-admin' | 'hr' | 'inventory';

export async function requireRole(...allowedRoles: UserRole[]) {
  const session = await auth();
  if (!session?.user?.email) throw new Error('Unauthorized');
  const sessionTenantId = (session.user as typeof session.user & { tenantId?: string | null }).tenantId;
  if (!sessionTenantId) throw new Error('Tenant not found');
  const [user] = await withUserLookupDb(session.user.email, (authDb) => authDb.select().from(users)
    .where(eq(users.email, session.user!.email!)).limit(1));
  if (!user || user.tenantId !== sessionTenantId || !allowedRoles.includes(user.role as UserRole)) {
    throw new Error('Forbidden');
  }
  return user;
}
