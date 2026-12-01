import { pgTable, uuid, varchar, timestamp, numeric, jsonb } from 'drizzle-orm/pg-core';

export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 255 }).notNull(),
  crn: varchar('crn', { length: 50 }).notNull(), // Company Registration Number
  trn: varchar('trn', { length: 50 }), // Tax Registration Number (VAT)
  country: varchar('country', { length: 2 }).default('SA'), // SA, AE, QA, etc.
  baseCurrency: varchar('base_currency', { length: 3 }).notNull().default('SAR'),
  defaultVatRate: numeric('default_vat_rate', { precision: 5, scale: 2 }),
  vatRates: jsonb('vat_rates').$type<Array<{ code: string; supplyType: string; labelAr: string; labelEn: string; rate: number }>>(),
  outputVatAccountCode: varchar('output_vat_account_code', { length: 32 }).default('2100'),
  inputVatAccountCode: varchar('input_vat_account_code', { length: 32 }).default('1300'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});
