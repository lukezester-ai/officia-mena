'use server';

import { db } from '@/lib/db/db';
import { accounts, journalEntries, journalLines } from '@/lib/db/schema/accounting';
import { and, eq, gte, inArray, lt } from 'drizzle-orm';
import { requireTenant } from '@/lib/auth/get-tenant';
import { invoices } from '@/lib/db/schema/invoices';
import { expenses } from '@/lib/db/schema/expenses';

type MoneyInput = string | number | null | undefined;

function moneyToCents(value: MoneyInput) {
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  return Math.round(Number(value) * 100);
}

function centsToNumber(cents: number) {
  return Number((cents / 100).toFixed(2));
}

function monthRange(month: number, year: number) {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 1);
  return { start, end };
}

export async function generateVatReturn(month: number, year: number) {
  try {
    const tenant = await requireTenant();
    const { start, end } = monthRange(month, year);

    const outputAccountCode = tenant.outputVatAccountCode || '2100';
    const inputAccountCode = tenant.inputVatAccountCode || '1300';
    const [vatLines, invoiceRows, expenseRows] = await Promise.all([db
      .select({
        accountCode: accounts.code,
        debit: journalLines.debit,
        credit: journalLines.credit,
        entityId: journalLines.entityId,
      })
      .from(journalLines)
      .innerJoin(accounts, eq(journalLines.accountId, accounts.id))
      .innerJoin(journalEntries, eq(journalLines.journalEntryId, journalEntries.id))
      .where(
        and(
          eq(journalLines.tenantId, tenant.id),
          eq(journalEntries.currency, tenant.baseCurrency || 'SAR'),
          eq(journalEntries.status, 'posted'),
          inArray(accounts.code, [inputAccountCode, outputAccountCode]),
          gte(journalEntries.entryDate, start),
          lt(journalEntries.entryDate, end)
        )
      ),
      db.select({ id: invoices.id, subtotal: invoices.subtotal, vatCategory: invoices.vatCategory, supplyType: invoices.supplyType })
        .from(invoices).where(and(eq(invoices.tenantId, tenant.id), eq(invoices.currency, tenant.baseCurrency || 'SAR'), gte(invoices.issueDate, start), lt(invoices.issueDate, end), inArray(invoices.status, ['issued', 'overdue', 'paid']))),
      db.select({ id: expenses.id, amount: expenses.amount, vatCategory: expenses.vatCategory, supplyType: expenses.supplyType })
        .from(expenses).where(and(eq(expenses.tenantId, tenant.id), eq(expenses.currency, tenant.baseCurrency || 'SAR'), gte(expenses.expenseDate, start), lt(expenses.expenseDate, end), inArray(expenses.status, ['approved', 'reimbursed']))),
    ]);

    const standardRatePercent = Number(tenant.defaultVatRate || 0);
    if (tenant.defaultVatRate === null || tenant.defaultVatRate === undefined) throw new Error('Configure the VAT profile in Tax settings before generating a return.');

    let outputVatCents = 0;
    let inputVatCents = 0;
    const outputVatByInvoice = new Map<string, number>();
    const inputVatByExpense = new Map<string, number>();

    for (const line of vatLines) {
      const debitCents = moneyToCents(line.debit);
      const creditCents = moneyToCents(line.credit);

      if (line.accountCode === outputAccountCode) {
        outputVatCents += creditCents - debitCents;
        if (line.entityId) outputVatByInvoice.set(line.entityId, (outputVatByInvoice.get(line.entityId) || 0) + creditCents - debitCents);
      }

      if (line.accountCode === inputAccountCode) {
        inputVatCents += debitCents - creditCents;
        if (line.entityId) inputVatByExpense.set(line.entityId, (inputVatByExpense.get(line.entityId) || 0) + debitCents - creditCents);
      }
    }

    const categoryTotals = new Map<string, { taxableCents: number; vatCents: number; count: number }>();
    for (const invoice of invoiceRows) {
      const key = `${invoice.supplyType}:${invoice.vatCategory}`;
      const current = categoryTotals.get(key) || { taxableCents: 0, vatCents: 0, count: 0 };
      current.taxableCents += moneyToCents(invoice.subtotal);
      current.vatCents += outputVatByInvoice.get(invoice.id) || 0;
      current.count += 1;
      categoryTotals.set(key, current);
    }
    const outputTaxableCents = [...categoryTotals.entries()].filter(([key]) => !['exempt', 'out_of_scope', 'unclassified'].some((category) => key.endsWith(`:${category}`)))
      .reduce((sum, [, value]) => sum + value.taxableCents, 0);
    const purchaseCategoryTotals = new Map<string, { taxableCents: number; vatCents: number; count: number }>();
    for (const expense of expenseRows) {
      const key = `${expense.supplyType}:${expense.vatCategory}`;
      const current = purchaseCategoryTotals.get(key) || { taxableCents: 0, vatCents: 0, count: 0 };
      const vatCents = inputVatByExpense.get(expense.id) || 0;
      current.taxableCents += Math.max(0, moneyToCents(expense.amount) - vatCents);
      current.vatCents += vatCents;
      current.count += 1;
      purchaseCategoryTotals.set(key, current);
    }
    const inputTaxableCents = [...purchaseCategoryTotals.entries()].filter(([key]) => !['exempt', 'out_of_scope', 'unclassified'].some((category) => key.endsWith(`:${category}`)))
      .reduce((sum, [, value]) => sum + value.taxableCents, 0);
    const netVatCents = outputVatCents - inputVatCents;
    const position = netVatCents >= 0 ? 'payable' : 'recoverable';

    return {
      success: true,
      data: {
        tenant: {
          name: tenant.name,
          crn: tenant.crn,
          trn: tenant.trn || '',
          country: tenant.country || 'SA',
          baseCurrency: tenant.baseCurrency || 'SAR',
        },
        period: `${year}-${month.toString().padStart(2, '0')}`,
        periodLabel: start.toLocaleDateString('ar-SA-u-ca-gregory', { month: 'long', year: 'numeric' }),
        sales: {
          taxableAmount: centsToNumber(outputTaxableCents),
          vat: centsToNumber(outputVatCents),
          accountCode: outputAccountCode,
          standardRate: standardRatePercent,
          categories: [...categoryTotals.entries()].map(([key, value]) => ({ key,
            taxableAmount: centsToNumber(value.taxableCents), vat: centsToNumber(value.vatCents), count: value.count })),
        },
        purchases: {
          taxableAmount: centsToNumber(inputTaxableCents),
          vat: centsToNumber(inputVatCents),
          accountCode: inputAccountCode,
          categories: [...purchaseCategoryTotals.entries()].map(([key, value]) => ({ key,
            taxableAmount: centsToNumber(value.taxableCents), vat: centsToNumber(value.vatCents), count: value.count })),
        },
        netVatDue: centsToNumber(netVatCents),
        position,
        generatedAt: new Date().toISOString(),
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unable to generate VAT return.';
    console.error('VAT Return Error:', error);
    return { success: false, error: message };
  }
}
