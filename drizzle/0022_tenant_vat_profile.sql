ALTER TABLE tenants ADD COLUMN IF NOT EXISTS default_vat_rate numeric(5,2);
--> statement-breakpoint
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS output_vat_account_code varchar(32) DEFAULT '2100';
--> statement-breakpoint
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS input_vat_account_code varchar(32) DEFAULT '1300';
--> statement-breakpoint
ALTER TABLE tenants ADD CONSTRAINT tenants_vat_rate_check CHECK (default_vat_rate IS NULL OR default_vat_rate BETWEEN 0 AND 100) NOT VALID;
