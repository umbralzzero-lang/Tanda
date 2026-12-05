import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://knspcrqlszonvdztwkxz.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtuc3BjcnFsc3pvbnZkenR3a3h6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0ODYwNDgsImV4cCI6MjExMjA2MjA0OH0.UusanvUeajS86sIHZMH394zMqAfdc1Kh2AvNbAeholM';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
