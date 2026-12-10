import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { PLANS, planHasFeature, type FeatureKey, type Limits, type PlanId } from '@/lib/plans';
import { PlanFeatureError, PlanLimitError } from '@/lib/errors';

export type Entitlements = {
  plan: PlanId; // plan EFFECTIF (tient compte de la période payée, de la grâce et des expirations)
  status: string; // statut brut de l'abonnement
  currentPeriodEnd: string | null;
  graceEndsAt: string | null;
  cancelAtPeriodEnd: boolean;
  limits: Limits;
  usage: {
    stores: number;
    products: number;
    storageBytes: number;
    pdfExportsThisMonth: number;
    ordersViewedThisMonth: number;
    teamMembers: number;
    aiCredits: number;
  };
};

const currentPeriod = () => new Date().toISOString().slice(0, 7);

/** Point d'entrée unique pour connaître les droits d'un espace de travail (serveur uniquement). */
export async function getEntitlements(workspaceId: string): Promise<Entitlements> {
  const admin = createAdminClient();

  const [{ data: plan }, { data: sub }] = await Promise.all([
    admin.rpc('effective_plan', { p_workspace: workspaceId }),
    admin
      .from('subscriptions')
      .select('status, current_period_end, grace_ends_at, cancel_at_period_end')
      .eq('workspace_id', workspaceId)
      .maybeSingle(),
  ]);
  const effective = ((plan as PlanId) ?? 'starter') as PlanId;

  const [stores, products, files, members, usage, credits] = await Promise.all([
    admin.from('stores').select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
    admin
      .from('products')
      .select('id', { count: 'exact', head: true })
      .eq('workspace_id', workspaceId)
      .neq('status', 'archived'),
    admin.from('files').select('size_bytes').eq('workspace_id', workspaceId),
    admin.from('workspace_members').select('user_id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
    admin
      .from('usage_counters')
      .select('metric, value')
      .eq('workspace_id', workspaceId)
      .eq('period', currentPeriod()),
    admin.from('ai_credits').select('balance').eq('workspace_id', workspaceId).maybeSingle(),
  ]);

  const storageBytes = (files.data ?? []).reduce((sum, f) => sum + Number(f.size_bytes ?? 0), 0);
  const counters = Object.fromEntries((usage.data ?? []).map((u) => [u.metric, Number(u.value)]));

  return {
    plan: effective,
    status: sub?.status ?? 'starter',
    currentPeriodEnd: sub?.current_period_end ?? null,
    graceEndsAt: sub?.grace_ends_at ?? null,
    cancelAtPeriodEnd: !!sub?.cancel_at_period_end,
    limits: PLANS[effective].limits,
    usage: {
      stores: stores.count ?? 0,
      products: products.count ?? 0,
      storageBytes,
      pdfExportsThisMonth: counters['pdf_exports'] ?? 0,
      ordersViewedThisMonth: counters['orders_viewed'] ?? 0,
      teamMembers: members.count ?? 0,
      aiCredits: credits.data?.balance ?? 0,
    },
  };
}

export function assertFeature(plan: PlanId, feature: FeatureKey) {
  if (!planHasFeature(plan, feature)) throw new PlanFeatureError(feature);
}

/** Vérifie qu'une création est permise. Les triggers SQL refont le même contrôle (défense en profondeur). */
export function assertCanCreate(e: Entitlements, metric: 'stores' | 'products' | 'teamMembers') {
  const limit = e.limits[metric];
  const used = e.usage[metric];
  if (limit >= 0 && used >= limit) {
    throw new PlanLimitError(metric === 'teamMembers' ? 'team_members' : metric, limit);
  }
}

export function assertStorageAvailable(e: Entitlements, incomingBytes: number) {
  const limit = e.limits.storageBytes;
  if (limit >= 0 && e.usage.storageBytes + incomingBytes > limit) throw new PlanLimitError('storage_bytes', limit);
}

/**
 * Consomme un export PDF de façon atomique (compteur mensuel côté base).
 * À appeler AVANT de produire le fichier ; `releasePdfExport` rend le crédit si la génération échoue,
 * pour ne jamais décompter un export qui n'a rien produit.
 */
export async function consumePdfExport(workspaceId: string, plan: PlanId) {
  const limit = PLANS[plan].limits.pdfExportsPerMonth;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('consume_usage', {
    p_workspace: workspaceId,
    p_metric: 'pdf_exports',
    p_amount: 1,
    p_limit: limit,
  });
  if (error) throw error;
  if (data !== true) throw new PlanLimitError('pdf_exports', limit);
}

export async function releasePdfExport(workspaceId: string) {
  const admin = createAdminClient();
  await admin.rpc('release_usage', { p_workspace: workspaceId, p_metric: 'pdf_exports', p_amount: 1 });
}


/** Consomme le quota mensuel de consultations de commandes, de façon atomique côté base. */
export async function consumeOrderViews(workspaceId: string, plan: PlanId, amount: number) {
  if (amount <= 0) return true;
  const admin = createAdminClient();
  const limit = PLANS[plan].limits.ordersViewedPerMonth;
  const { data, error } = await admin.rpc('consume_usage', {
    p_workspace: workspaceId,
    p_metric: 'orders_viewed',
    p_amount: amount,
    p_limit: limit,
  });
  if (error) throw error;
  return data === true;
}
