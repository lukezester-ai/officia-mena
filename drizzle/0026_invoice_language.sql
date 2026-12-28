ALTER TABLE invoices ADD COLUMN IF NOT EXISTS document_language varchar(2) NOT NULL DEFAULT 'ar';
