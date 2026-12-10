import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { ChariowApiError, ChariowClient } from '@/lib/chariow/client';
import { isPaidSaleStatus, parseSalePulse, type PulseSale } from '@/lib/chariow/pulse';
import { BILLING_PERIOD_DAYS, GRACE_PERIOD_DAYS, planFromChariowProductId, type PaidPlanId } from '@/lib/plans';
import { computeNextPeriod, graceEnd } from '@/lib/billing/period';
import { logActivity, logError, notify } from '@/lib/log';

type Admin = ReturnType<typeof createAdminClient>;

export type PulseOutcome =
  | { status: 'processed'; detail: string }
  | { status: 'ignored'; detail: string }
  | { status: 'retry'; detail: string }; // erreur transitoire : répondre 5xx pour que Chariow relance

/**
 * Rapproche un paiement d'un espace de travail. Chariow ne nous renvoie pas d'identifiant BOUTIQMANAGER :
 * on s'appuie sur (1) l'intention de paiement enregistrée au clic « Passer à Pro », même email + même plan,
 * puis (2) à défaut, le compte dont l'email correspond. Sinon le paiement reste « unmatched » pour traitement
 * manuel dans le centre d'administration : on n'active JAMAIS au hasard.
 */
async function resolveWorkspace(admin: Admin, plan: PaidPlanId, email: string | null) {
  if (!email) return null;

  const { data: intent } = await admin
    .from('checkout_intents')
    .select('id, workspace_id')
    .ilike('email', email)
    .eq('plan', plan)
    .is('matched_payment_id', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (intent) return { workspaceId: intent.workspace_id as string, intentId: intent.id as string };

  const { data: profile } = await admin.from('profiles').select('id').ilike('email', email).maybeSingle();
  if (profile) {
    const { data: ws } = await admin
      .from('workspaces')
      .select('id')
      .eq('owner_id', profile.id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (ws) return { workspaceId: ws.id as string, intentId: null };
  }
  return null;
}

/** Revérifie la vente auprès de Chariow si une clé API propriétaire est configurée (défense en profondeur). */
async function crossCheckSale(sale: PulseSale): Promise<'ok' | 'skipped' | { mismatch: string }> {
  const key = process.env.CHARIOW_OWNER_API_KEY;
  if (!key || !sale.saleId) return 'skipped';
  const res = await new ChariowClient(key).getSale(sale.saleId); // peut lever ChariowApiError (traité par l'appelant)
  const remote = res.data ?? {};
  if (!isPaidSaleStatus(String(remote.status ?? ''))) return { mismatch: `remote status=${remote.status}` };
  const remoteProduct = remote.product?.id ? String(remote.product.id) : null;
  if (remoteProduct && sale.productId && remoteProduct !== sale.productId) return { mismatch: 'product mismatch' };
  return 'ok';
}

export async function processChariowPulse(event: string, payload: unknown): Promise<PulseOutcome> {
  const admin = createAdminClient();

  if (event !== 'successful.sale' && event !== 'failed.sale') {
    return { status: 'ignored', detail: `event ${event} not handled for subscriptions` };
  }

  const sale = parseSalePulse(payload);
  const plan = planFromChariowProductId(sale.productId);
  if (!plan) return { status: 'ignored', detail: `product ${sale.productId ?? 'unknown'} is not a BOUTIQMANAGER plan` };
  if (!sale.saleId) return { status: 'ignored', detail: 'sale id missing' };

  if (event === 'successful.sale') {
    if (!isPaidSaleStatus(sale.status)) {
      return { status: 'ignored', detail: `sale status "${sale.status}" is not a confirmed payment` };
    }
    try {
      const check = await crossCheckSale(sale);
      if (typeof check === 'object') return { status: 'ignored', detail: `cross-check failed: ${check.mismatch}` };
    } catch (e) {
      if (e instanceof ChariowApiError && (e.kind === 'NETWORK' || e.kind === 'RATE_LIMITED' || e.status >= 500)) {
        return { status: 'retry', detail: 'cross-check temporarily unavailable' };
      }
      // clé propriétaire invalide / scope manquant : on journalise mais on ne bloque pas un paiement signé valide
      await logError('billing.cross-check', e, { saleId: sale.saleId });
    }
  }

  const match = await resolveWorkspace(admin, plan, sale.buyerEmail);

  // 1) Enregistrer le paiement d'abord : la contrainte unique (fournisseur, vente, statut) empêche toute double activation.
  const paymentStatus = event === 'successful.sale' ? 'completed' : 'failed';
  const { data: payment, error: payErr } = await admin
    .from('payments')
    .insert({
      workspace_id: match?.workspaceId ?? null,
      provider: 'chariow',
      provider_sale_id: sale.saleId,
      provider_product_id: sale.productId,
      plan,
      buyer_email: sale.buyerEmail,
      amount: sale.amount,
      currency: sale.currency,
      status: paymentStatus,
      reconciliation: match ? 'matched' : 'unmatched',
      raw: payload as object,
    })
    .select('id')
    .single();

  if (payErr) {
    if (payErr.code === '23505') return { status: 'ignored', detail: 'duplicate sale already processed' };
    throw payErr;
  }

  if (!match) {
    await logError('billing.unmatched', new Error('Payment received but no workspace matched'), {
      saleId: sale.saleId,
      plan,
      email: sale.buyerEmail,
    });
    return { status: 'processed', detail: 'payment recorded as unmatched: needs manual reconciliation in admin' };
  }

  if (match.intentId) {
    await admin.from('checkout_intents').update({ matched_payment_id: payment.id }).eq('id', match.intentId);
  }

  if (event === 'failed.sale') {
    await handleFailedPayment(admin, match.workspaceId, plan, sale);
    return { status: 'processed', detail: 'failed payment recorded, grace period started if subscription was active' };
  }

  await activateSubscription(admin, match.workspaceId, plan, sale);
  return { status: 'processed', detail: `${plan} activated or renewed` };
}

async function activateSubscription(admin: Admin, workspaceId: string, plan: PaidPlanId, sale: PulseSale) {
  const { data: current } = await admin.from('subscriptions').select('*').eq('workspace_id', workspaceId).single();
  const now = new Date();
  const wasActiveSamePlan = current?.status === 'active' && current?.plan === plan;
  const period = computeNextPeriod({
    now,
    currentPeriodEnd: current?.current_period_end ? new Date(current.current_period_end) : null,
    samePlan: wasActiveSamePlan,
    periodDays: BILLING_PERIOD_DAYS,
  });

  const { error } = await admin
    .from('subscriptions')
    .update({
      plan,
      status: 'active',
      started_at: current?.started_at ?? now.toISOString(),
      current_period_start: period.start.toISOString(),
      current_period_end: period.end.toISOString(),
      cancel_at_period_end: false,
      cancelled_at: null,
      grace_ends_at: null,
      provider_customer_email: sale.buyerEmail,
      provider_last_sale_id: sale.saleId,
    })
    .eq('workspace_id', workspaceId);
  if (error) throw error;

  await admin.from('subscription_events').insert({
    workspace_id: workspaceId,
    type: wasActiveSamePlan ? 'renewed' : 'activated',
    from_plan: current?.plan ?? 'starter',
    to_plan: plan,
    from_status: current?.status ?? 'starter',
    to_status: 'active',
    source: 'chariow_pulse',
    note: `sale ${sale.saleId}`,
  });
  await logActivity({ workspaceId, action: wasActiveSamePlan ? 'subscription.renewed' : 'subscription.activated', entity: 'subscription', meta: { plan, saleId: sale.saleId } });
  await notify({
    workspaceId,
    type: 'subscription',
    title: wasActiveSamePlan ? 'notif.subscription.renewed' : 'notif.subscription.activated',
    data: { plan, periodEnd: period.end.toISOString() },
  });
}

async function handleFailedPayment(admin: Admin, workspaceId: string, plan: PaidPlanId, sale: PulseSale) {
  const { data: current } = await admin.from('subscriptions').select('*').eq('workspace_id', workspaceId).single();
  const now = new Date();

  if (current?.status === 'active' && current.plan === plan) {
    await admin
      .from('subscriptions')
      .update({ status: 'past_due', grace_ends_at: graceEnd(now, GRACE_PERIOD_DAYS).toISOString() })
      .eq('workspace_id', workspaceId);
    await admin.from('subscription_events').insert({
      workspace_id: workspaceId,
      type: 'payment_failed',
      from_plan: current.plan,
      to_plan: current.plan,
      from_status: 'active',
      to_status: 'past_due',
      source: 'chariow_pulse',
      note: `sale ${sale.saleId}`,
    });
  }
  // Première souscription qui échoue : le statut reste « pending » ; l'utilisateur peut réessayer depuis la page Abonnement.
  await notify({ workspaceId, type: 'subscription', title: 'notif.subscription.payment_failed', data: { plan } });
}
