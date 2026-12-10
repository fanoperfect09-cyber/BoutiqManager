/**
 * Configuration commerciale des plans : source unique côté TypeScript.
 * Les limites DOIVENT rester identiques à public.plan_limit() / public.plan_has_feature()
 * (supabase/migrations/0002_functions.sql). Le test tests/plans.test.ts vérifie la cohérence interne.
 *
 * Les prix contractuels sont en euros. Les montants FCFA sont des prix de référence.
 * Valeurs marquées (hypothèse) : absentes du cahier des charges, à valider par le propriétaire.
 */

export const PLAN_IDS = ['starter', 'pro', 'business'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type PaidPlanId = Exclude<PlanId, 'starter'>;

/** -1 = illimité */
export type Limits = {
  stores: number;
  products: number;
  ordersViewedPerMonth: number;
  pdfExportsPerMonth: number;
  teamMembers: number;
  storageBytes: number;
  aiCreditsPerMonth: number;
};

export type FeatureKey =
  | 'sync'
  | 'advanced_orders'
  | 'advanced_stats'
  | 'ebook_pro'
  | 'premium_covers'
  | 'automations'
  | 'automations_advanced'
  | 'ai'
  | 'team'
  | 'advanced_reports';

const MB = 1024 * 1024;

export type PlanConfig = {
  id: PlanId;
  priceEur: number;
  /** Prix de référence en FCFA (affichage indicatif au Togo et dans la zone FCFA) */
  priceFcfaReference: number;
  limits: Limits;
  features: FeatureKey[];
  recommended?: boolean;
};

export const PLANS: Record<PlanId, PlanConfig> = {
  starter: {
    id: 'starter',
    priceEur: 0,
    priceFcfaReference: 0,
    limits: {
      stores: 1,
      products: 5,
      ordersViewedPerMonth: 100,
      pdfExportsPerMonth: 2,
      teamMembers: 1,
      storageBytes: 50 * MB, // (hypothèse)
      aiCreditsPerMonth: 0,
    },
    features: [],
  },
  pro: {
    id: 'pro',
    priceEur: 5.34,
    priceFcfaReference: 3500,
    recommended: true,
    limits: {
      stores: 2,
      products: 100,
      ordersViewedPerMonth: -1,
      pdfExportsPerMonth: 20,
      teamMembers: 1,
      storageBytes: 300 * MB, // (hypothèse)
      aiCreditsPerMonth: 50, // (hypothèse)
    },
    features: ['sync', 'advanced_orders', 'advanced_stats', 'ebook_pro', 'premium_covers', 'automations', 'ai'],
  },
  business: {
    id: 'business',
    priceEur: 11.43,
    priceFcfaReference: 7500,
    limits: {
      stores: 5,
      products: 500,
      ordersViewedPerMonth: -1,
      pdfExportsPerMonth: 100,
      teamMembers: 10, // (hypothèse)
      storageBytes: 1024 * MB, // (hypothèse)
      aiCreditsPerMonth: 250, // (hypothèse)
    },
    features: [
      'sync',
      'advanced_orders',
      'advanced_stats',
      'ebook_pro',
      'premium_covers',
      'automations',
      'automations_advanced',
      'ai',
      'team',
      'advanced_reports',
    ],
  },
};

export function planHasFeature(plan: PlanId, feature: FeatureKey): boolean {
  return PLANS[plan].features.includes(feature);
}

export function isPaidPlan(plan: string): plan is PaidPlanId {
  return plan === 'pro' || plan === 'business';
}

/** Rang pour comparer deux plans */
export const PLAN_RANK: Record<PlanId, number> = { starter: 0, pro: 1, business: 2 };

/**
 * Liens de paiement Chariow : lus depuis l'environnement (valeurs par défaut = liens du cahier des charges).
 * PRO et BUSINESS ne doivent jamais être inversés : ils sont aussi liés à leurs identifiants de produit,
 * utilisés pour vérifier le produit concerné dans les Pulses.
 */
export function chariowPaymentUrl(plan: PaidPlanId): string {
  const url =
    plan === 'pro'
      ? process.env.CHARIOW_PRO_PAYMENT_URL || 'https://ttzibtgw.mychariow.online/prd_r2bvxfio'
      : process.env.CHARIOW_BUSINESS_PAYMENT_URL || 'https://ttzibtgw.mychariow.online/prd_jc2ebfpa';
  return url;
}

export function chariowProductId(plan: PaidPlanId): string {
  return plan === 'pro'
    ? process.env.CHARIOW_PRO_PRODUCT_ID || 'prd_r2bvxfio'
    : process.env.CHARIOW_BUSINESS_PRODUCT_ID || 'prd_jc2ebfpa';
}

/** Retrouve le plan à partir de l'identifiant de produit Chariow ; null si inconnu (événement ignoré). */
export function planFromChariowProductId(productId: string | null | undefined): PaidPlanId | null {
  if (!productId) return null;
  if (productId === chariowProductId('pro')) return 'pro';
  if (productId === chariowProductId('business')) return 'business';
  return null;
}

export const GRACE_PERIOD_DAYS = 7;
export const BILLING_PERIOD_DAYS = 30;
