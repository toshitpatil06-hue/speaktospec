-- Supabase SQL Migration Script for SPEAK-TO-SPEC

-- 1. Create the spec_plans table
CREATE TABLE IF NOT EXISTS public.spec_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    input_type TEXT NOT NULL CHECK (input_type IN ('AUDIO', 'FILE', 'TEXT')),
    raw_transcript TEXT,
    project_name TEXT,
    overview TEXT,
    tech_stack JSONB,
    flowchart_mermaid TEXT,
    agent_prompt TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc', NOW())
);

-- 2. Enable Row Level Security (RLS)
ALTER TABLE public.spec_plans ENABLE ROW LEVEL SECURITY;

-- 3. Create RLS Policies
-- Users can only see their own plans
CREATE POLICY "Users can view their own plans" 
ON public.spec_plans FOR SELECT 
USING (auth.uid() = user_id);

-- Users can only insert their own plans
CREATE POLICY "Users can insert their own plans" 
ON public.spec_plans FOR INSERT 
WITH CHECK (auth.uid() = user_id);

-- Users can only delete their own plans
CREATE POLICY "Users can delete their own plans" 
ON public.spec_plans FOR DELETE 
USING (auth.uid() = user_id);

-- Create an index on user_id for faster lookups
CREATE INDEX IF NOT EXISTS idx_spec_plans_user_id ON public.spec_plans(user_id);
