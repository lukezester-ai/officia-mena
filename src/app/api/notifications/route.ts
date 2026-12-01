import { NextResponse } from 'next/server';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { requireTenant } from '@/lib/auth/get-tenant';
import { db } from '@/lib/db/db';
import { aiInboxItems } from '@/lib/db/schema/ai_inbox';

export async function GET() {
  try {
    const tenant = await requireTenant();
    const [summary] = await db.select({ count: sql<number>`count(*)` }).from(aiInboxItems)
      .where(and(eq(aiInboxItems.tenantId, tenant.id), inArray(aiInboxItems.status, ['open', 'snoozed'])));
    const data = await db.select({ id: aiInboxItems.id, title: aiInboxItems.title, description: aiInboxItems.description,
      priority: aiInboxItems.priority, type: aiInboxItems.type, createdAt: aiInboxItems.createdAt, metaJson: aiInboxItems.metaJson })
      .from(aiInboxItems).where(and(eq(aiInboxItems.tenantId, tenant.id), inArray(aiInboxItems.status, ['open', 'snoozed'])))
      .orderBy(desc(aiInboxItems.detectedAt)).limit(8);
    return NextResponse.json({ success: true, count: Number(summary?.count || 0), data });
  } catch {
    return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
  }
}
