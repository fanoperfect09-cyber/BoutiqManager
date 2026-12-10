import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import type { FxRates } from '@/lib/currency';

const TTL_MS = 24 * 60 * 60 * 1000; // la source ne met à jour qu'une fois par jour
const FETCH_TIMEOUT_MS = 5000;

/**
 * Chaîne de repli :
 *  1. cache en base < 24 h            -> utilisé tel quel
 *  2. appel à la source (open.er-api.com, attribution requise) -> mis en cache
 *  3. échec : dernier cache même périmé -> renvoyé avec stale = true
 *  4. aucun cache                      -> null : l'UI affiche l'euro seul (aucun taux inventé)
 */
export async function getFxRates(): Promise<FxRates | null> {
  const admin = createAdminClient();
  const { data: cached } = await admin.from('fx_rates').select('rates, fetched_at').eq('base', 'EUR').maybeSingle();

  const fresh = cached && Date.now() - new Date(cached.fetched_at).getTime() < TTL_MS;
  if (cached && fresh) {
    return { base: 'EUR', rates: cached.rates as Record<string, number>, fetchedAt: cached.fetched_at, stale: false };
  }

  try {
    const url = process.env.FX_API_URL || 'https://open.er-api.com/v6/latest/EUR';
    const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), cache: 'no-store' });
    if (!res.ok) throw new Error(`FX HTTP ${res.status}`);
    const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (json.result !== 'success' || !json.rates || typeof json.rates.USD !== 'number') {
      throw new Error('FX payload invalid');
    }
    const fetchedAt = new Date().toISOString();
    await admin.from('fx_rates').upsert({ base: 'EUR', rates: json.rates, fetched_at: fetchedAt });
    return { base: 'EUR', rates: json.rates, fetchedAt, stale: false };
  } catch (e) {
    console.error('[fx] refresh failed', e instanceof Error ? e.message : e);
    if (cached) {
      return { base: 'EUR', rates: cached.rates as Record<string, number>, fetchedAt: cached.fetched_at, stale: true };
    }
    return null;
  }
}
