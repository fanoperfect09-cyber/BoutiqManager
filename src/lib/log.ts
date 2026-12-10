import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';

type ActivityInput = {
  workspaceId?: string | null;
  userId?: string | null;
  action: string;
  entity?: string;
  entityId?: string;
  meta?: Record<string, unknown>;
  ip?: string | null;
};

/** Journal des opérations importantes. N'interrompt jamais le flux appelant. */
export async function logActivity(input: ActivityInput): Promise<void> {
  try {
    const admin = createAdminClient();
    await admin.from('activity_logs').insert({
      workspace_id: input.workspaceId ?? null,
      user_id: input.userId ?? null,
      action: input.action,
      entity: input.entity ?? null,
      entity_id: input.entityId ?? null,
      meta: input.meta ?? null,
      ip: input.ip ?? null,
    });
  } catch (e) {
    console.error('[logActivity] failed', e);
  }
}

/** Erreurs techniques consultables dans le centre d'administration. Ne contient jamais de secrets. */
export async function logError(scope: string, error: unknown, context?: Record<string, unknown>, workspaceId?: string | null) {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[${scope}]`, message);
  try {
    const admin = createAdminClient();
    await admin.from('error_logs').insert({
      scope,
      message: message.slice(0, 2000),
      stack: error instanceof Error ? (error.stack ?? '').slice(0, 4000) : null,
      context: context ?? null,
      workspace_id: workspaceId ?? null,
    });
  } catch {
    // journalisation best-effort
  }
}

export async function notify(input: {
  workspaceId: string;
  userId?: string | null;
  type: string;
  title: string;
  body?: string;
  data?: Record<string, unknown>;
}) {
  try {
    const admin = createAdminClient();
    await admin.from('notifications').insert({
      workspace_id: input.workspaceId,
      user_id: input.userId ?? null,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      data: input.data ?? null,
    });
  } catch (e) {
    console.error('[notify] failed', e);
  }
}
