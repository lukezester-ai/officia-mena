-- Create ai_inbox_items table for AI Maestro inbox functionality
-- This table stores AI-detected anomalies, fraud alerts, VAT warnings, and missing data issues

CREATE TABLE IF NOT EXISTS ai_inbox_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL, -- anomaly, fraud_alert, vat_warning, missing_data
  source_type VARCHAR(50), -- invoice, expense, bank_transaction
  source_id VARCHAR(255), -- external reference ID
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  confidence NUMERIC(3, 2), -- 0.00 to 1.00
  priority VARCHAR(20) DEFAULT 'medium', -- low, medium, high, critical
  meta_json JSONB, -- additional structured data
  status VARCHAR(20) DEFAULT 'open', -- open, resolved, snoozed
  fingerprint VARCHAR(255),
  detected_at TIMESTAMP DEFAULT NOW(),
  snoozed_until TIMESTAMP,
  email_notified_at TIMESTAMP,
  resolved_at TIMESTAMP,
  resolved_by_user_id UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create unique index on tenant_id and fingerprint to prevent duplicate alerts
CREATE UNIQUE INDEX IF NOT EXISTS ai_inbox_tenant_fingerprint_unique ON ai_inbox_items(tenant_id, fingerprint);

-- Create index for efficient querying by tenant, status, and priority
CREATE INDEX IF NOT EXISTS ai_inbox_tenant_status_priority_idx ON ai_inbox_items(tenant_id, status, priority);

-- Create index for efficient querying by tenant and detected_at
CREATE INDEX IF NOT EXISTS ai_inbox_tenant_detected_at_idx ON ai_inbox_items(tenant_id, detected_at DESC);

-- Add comment to table
COMMENT ON TABLE ai_inbox_items IS 'AI-detected anomalies, fraud alerts, VAT warnings, and missing data issues for human review';
