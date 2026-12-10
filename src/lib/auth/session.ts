import 'server-only';
import { cookies } from 'next/headers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { AppError, forbidden, unauthorized } from '@/lib/errors';

export type MemberRole = 'owner' | 'admin' | 'editor' | 'collaborator';

export const ACTIVE_WORKSPACE_COOKIE = 'bm_ws';

export type Session = {
  userId: string;
  email: string;
  locale: 'fr' | 'en';
  suspended: boolean;
  workspaceId: string;
  role: MemberRole;
  /** Client lié à l'utilisateur : la RLS s'applique */
  supabase: SupabaseClient;
};

/**
 * Résout l'utilisateur, son espace actif et son rôle. Le cookie d'espace actif n'est qu'une préférence :
 * l'appartenance est TOUJOURS revérifiée en base, donc modifier le cookie ne donne aucun accès.
 */
export async function getSession(): Promise<Session | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('locale, suspended_at')
    .eq('id', user.id)
    .single();

  const { data: memberships } = await supabase
    .from('workspace_members')
    .select('workspace_id, role, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true });

  if (!memberships?.length) return null;

  const cookieStore = await cookies();
  const preferred = cookieStore.get(ACTIVE_WORKSPACE_COOKIE)?.value;
  const active = memberships.find((m) => m.workspace_id === preferred) ?? memberships[0];

  return {
    userId: user.id,
    email: user.email ?? '',
    locale: profile?.locale === 'en' ? 'en' : 'fr',
    suspended: !!profile?.suspended_at,
    workspaceId: active.workspace_id,
    role: active.role as MemberRole,
    supabase,
  };
}

export async function requireSession(allowedRoles?: MemberRole[]): Promise<Session> {
  const session = await getSession();
  if (!session) throw unauthorized();
  if (allowedRoles && !allowedRoles.includes(session.role)) throw forbidden();
  return session;
}

/** Variante pour les écritures : un compte suspendu garde la lecture/export mais ne peut plus créer ni modifier. */
export async function requireWritableSession(allowedRoles?: MemberRole[]): Promise<Session> {
  const session = await requireSession(allowedRoles);
  if (session.suspended) throw new AppError(403, 'ACCOUNT_SUSPENDED');
  return session;
}

/**
 * Administrateur de la plateforme : vérifié en base (table platform_admins, inaccessible au client),
 * jamais à partir d'une valeur modifiable côté navigateur.
 */
export async function requirePlatformAdmin(): Promise<{ userId: string; email: string }> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw unauthorized();
  const admin = createAdminClient();
  const { data } = await admin.from('platform_admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!data) throw forbidden();
  return { userId: user.id, email: user.email ?? '' };
}

export async function isPlatformAdmin(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data } = await admin.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle();
  return !!data;
}
