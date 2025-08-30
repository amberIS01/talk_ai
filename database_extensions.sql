-- Database Schema Extensions for AI Agent Calling System
-- Copy this SQL to Supabase SQL Editor and run after the main schema

-- 1. Add calling fields to existing leads table
ALTER TABLE leads ADD COLUMN IF NOT EXISTS call_attempts INTEGER DEFAULT 0;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_call_at TIMESTAMP;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS call_status TEXT DEFAULT 'pending';

-- 2. Create call_logs table for detailed tracking
CREATE TABLE IF NOT EXISTS call_logs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP DEFAULT NOW(),
  
  -- Call identification
  call_id TEXT NOT NULL,
  lead_id UUID REFERENCES leads(id),
  phone_number TEXT NOT NULL,
  provider TEXT NOT NULL, -- 'zadarma', 'simulator'
  
  -- Call details  
  status TEXT DEFAULT 'initiated',
  call_duration INTEGER,
  call_disposition TEXT,
  
  -- Financial tracking (IMPORTANT for credit management!)
  estimated_cost DECIMAL(10,4),
  actual_cost DECIMAL(10,4),
  is_mock BOOLEAN DEFAULT FALSE,
  
  -- Technical data
  request_payload JSONB DEFAULT '{}'::jsonb,
  response_data JSONB DEFAULT '{}'::jsonb,
  webhook_data JSONB DEFAULT '{}'::jsonb,
  recording_url TEXT,
  
  -- Timestamps
  call_started_at TIMESTAMP,
  call_ended_at TIMESTAMP,
  webhook_received_at TIMESTAMP
);

-- 3. Create credit_usage table for financial tracking
CREATE TABLE IF NOT EXISTS credit_usage (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP DEFAULT NOW(),
  
  action_type TEXT NOT NULL, -- 'call', 'balance_check', 'webhook'
  cost DECIMAL(10,4) DEFAULT 0,
  balance_before DECIMAL(10,4),
  balance_after DECIMAL(10,4),
  call_log_id UUID REFERENCES call_logs(id),
  
  notes TEXT
);

-- 4. Create performance indexes
CREATE INDEX IF NOT EXISTS idx_call_logs_phone ON call_logs(phone_number);
CREATE INDEX IF NOT EXISTS idx_call_logs_status ON call_logs(status);
CREATE INDEX IF NOT EXISTS idx_call_logs_provider ON call_logs(provider);
CREATE INDEX IF NOT EXISTS idx_call_logs_created_at ON call_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_credit_usage_created_at ON credit_usage(created_at DESC);

-- 5. Create view for call analytics
CREATE OR REPLACE VIEW call_analytics AS
SELECT 
  DATE(created_at) as call_date,
  provider,
  status,
  COUNT(*) as call_count,
  SUM(CASE WHEN is_mock THEN 0 ELSE estimated_cost END) as total_cost,
  AVG(call_duration) as avg_duration
FROM call_logs 
GROUP BY DATE(created_at), provider, status;