import { pgTable, uuid, varchar, text, timestamp, numeric, boolean, uniqueIndex } from 'drizzle-orm/pg-core';
import { vector } from 'drizzle-orm/pg-core';
import { tenants } from './tenants';

export const invoices = pgTable('invoices', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
  invoiceNumber: varchar('invoice_number', { length: 50 }).notNull(),
  issueDate: timestamp('issue_date').notNull(),
  dueDate: timestamp('due_date'),
  
  // Client Info
  clientName: varchar('client_name', { length: 255 }).notNull(),
  clientCrn: varchar('client_crn', { length: 50 }),
  clientTrn: varchar('client_trn', { length: 50 }), // Tax Registration Number (MENA)
  clientAddress: text('client_address'),
  
  // Amounts
  subtotal: numeric('subtotal', { precision: 12, scale: 2 }).notNull(),
  vatRate: numeric('vat_rate', { precision: 5, scale: 2 }),
  vatCategory: varchar('vat_category', { length: 32 }).notNull().default('unclassified'),
  supplyType: varchar('supply_type', { length: 32 }).notNull().default('domestic'),
  documentLanguage: varchar('document_language', { length: 2 }).notNull().default('ar'),
  vatAmount: numeric('vat_amount', { precision: 12, scale: 2 }).notNull(),
  totalAmount: numeric('total_amount', { precision: 12, scale: 2 }).notNull(),
  currency: varchar('currency', { length: 3 }).default('SAR'), // SAR, AED, BHD etc.
  
  // ZATCA specific fields (e-invoicing Phase 2)
  zatcaHash: text('zatca_hash'), // Cryptographic hash of the invoice (SHA-256)
  zatcaPreviousHash: varchar('zatca_previous_hash', { length: 64 }), // PIH - Previous Invoice Hash
  zatcaCryptographicStamp: text('zatca_cryptographic_stamp'), // ECDSA digital signature
  zatcaXml: text('zatca_xml'), // UBL 2.1 XML payload
  zatcaQrCode: text('zatca_qr_code'), // Base64 encoded TLV QR code for ZATCA
  zatcaStatus: varchar('zatca_status', { length: 20 }).default('pending'), // pending, cleared, reported, rejected
  isZatcaReported: boolean('is_zatca_reported').default(false),
  
  // Islamic Finance (Penalty -> Charity)
  lateFeeAmount: numeric('late_fee_amount', { precision: 12, scale: 2 }).default('0'),
  lateFeeIsCharity: boolean('late_fee_is_charity').default(true),
  
  status: varchar('status', { length: 20 }).default('draft'), // draft, issued, paid, overdue, cancelled
  notes: text('notes'),
  
  // Semantic Search Embedding
  embedding: vector('embedding', { dimensions: 768 }),
  
  // Line items (JSON)
  items: text('items'), // We'll store stringified JSON array of items for Phase 1 simplicity
  
  idempotencyKey: varchar('idempotency_key', { length: 255 }),
  
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
// eslint-disable-next-line @typescript-eslint/no-explicit-any
}, (table: any) => [
  uniqueIndex('invoices_tenant_idemp_idx').on(table.tenantId, table.idempotencyKey),
  uniqueIndex('invoices_tenant_number_unique').on(table.tenantId, table.invoiceNumber),
]);
