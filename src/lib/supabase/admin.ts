import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Client « service role » : CONTOURNE la RLS. À n'utiliser que dans du code serveur,
 * après avoir vérifié soi-même l'identité et les droits de l'appelant.
 * La clé SUPABASE_SERVICE_ROLE_KEY ne doit jamais atteindre le navigateur.
 */
let cached: ReturnType<typeof createClient> | null = null;

export function createAdminClient() {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase admin client is not configured (SUPABASE_SERVICE_ROLE_KEY missing)');
  cached = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return cached;
}
