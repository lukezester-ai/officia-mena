ALTER TABLE expenses ADD COLUMN IF NOT EXISTS vat_rate numeric(5,2) NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS vat_category varchar(32) NOT NULL DEFAULT 'unclassified';
--> statement-breakpoint
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS supply_type varchar(32) NOT NULL DEFAULT 'domestic';
