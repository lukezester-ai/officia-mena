'use server';

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { db, withTenantDb } from '@/lib/db/db';
import { requireTenant } from '@/lib/auth/get-tenant';
import { requireRole } from '@/lib/auth/rbac';
import { invoicePayments } from '@/lib/db/schema/invoice_payments';
import { invoices } from '@/lib/db/schema/invoices';
import { postInvoicePayment, postIssuedInvoice } from '@/lib/accounting/postings';
import { getErrorMessage } from '@/lib/errors';

const paymentSchema = z.object({ invoiceId: z.string().uuid(), amount: z.number().finite().positive().max(999_999_999.99),
  method: z.enum(['cash', 'card', 'bank_transfer', 'other']), reference: z.string().trim().max(255).optional(),
  notes: z.string().trim().max(2000).optional(), idempotencyKey: z.string().uuid().optional() });

export async function recordInvoicePayment(input: unknown) {
  try {
    const actor = await requireRole('admin', 'finance');
    const tenant = await requireTenant();
    if (actor.tenantId !== tenant.id) throw new Error('Forbidden');
    const data = paymentSchema.parse(input);
    const result = await withTenantDb(tenant.id, async (tx) => {
      const [invoice] = await tx.select().from(invoices)
        .where(and(eq(invoices.id, data.invoiceId), eq(invoices.tenantId, tenant.id))).for('update').limit(1);
      if (!invoice || ['draft', 'cancelled'].includes(invoice.status || '')) throw new Error('Issued invoice not found.');
      const history = await tx.select({ amount: invoicePayments.amount }).from(invoicePayments)
        .where(and(eq(invoicePayments.invoiceId, invoice.id), eq(invoicePayments.tenantId, tenant.id)));
      if (invoice.status === 'paid' && history.length === 0) throw new Error('This invoice was marked paid before payment tracking was enabled. Do not record it again.');
      const alreadyPaid = history.reduce((sum, payment) => sum + Number(payment.amount), 0);
      const idempotencyKey = data.idempotencyKey || crypto.randomUUID();
      const [previouslyRecorded] = await tx.select({ id: invoicePayments.id }).from(invoicePayments)
        .where(and(eq(invoicePayments.tenantId, tenant.id), eq(invoicePayments.idempotencyKey, idempotencyKey))).limit(1);
      if (previouslyRecorded) return { paymentId: previouslyRecorded.id, paidTotal: alreadyPaid,
        remaining: Math.max(0, Number(invoice.totalAmount) - alreadyPaid), isFullyPaid: alreadyPaid >= Number(invoice.totalAmount) - 0.005 };
      const remaining = Math.max(0, Number(invoice.totalAmount) - alreadyPaid);
      const amountCents = Math.round(data.amount * 100);
      if (amountCents > Math.round(remaining * 100)) throw new Error(`Payment exceeds the outstanding balance (${remaining.toFixed(2)} ${invoice.currency}).`);
      const [payment] = await tx.insert(invoicePayments).values({ tenantId: tenant.id, invoiceId: invoice.id,
        amount: (amountCents / 100).toFixed(2), currency: invoice.currency || 'SAR', paidAt: new Date(),
        method: data.method, reference: data.reference || null, notes: data.notes || null,
        idempotencyKey, recordedByUserId: actor.id }).returning();
      const paidTotal = alreadyPaid + amountCents / 100;
      const isFullyPaid = paidTotal >= Number(invoice.totalAmount) - 0.005;
      if (isFullyPaid) await tx.update(invoices).set({ status: 'paid', updatedAt: new Date() })
        .where(and(eq(invoices.id, invoice.id), eq(invoices.tenantId, tenant.id)));
      await postIssuedInvoice({ tenantId: tenant.id, invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber,
        clientName: invoice.clientName, subtotal: invoice.subtotal, vatAmount: invoice.vatAmount,
        totalAmount: invoice.totalAmount, currency: invoice.currency, entryDate: invoice.issueDate });
      await postInvoicePayment({ tenantId: tenant.id, invoiceId: invoice.id, sourceId: payment.id,
        invoiceNumber: invoice.invoiceNumber, clientName: invoice.clientName, amount: amountCents / 100,
        currency: invoice.currency, entryDate: payment.paidAt });
      return { paymentId: payment.id, paidTotal, remaining: Math.max(0, Number(invoice.totalAmount) - paidTotal), isFullyPaid };
    });
    revalidatePath('/dashboard/invoices');
    revalidatePath(`/dashboard/invoices/${data.invoiceId}`);
    revalidatePath('/dashboard/accounting');
    revalidatePath('/dashboard/reports/receivables');
    return { success: true, data: result };
  } catch (error) { return { success: false, error: getErrorMessage(error) }; }
}
