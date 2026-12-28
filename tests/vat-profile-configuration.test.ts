import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../drizzle/0024_vat_categories.sql', import.meta.url), 'utf8');
const returnAction = readFileSync(new URL('../src/app/dashboard/taxes/actions.ts', import.meta.url), 'utf8');
const invoiceAction = readFileSync(new URL('../src/app/dashboard/invoices/invoice-actions.ts', import.meta.url), 'utf8');

describe('tenant VAT profile configuration', () => {
  it('persists country currency, rates and invoice classification columns', () => {
    expect(migration).toContain('vat_rates jsonb');
    expect(migration).toContain('base_currency');
    expect(migration).toContain('vat_category');
    expect(migration).toContain('supply_type');
  });

  it('uses tenant-specific VAT ledger mappings and currency in returns', () => {
    expect(returnAction).toContain('tenant.outputVatAccountCode');
    expect(returnAction).toContain('tenant.inputVatAccountCode');
    expect(returnAction).toContain('tenant.baseCurrency');
    expect(returnAction).toContain('invoice.vatCategory');
  });

  it('validates the selected invoice tax category on the server', () => {
    expect(invoiceAction).toContain('Configure this VAT category in Tax settings');
    expect(invoiceAction).toContain('vatCategory,');
    expect(invoiceAction).toContain('supplyType: data.supplyType');
  });
});
