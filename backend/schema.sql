-- AI Agent System Database Schema for Grupo Sineva
-- Execute this in your Supabase SQL editor

-- Drop existing tables if they exist (for clean setup)
DROP TABLE IF EXISTS public.appointments;
DROP TABLE IF EXISTS public.conversations;
DROP TABLE IF EXISTS public.leads;

-- Create leads table (main customer data)
CREATE TABLE public.leads (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    
    -- Contact Information
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    country TEXT,
    
    -- Business Information  
    business_type TEXT,
    company_name TEXT,
    target_country TEXT DEFAULT 'usa',
    investment_capacity TEXT,
    timeline TEXT,
    
    -- System Fields
    source TEXT DEFAULT 'website',
    status TEXT DEFAULT 'new',
    qualification_score INTEGER DEFAULT 0,
    language TEXT DEFAULT 'en',
    
    -- Tracking
    utm_source TEXT,
    notes TEXT,
    last_interaction_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()),
    
    -- Constraints
    CONSTRAINT leads_status_check CHECK (status IN ('new', 'contacted', 'qualified', 'appointment_set', 'closed', 'rejected')),
    CONSTRAINT leads_target_country_check CHECK (target_country IN ('usa', 'canada', 'both')),
    CONSTRAINT leads_language_check CHECK (language IN ('en', 'es'))
);

-- Create conversations table (chat/call history)
CREATE TABLE public.conversations (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    
    -- Relationships
    lead_id UUID REFERENCES public.leads(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL,
    
    -- Conversation Details
    type TEXT NOT NULL DEFAULT 'chat',
    channel TEXT NOT NULL DEFAULT 'website',
    direction TEXT NOT NULL DEFAULT 'inbound',
    
    -- Message Storage
    messages JSONB DEFAULT '[]'::jsonb,
    
    -- Metadata
    information_collected JSONB DEFAULT '{}'::jsonb,
    next_action TEXT DEFAULT 'continue_chat',
    summary TEXT,
    
    -- Appointment booking
    appointment_booked BOOLEAN DEFAULT FALSE,
    
    -- Tracking
    last_interaction_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()),
    
    -- Constraints
    CONSTRAINT conversations_type_check CHECK (type IN ('chat', 'call', 'email', 'whatsapp', 'form_submission')),
    CONSTRAINT conversations_channel_check CHECK (channel IN ('website', 'whatsapp', 'phone', 'email', 'facebook', 'instagram')),
    CONSTRAINT conversations_direction_check CHECK (direction IN ('inbound', 'outbound'))
);

-- Create appointments table (scheduled consultations)
CREATE TABLE public.appointments (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    
    -- Relationships
    lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
    conversation_id UUID REFERENCES public.conversations(id) ON DELETE SET NULL,
    
    -- Appointment Details
    scheduled_at TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INTEGER DEFAULT 60,
    type TEXT DEFAULT 'consultation',
    status TEXT DEFAULT 'scheduled',
    
    -- Contact Info
    meeting_link TEXT,
    phone_number TEXT,
    notes TEXT,
    
    -- Constraints
    CONSTRAINT appointments_type_check CHECK (type IN ('consultation', 'follow_up', 'contract_signing')),
    CONSTRAINT appointments_status_check CHECK (status IN ('scheduled', 'confirmed', 'completed', 'cancelled', 'no_show'))
);

-- Create indexes for better performance
CREATE INDEX idx_leads_email ON public.leads(email);
CREATE INDEX idx_leads_phone ON public.leads(phone);
CREATE INDEX idx_leads_created_at ON public.leads(created_at);
CREATE INDEX idx_leads_qualification_score ON public.leads(qualification_score);

CREATE INDEX idx_conversations_lead_id ON public.conversations(lead_id);
CREATE INDEX idx_conversations_session_id ON public.conversations(session_id);
CREATE INDEX idx_conversations_created_at ON public.conversations(created_at);

CREATE INDEX idx_appointments_lead_id ON public.appointments(lead_id);
CREATE INDEX idx_appointments_scheduled_at ON public.appointments(scheduled_at);

-- Create updated_at triggers
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = TIMEZONE('utc'::text, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER leads_updated_at
    BEFORE UPDATE ON public.leads
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER conversations_updated_at
    BEFORE UPDATE ON public.conversations
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER appointments_updated_at
    BEFORE UPDATE ON public.appointments
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_updated_at();

-- Insert some sample data for testing
INSERT INTO public.leads (name, email, phone, country, business_type, target_country, qualification_score, source) VALUES
('John Smith', 'john@techcorp.com', '+1-555-123-4567', 'Mexico', 'technology', 'usa', 85, 'website'),
('Maria Garcia', 'maria@consulting.mx', '+52-555-987-6543', 'Mexico', 'consulting', 'canada', 65, 'form'),
('Ahmed Hassan', 'ahmed@manufacturing.ae', '+971-50-123-4567', 'UAE', 'manufacturing', 'usa', 90, 'whatsapp');

-- Create a sample conversation
INSERT INTO public.conversations (lead_id, session_id, type, channel, messages) 
SELECT 
    id, 
    'sample_session_123', 
    'chat', 
    'website',
    '[
        {"role": "assistant", "content": "Hello! I am Maria from Grupo Sineva. How can I help you?", "timestamp": "2025-01-30T10:00:00Z"},
        {"role": "user", "content": "I want to expand my business to USA", "timestamp": "2025-01-30T10:01:00Z"},
        {"role": "assistant", "content": "Great! What type of business do you have?", "timestamp": "2025-01-30T10:01:30Z"}
    ]'::jsonb
FROM public.leads 
WHERE email = 'john@techcorp.com' 
LIMIT 1;

-- Grant necessary permissions (adjust based on your setup)
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY; 
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- Create policies for anonymous access (for demo purposes - restrict in production)
CREATE POLICY "Enable read access for all users" ON public.leads FOR SELECT USING (true);
CREATE POLICY "Enable insert access for all users" ON public.leads FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update access for all users" ON public.leads FOR UPDATE USING (true);

CREATE POLICY "Enable read access for all users" ON public.conversations FOR SELECT USING (true);
CREATE POLICY "Enable insert access for all users" ON public.conversations FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update access for all users" ON public.conversations FOR UPDATE USING (true);

CREATE POLICY "Enable read access for all users" ON public.appointments FOR SELECT USING (true);
CREATE POLICY "Enable insert access for all users" ON public.appointments FOR INSERT WITH CHECK (true);
CREATE POLICY "Enable update access for all users" ON public.appointments FOR UPDATE USING (true);

-- Verify tables were created
SELECT 
    table_name, 
    table_schema 
FROM information_schema.tables 
WHERE table_schema = 'public' 
  AND table_name IN ('leads', 'conversations', 'appointments')
ORDER BY table_name;