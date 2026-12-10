import { handleApi } from '@/lib/api';
import { requireWritableSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { AppError } from '@/lib/errors';
import { getEntitlements } from '@/lib/entitlements';
import { logActivity } from '@/lib/log';

export const runtime = 'nodejs';

/**
 * Annulation : les avantages sont CONSERVÉS jusqu'à la fin de la période déjà payée
 * (status = cancelled + current_period_end, voir effective_plan en SQL). Aucune donnée n'est supprimée.
 *
 * Limite à connaître : l'API Chariow documentée ne permet pas d'arrêter le prélèvement récurrent à notre place.
 * L'interface le dit clairement à l'utilisateur ; sans nouveau paiement reçu, l'abonnement expire naturellement.
 */
export async function POST() {
  return handleApi(async () => {
    const session = await requireWritableSession(['owner']);
    const ent = await getEntitlements(session.workspaceId);
    if (ent.plan === 'starter' || !['active', 'past_due'].includes(ent.status)) {
      throw new AppError(409, 'NO_ACTIVE_SUBSCRIPTION');
    }

    const admin = createAdminClient();
    const { data: current } = await admin.from('subscriptions').select('plan, status').eq('workspace_id', session.workspaceId).single();

    await admin
      .from('subscriptions')
      .update({ status: 'cancelled', cancel_at_period_end: true, cancelled_at: new Date().toISOString() })
      .eq('workspace_id', session.workspaceId);

    await admin.from('subscription_events').insert({
      workspace_id: session.workspaceId,
      type: 'cancelled',
      from_plan: current?.plan,
      to_plan: current?.plan,
      from_status: current?.status,
      to_status: 'cancelled',
      source: 'user',
      actor_id: session.userId,
    });
    await logActivity({ workspaceId: session.workspaceId, userId: session.userId, action: 'billing.cancelled' });

    return { ok: true, accessUntil: ent.currentPeriodEnd };
  });
}
