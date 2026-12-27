import { createClient } from '@supabase/supabase-js';

/** A client with the secret key, which passes every access rule. Only for the scripts the owner runs. */
export function openAdmin(env = process.env) {
  const missing = ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY'].filter((name) => !env[name]);
  if (missing.length > 0) throw new Error(`${missing.join(' and ')} not set. See .env.example.`);
  return createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
}
