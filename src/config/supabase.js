import { createClient } from '@supabase/supabase-js';
import { createAuth, takeRedirectError } from '../api/auth';

/**
 * Both values are public: they are in every page the browser gets, and the policies in supabase/migrations decide what
 * they give access to. The secret key must never be here. It belongs to the delete-account function.
 */
export const supabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL,
  key: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
};

if (!supabaseConfig.url || !supabaseConfig.key) {
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are not set. See .env.example.');
}

// Before the client, which also reads the address
const redirectError = takeRedirectError();

export const db = createClient(supabaseConfig.url, supabaseConfig.key);
export const auth = createAuth(db, { redirectError });
