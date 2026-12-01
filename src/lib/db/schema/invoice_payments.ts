import { index, numeric, pgTable, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { tenants } from './tenants';
import { invoices } from './invoices';

export const invoicePayments = pgTable('invoice_payments', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull().references(() => tenants.id),
  invoiceId: uuid('invoice_id').notNull().references(() => invoices.id),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).notNull(),
  paidAt: timestamp('paid_at').notNull().defaultNow(),
  method: varchar('method', { length: 30 }).notNull().default('bank_transfer'),
  reference: varchar('reference', { length: 255 }),
  notes: text('notes'),
  idempotencyKey: varchar('idempotency_key', { length: 64 }).notNull(),
  recordedByUserId: uuid('recorded_by_user_id').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
}, (table) => [
  uniqueIndex('invoice_payments_tenant_idempotency_unique').on(table.tenantId, table.idempotencyKey),
  index('invoice_payments_tenant_invoice_paid_idx').on(table.tenantId, table.invoiceId, table.paidAt),
]);
