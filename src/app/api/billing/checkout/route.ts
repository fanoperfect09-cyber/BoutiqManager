import { z } from 'zod';
import { handleApi, rateLimit } from '@/lib/api';
import { requireWritableSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { AppError } from '@/lib/errors';
import { PLAN_RANK, chariowPaymentUrl, type PaidPlanId } from '@/lib/plans';
import { getEntitlements } from '@/lib/entitlements';
import { logActivity } from '@/lib/log';

export const runtime = 'nodejs';

const bodySchema = z.object({ plan: z.enum(['pro', 'business']) });

/**
 * « Passer à Pro / Business » : (1) utilisateur connecté, (2) abonnement actuel vérifié,
 * (3) intention de paiement enregistrée (sert au rapprochement du Pulse), (4) renvoi du lien Chariow du plan.
 * Cette route N'ACTIVE RIEN : l'activation n'a lieu que sur Pulse signé (src/lib/billing/pulse-processor.ts).
 */
export async function POST(req: Request) {
  return handleApi(async () => {
    const session = await requireWritableSession(['owner']); // seul le propriétaire gère l'abonnement
    await rateLimit(`checkout:${session.userId}`, 10, 3600);

    const { plan } = bodySchema.parse(await req.json());
    const target = plan as PaidPlanId;
    const ent = await getEntitlements(session.workspaceId);

    if (ent.plan === target && ent.status === 'active' && !ent.cancelAtPeriodEnd) {
      throw new AppError(409, 'ALREADY_SUBSCRIBED');
    }
    if (PLAN_RANK[ent.plan] > PLAN_RANK[target] && ent.status === 'active') {
      // Changement vers un plan inférieur : pas de paiement à effectuer, la rétrogradation se fait à l'échéance.
      throw new AppError(409, 'DOWNGRADE_NOT_VIA_CHECKOUT');
    }

    const admin = createAdminClient();
    await admin.from('checkout_intents').insert({
      workspace_id: session.workspaceId,
      user_id: session.userId,
      plan: target,
      email: session.email.toLowerCase(),
    });

    // « pending » uniquement si aucun abonnement payant n'est en cours : on ne dégrade jamais un abonné actif
    if (ent.status !== 'active' && ent.status !== 'past_due' && ent.status !== 'cancelled') {
      await admin.from('subscriptions').update({ plan: target, status: 'pending' }).eq('workspace_id', session.workspaceId);
      await admin.from('subscription_events').insert({
        workspace_id: session.workspaceId,
        type: 'checkout_started',
        from_plan: ent.plan,
        to_plan: target,
        from_status: ent.status,
        to_status: 'pending',
        source: 'user',
        actor_id: session.userId,
      });
    }

    await logActivity({ workspaceId: session.workspaceId, userId: session.userId, action: 'billing.checkout_started', meta: { plan: target } });

    return { url: chariowPaymentUrl(target), plan: target, email: session.email };
  });
}
