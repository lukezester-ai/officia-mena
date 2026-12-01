ALTER TABLE tenants ADD COLUMN IF NOT EXISTS vat_rates jsonb;
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS vat_category varchar(32) NOT NULL DEFAULT 'unclassified';
--> statement-breakpoint
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supply_type varchar(32) NOT NULL DEFAULT 'domestic';
--> statement-breakpoint
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS base_currency varchar(3) NOT NULL DEFAULT 'SAR';
--> statement-breakpoint
ALTER TABLE invoices ALTER COLUMN vat_rate DROP DEFAULT;
