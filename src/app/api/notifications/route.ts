import { z } from 'zod';
import { handleApi } from '@/lib/api';
import { requireSession } from '@/lib/auth/session';

export const runtime = 'nodejs';

/** Liste des 20 dernières notifications + nombre de non lues (RLS : espaces de l'utilisateur uniquement). */
export async function GET() {
  return handleApi(async () => {
    const session = await requireSession();
    const [list, unread] = await Promise.all([
      session.supabase
        .from('notifications')
        .select('id, type, title, body, data, read_at, created_at')
        .eq('workspace_id', session.workspaceId)
        .order('created_at', { ascending: false })
        .limit(20),
      session.supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', session.workspaceId)
        .is('read_at', null),
    ]);
    return { items: list.data ?? [], unread: unread.count ?? 0 };
  });
}

const patchSchema = z.union([z.object({ all: z.literal(true) }), z.object({ id: z.string().uuid() })]);

export async function PATCH(req: Request) {
  return handleApi(async () => {
    const session = await requireSession();
    const body = patchSchema.parse(await req.json());
    let q = session.supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('workspace_id', session.workspaceId)
      .is('read_at', null);
    if ('id' in body) q = q.eq('id', body.id);
    const { error } = await q;
    if (error) throw error;
    return { ok: true };
  });
}
