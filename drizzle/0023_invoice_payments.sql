CREATE TABLE IF NOT EXISTS invoice_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES tenants(id),
  invoice_id uuid NOT NULL REFERENCES invoices(id),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency varchar(3) NOT NULL,
  paid_at timestamp NOT NULL DEFAULT now(),
  method varchar(30) NOT NULL DEFAULT 'bank_transfer',
  reference varchar(255),
  notes text,
  idempotency_key varchar(64) NOT NULL,
  recorded_by_user_id uuid NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS invoice_payments_tenant_idempotency_unique ON invoice_payments (tenant_id, idempotency_key);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS invoice_payments_tenant_invoice_paid_idx ON invoice_payments (tenant_id, invoice_id, paid_at);
--> statement-breakpoint
ALTER TABLE invoice_payments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE invoice_payments FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY tenant_isolation_v2 ON invoice_payments USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid) WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
