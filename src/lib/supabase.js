import { createClient } from '@supabase/supabase-js';

// Read public Supabase project settings from Vite environment variables.
// Only the public anon/publishable key is ever used in the browser.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Flag so the UI can show a helpful message if .env is not filled in yet.
export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseAnonKey.includes('PASTE_ANON_OR_PUBLISHABLE_KEY_HERE');

// Create a single shared Supabase client instance.
// Use fallback placeholders if unconfigured so the app renders a friendly notice instead of crashing.
export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);
