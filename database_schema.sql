-- Supabase Database Schema for AI Agent System
-- Copy and paste this entire file into your Supabase SQL Editor

-- 1. Leads table - Store all lead information
CREATE TABLE leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  
  -- Contact Information
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT NOT NULL,
  country TEXT,
  language TEXT DEFAULT 'es',
  
  -- Business Information  
  business_type TEXT,
  business_name TEXT,
  current_revenue TEXT,
  employees_count INTEGER,
  industry TEXT,
  
  -- Immigration Details
  target_country TEXT,
  visa_type_interest TEXT,
  investment_capacity TEXT,
  timeline TEXT,
  family_size INTEGER,
  
  -- Lead Status
  source TEXT NOT NULL,
  status TEXT DEFAULT 'new',
  qualification_score INTEGER DEFAULT 0,
  
  -- Agent Interaction
  last_interaction_at TIMESTAMP,
  next_follow_up_at TIMESTAMP,
  assigned_agent TEXT,
  notes TEXT
);

-- 2. Conversations table - Store all chat interactions
CREATE TABLE conversations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID REFERENCES leads(id),
  created_at TIMESTAMP DEFAULT NOW(),
  
  type TEXT NOT NULL,
  channel TEXT,
  direction TEXT,
  
  -- Conversation Data
  messages JSONB DEFAULT '[]'::jsonb,
  duration_seconds INTEGER,
  summary TEXT,
  sentiment TEXT,
  
  -- Results
  appointment_booked BOOLEAN DEFAULT FALSE,
  information_collected JSONB DEFAULT '{}'::jsonb,
  next_action TEXT,
  agent_notes TEXT,
  
  -- Technical
  session_id TEXT,
  user_agent TEXT,
  ip_address INET
);

-- 3. Appointments table - Store scheduled consultations  
CREATE TABLE appointments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID REFERENCES leads(id),
  conversation_id UUID REFERENCES conversations(id),
  created_at TIMESTAMP DEFAULT NOW(),
  
  scheduled_at TIMESTAMP NOT NULL,
  duration_minutes INTEGER DEFAULT 60,
  type TEXT DEFAULT 'consultation',
  status TEXT DEFAULT 'scheduled',
  
  meeting_platform TEXT,
  meeting_link TEXT,
  phone_number TEXT,
  
  agenda TEXT,
  documents_required TEXT[],
  consultant_assigned TEXT,
  
  completed_at TIMESTAMP,
  outcome TEXT,
  next_steps TEXT
);

-- Create indexes for better performance
CREATE INDEX idx_leads_status ON leads(status);
CREATE INDEX idx_leads_created_at ON leads(created_at);
CREATE INDEX idx_conversations_session_id ON conversations(session_id);
CREATE INDEX idx_conversations_lead_id ON conversations(lead_id);
CREATE INDEX idx_appointments_lead_id ON appointments(lead_id);

-- Optional: Enable Row Level Security (uncomment if needed)
-- ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;