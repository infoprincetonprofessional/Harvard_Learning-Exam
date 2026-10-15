import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://gpvvselitrididqmvjfi.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdwdnZzZWxpdHJpZGlkcW12amZpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE1MjU4MjQsImV4cCI6MjA5NzEwMTgyNH0.IwTZ6t4VOZtssP8eTJ5Ga7Qeys9P1WOFRTiPN6j9SgA';

const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: window.sessionStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true
  }
});

export default supabase;
