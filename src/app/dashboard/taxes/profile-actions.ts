'use server';

import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { requireTenant } from '@/lib/auth/get-tenant';
import { requireRole } from '@/lib/auth/rbac';
import { db } from '@/lib/db/db';
import { accounts } from '@/lib/db/schema/accounting';
import { tenants } from '@/lib/db/schema/tenants';
import { getErrorMessage } from '@/lib/errors';

const profileSchema = z.object({
  defaultVatRate: z.number().finite().min(0).max(100),
  country: z.string().regex(/^[A-Z]{2}$/),
  baseCurrency: z.enum(['SAR', 'AED', 'BHD', 'KWD', 'OMR', 'QAR', 'USD', 'EUR']),
  outputVatAccountCode: z.string().trim().min(1).max(32),
  inputVatAccountCode: z.string().trim().min(1).max(32),
  vatRates: z.array(z.object({ code: z.enum(['standard', 'reduced', 'zero_rated', 'exempt', 'out_of_scope']),
    supplyType: z.enum(['domestic', 'export', 'reverse_charge', 'intra_gcc']),
    labelAr: z.string().trim().min(1).max(80), labelEn: z.string().trim().min(1).max(80), rate: z.number().finite().min(0).max(100) }))
    .length(20).refine((rates) => new Set(rates.map((item) => `${item.code}:${item.supplyType}`)).size === 20, 'Each category and supply type must appear once.'),
});

export async function getVatProfile() {
  try {
    const tenant = await requireTenant();
    const [output, input] = await Promise.all([
      db.select({ id: accounts.id, code: accounts.code, name: accounts.name }).from(accounts)
        .where(and(eq(accounts.tenantId, tenant.id), eq(accounts.type, 'liability'))),
      db.select({ id: accounts.id, code: accounts.code, name: accounts.name }).from(accounts)
        .where(and(eq(accounts.tenantId, tenant.id), eq(accounts.type, 'asset'))),
    ]);
    const defaultRate = Number(tenant.defaultVatRate || 0);
    const categories = [
      { code: 'standard', labelAr: 'النسبة الأساسية', labelEn: 'Standard rated', rate: defaultRate },
      { code: 'reduced', labelAr: 'نسبة مخفضة', labelEn: 'Reduced rated', rate: 0 },
      { code: 'zero_rated', labelAr: 'نسبة صفرية', labelEn: 'Zero rated', rate: 0 },
      { code: 'exempt', labelAr: 'معفى', labelEn: 'Exempt', rate: 0 },
      { code: 'out_of_scope', labelAr: 'خارج النطاق', labelEn: 'Out of scope', rate: 0 },
    ];
    const supplyTypes = ['domestic', 'export', 'reverse_charge', 'intra_gcc'];
    const configured = new Map((tenant.vatRates || []).map((item) => [`${item.code}:${item.supplyType}`, item]));
    const vatRates = categories.flatMap((category) => supplyTypes.map((supplyType) => {
      const rule = configured.get(`${category.code}:${supplyType}`);
      return { ...category, supplyType, ...rule, rate: category.code === 'standard' && supplyType === 'domestic'
        ? defaultRate : (rule?.rate ?? category.rate) };
    }));
    return { success: true, data: { country: tenant.country || 'SA', baseCurrency: tenant.baseCurrency || 'SAR', defaultVatRate: tenant.defaultVatRate, vatRates,
      outputVatAccountCode: tenant.outputVatAccountCode || '2100', inputVatAccountCode: tenant.inputVatAccountCode || '1300',
      outputAccounts: output, inputAccounts: input } };
  } catch (error) { return { success: false, error: getErrorMessage(error) }; }
}

export async function saveVatProfile(input: unknown) {
  try {
    const actor = await requireRole('admin');
    const tenant = await requireTenant();
    if (actor.tenantId !== tenant.id) throw new Error('Forbidden');
    const parsed = profileSchema.parse(input);
    const [outputAccount] = await db.select({ id: accounts.id }).from(accounts).where(and(
      eq(accounts.tenantId, tenant.id), eq(accounts.code, parsed.outputVatAccountCode), eq(accounts.type, 'liability'),
    )).limit(1);
    const [inputAccount] = await db.select({ id: accounts.id }).from(accounts).where(and(
      eq(accounts.tenantId, tenant.id), eq(accounts.code, parsed.inputVatAccountCode), eq(accounts.type, 'asset'),
    )).limit(1);
    if (!outputAccount || !inputAccount) throw new Error('Choose tenant-owned liability and asset accounts for VAT.');
    if (parsed.vatRates.find((item) => item.code === 'standard' && item.supplyType === 'domestic')?.rate !== parsed.defaultVatRate) {
      throw new Error('The domestic standard rate must match the default company VAT rate.');
    }
    if (parsed.vatRates.some((item) => ['zero_rated', 'exempt', 'out_of_scope'].includes(item.code) && item.rate !== 0)) {
      throw new Error('Zero-rated, exempt and out-of-scope categories must have a 0% rate.');
    }
    await db.update(tenants).set({ country: parsed.country, baseCurrency: parsed.baseCurrency, defaultVatRate: parsed.defaultVatRate.toFixed(2), vatRates: parsed.vatRates,
      outputVatAccountCode: parsed.outputVatAccountCode, inputVatAccountCode: parsed.inputVatAccountCode, updatedAt: new Date() })
      .where(eq(tenants.id, tenant.id));
    return { success: true };
  } catch (error) { return { success: false, error: getErrorMessage(error) }; }
}
