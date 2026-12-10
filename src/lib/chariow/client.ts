import 'server-only';

/**
 * Client de l'API publique Chariow (https://api.chariow.com/v1), limité aux endpoints DOCUMENTÉS
 * sur https://chariow.dev : GET /store, /products, /sales, /sales/{id}, /customers, /discounts.
 *
 * Authentification : en-tête « Authorization: Bearer sk_... » (scopes par clé : store.read, products.read,
 * sales.read, customers.read ou customers.pii.read, ...). Limite : 100 requêtes/minute/clé.
 * Pagination : curseur (`pagination.next_cursor`, `pagination.has_more_pages`), per_page 1..100.
 *
 * NON pris en charge, car absent de la documentation consultée : création / modification de produits,
 * récupération d'avis individuels, création de réductions. Ces fonctions sont exposées comme « non disponibles »
 * dans l'interface (voir CHARIOW_CAPABILITIES) plutôt que simulées.
 */

export const CHARIOW_API_BASE = 'https://api.chariow.com/v1';

export const CHARIOW_CAPABILITIES = {
  readProducts: true,
  readSales: true,
  readCustomers: true,
  readDiscounts: true,
  publishProducts: false, // aucun endpoint d'écriture documenté
  readReviews: false, // seul l'agrégat `rating` est exposé sur les produits/ventes
  writeDiscounts: false,
} as const;

export type ChariowErrorKind = 'AUTH_INVALID' | 'SCOPE_MISSING' | 'RATE_LIMITED' | 'NETWORK' | 'HTTP';

export class ChariowApiError extends Error {
  constructor(public kind: ChariowErrorKind, public status: number, message: string, public missingScopes?: string[]) {
    super(message);
  }
}

type Page<T> = { data: T[]; pagination?: { next_cursor?: string | null; has_more_pages?: boolean; per_page?: number } };

export class ChariowClient {
  constructor(private apiKey: string, private fetchImpl: typeof fetch = fetch) {}

  private async request<T>(path: string, params: Record<string, string | number | undefined> = {}, attempt = 0): Promise<T> {
    const url = new URL(CHARIOW_API_BASE + path);
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));

    let res: Response;
    try {
      res = await this.fetchImpl(url, {
        headers: { Authorization: `Bearer ${this.apiKey}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
        cache: 'no-store',
      });
    } catch (e) {
      throw new ChariowApiError('NETWORK', 0, e instanceof Error ? e.message : 'network error');
    }

    if (res.status === 401) throw new ChariowApiError('AUTH_INVALID', 401, 'Invalid or missing Chariow API key');
    if (res.status === 403) {
      const body = (await res.json().catch(() => ({}))) as { errors?: { scopes?: string[] } };
      throw new ChariowApiError('SCOPE_MISSING', 403, 'Chariow API key is missing a scope', body.errors?.scopes);
    }
    if (res.status === 429) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
        return this.request<T>(path, params, attempt + 1);
      }
      throw new ChariowApiError('RATE_LIMITED', 429, 'Chariow rate limit reached (100 requests/minute/key)');
    }
    if (!res.ok) throw new ChariowApiError('HTTP', res.status, `Chariow HTTP ${res.status}`);
    return (await res.json()) as T;
  }

  /** Vérifie la clé en lisant la boutique (scope store.read). */
  getStore() {
    return this.request<{ data?: Record<string, unknown> } & Record<string, unknown>>('/store');
  }

  getSale(id: string) {
    return this.request<{ data: Record<string, any> }>(`/sales/${encodeURIComponent(id)}`);
  }

  /** Parcourt toutes les pages (curseur), dans la limite de `maxPages` pour borner le temps d'exécution. */
  async list<T = Record<string, any>>(
    path: '/products' | '/sales' | '/customers' | '/discounts',
    params: Record<string, string | number | undefined> = {},
    maxPages = 20,
  ): Promise<{ items: T[]; complete: boolean }> {
    const items: T[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < maxPages; page++) {
      const res = await this.request<Page<T>>(path, { per_page: 100, ...params, cursor });
      items.push(...(res.data ?? []));
      const next = res.pagination?.next_cursor;
      if (!res.pagination?.has_more_pages || !next) return { items, complete: true };
      cursor = next;
    }
    return { items, complete: false };
  }
}
