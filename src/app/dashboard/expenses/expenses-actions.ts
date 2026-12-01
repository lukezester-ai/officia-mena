'use server';

import { db } from '@/lib/db/db';
import { expenses } from '@/lib/db/schema/expenses';
import { and, desc, eq } from 'drizzle-orm';
import { requireTenant } from '@/lib/auth/get-tenant';
import { revalidatePath } from 'next/cache';
import { postApprovedExpense } from '@/lib/accounting/postings';
import { requireRole } from '@/lib/auth/rbac';
import { z } from 'zod';

const expenseSchema = z.object({
  description: z.string().trim().min(1).max(1000),
  amount: z.number().finite().positive().max(999_999_999.99),
  category: z.string().trim().min(1).max(50),
  vatCategory: z.enum(['standard', 'reduced', 'zero_rated', 'exempt', 'out_of_scope']),
  supplyType: z.enum(['domestic', 'export', 'reverse_charge', 'intra_gcc']),
  expenseDate: z.string().datetime(),
});

export async function getExpenses() {
  try {
    const tenant = await requireTenant();
    const data = await db
      .select({
        id: expenses.id,
        description: expenses.description,
        amount: expenses.amount,
        currency: expenses.currency,
        expenseDate: expenses.expenseDate,
        category: expenses.category,
        status: expenses.status,
      })
      .from(expenses)
      .where(eq(expenses.tenantId, tenant.id))
      .orderBy(desc(expenses.createdAt))
      .limit(50);
      
    return { success: true, data };
  } catch (error: unknown) {
    return { success: false, error: (error instanceof Error ? error.message : String(error)) };
  }
}

export async function createExpense(data: {
  description: string;
  amount: number;
  category: string;
  vatCategory: 'standard' | 'reduced' | 'zero_rated' | 'exempt' | 'out_of_scope';
  supplyType: 'domestic' | 'export' | 'reverse_charge' | 'intra_gcc';
  expenseDate: string; // ISO string
}) {
  try {
    const tenant = await requireTenant();
    data = expenseSchema.parse(data);
    const taxRate = tenant.vatRates?.find((item) => item.code === data.vatCategory && item.supplyType === data.supplyType)?.rate
      ?? (data.vatCategory === 'standard' && data.supplyType === 'domestic' ? Number(tenant.defaultVatRate) : undefined);
    if (taxRate === undefined) throw new Error('Configure this purchase tax category and supply type in Tax settings.');
    
    await db.insert(expenses).values({
      tenantId: tenant.id,
      description: data.description,
      amount: data.amount.toString(),
      currency: tenant.baseCurrency || 'SAR',
      vatRate: Number(taxRate).toFixed(2), vatCategory: data.vatCategory, supplyType: data.supplyType,
      category: data.category,
      expenseDate: new Date(data.expenseDate),
      status: 'pending',
    });
    
    revalidatePath('/dashboard/expenses');
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: (error instanceof Error ? error.message : String(error)) };
  }
}

export async function approveExpense(id: string) {
  try {
    await requireRole('admin', 'finance');
    const tenant = await requireTenant();

    const [expense] = await db
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.tenantId, tenant.id)))
      .limit(1);

    if (!expense) {
      return { success: false, error: 'Expense not found' };
    }

    await db
      .update(expenses)
      .set({ status: 'approved', updatedAt: new Date() })
      .where(and(eq(expenses.id, id), eq(expenses.tenantId, tenant.id)));

    await postApprovedExpense({
      tenantId: tenant.id,
      expenseId: expense.id,
      description: expense.description,
      amount: expense.amount,
      vatRate: expense.vatRate,
      category: expense.category,
      currency: expense.currency,
      entryDate: expense.expenseDate,
    });

    revalidatePath('/dashboard/expenses');
    revalidatePath('/dashboard/accounting');
    return { success: true };
  } catch (error: unknown) {
    return { success: false, error: (error instanceof Error ? error.message : String(error)) };
  }
}
