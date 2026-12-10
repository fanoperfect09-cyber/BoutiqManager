import { handleApi, rateLimit } from '@/lib/api';
import { requireSession } from '@/lib/auth/session';

export const runtime = 'nodejs';

/** Échappe les jokers LIKE (% _ \) : la saisie de l'utilisateur est toujours traitée comme du texte. */
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Recherche globale. Utilise le client de l'utilisateur : la RLS limite les résultats à ses espaces de travail.
 * Requêtes séparées avec .ilike() (jamais de chaîne de filtre .or() construite à partir de la saisie).
 */
export async function GET(req: Request) {
  return handleApi(async () => {
    const session = await requireSession();
    await rateLimit(`search:${session.userId}`, 60, 60);

    const q = (new URL(req.url).searchParams.get('q') ?? '').trim().slice(0, 80);
    if (q.length < 2) return { products: [], orders: [], customers: [], files: [], stores: [] };
    const pattern = `%${escapeLike(q)}%`;
    const ws = session.workspaceId;
    const db = session.supabase;

    const [products, orders, customersByName, customersByEmail, files, stores] = await Promise.all([
      db.from('products').select('id, name, status').eq('workspace_id', ws).ilike('name', pattern).limit(5),
      db.from('orders').select('id, number, external_id, amount, currency').eq('workspace_id', ws).ilike('number', pattern).limit(5),
      db.from('customers').select('id, name, email').eq('workspace_id', ws).ilike('name', pattern).limit(5),
      db.from('customers').select('id, name, email').eq('workspace_id', ws).ilike('email', pattern).limit(5),
      db.from('files').select('id, name, mime_type').eq('workspace_id', ws).ilike('name', pattern).limit(5),
      db.from('stores').select('id, name, platform').eq('workspace_id', ws).ilike('name', pattern).limit(5),
    ]);

    const seen = new Set<string>();
    const customers = [...(customersByName.data ?? []), ...(customersByEmail.data ?? [])].filter((c) => !seen.has(c.id) && seen.add(c.id)).slice(0, 5);

    return {
      products: products.data ?? [],
      orders: orders.data ?? [],
      customers,
      files: files.data ?? [],
      stores: stores.data ?? [],
    };
  });
}
