/**
 * Calcul des indicateurs du tableau de bord à partir des commandes RÉELLES importées.
 * Fonctions pures (aucune dépendance Next/Supabase) : testées dans tests/dashboard.test.ts.
 *
 * Définitions :
 *  - Vente / commande payée : payment_status = 'paid'
 *  - Commande en attente    : payment_status = 'pending'
 *  - Commande terminée      : payée ET livraison non « pending » (livrée, sans objet, ou statut indisponible)
 *  - Taux de réussite du paiement : payées / (payées + échouées + abandonnées + en attente). Calculé seulement si
 *    au moins une tentative non aboutie a été importée ; ce n'est PAS un taux de conversion de trafic (les plateformes
 *    ne fournissent pas les visites).
 *  - Aucune conversion de devise : les montants sont agrégés par devise d'origine.
 */

export type OrderRow = {
  store_id: string;
  amount: number | null;
  currency: string | null;
  payment_status: 'paid' | 'pending' | 'failed' | 'abandoned' | 'refunded' | null;
  delivery_status: 'delivered' | 'pending' | 'not_applicable' | null;
  ordered_at: string | null;
};

export type RangeKey = 'today' | '7' | '30' | '90' | 'year' | 'custom';

export type Range = { from: Date; to: Date; prevFrom: Date; prevTo: Date; key: RangeKey };

const DAY = 24 * 60 * 60 * 1000;
const startOfDayUtc = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Période demandée (UTC) + période précédente de même durée, immédiatement avant. */
export function resolveRange(key: string | undefined, from?: string, to?: string, now = new Date()): Range {
  const today = startOfDayUtc(now);
  const endToday = new Date(today.getTime() + DAY - 1);
  let k: RangeKey = (['today', '7', '30', '90', 'year', 'custom'] as const).includes(key as RangeKey) ? (key as RangeKey) : '30';
  let start: Date;
  let end = endToday;

  switch (k) {
    case 'today':
      start = today;
      break;
    case '7':
      start = new Date(today.getTime() - 6 * DAY);
      break;
    case '90':
      start = new Date(today.getTime() - 89 * DAY);
      break;
    case 'year':
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      break;
    case 'custom': {
      const f = from ? new Date(`${from}T00:00:00Z`) : null;
      const t = to ? new Date(`${to}T23:59:59.999Z`) : null;
      if (f && t && !isNaN(+f) && !isNaN(+t) && f <= t && t.getTime() - f.getTime() < 3660 * DAY) {
        start = f;
        end = t;
      } else {
        k = '30'; // dates invalides : retour à la période par défaut
        start = new Date(today.getTime() - 29 * DAY);
      }
      break;
    }
    default:
      start = new Date(today.getTime() - 29 * DAY);
  }
  const length = end.getTime() - start.getTime() + 1;
  return { from: start, to: end, prevFrom: new Date(start.getTime() - length), prevTo: new Date(start.getTime() - 1), key: k };
}

export type CurrencyTotals = Record<string, number>;

export type Summary = {
  paidCount: number;
  pendingCount: number;
  completedCount: number;
  revenueByCurrency: CurrencyTotals;
  paymentSuccessRate: number | null; // 0..1, null = indisponible
};

const inRange = (o: OrderRow, from: Date, to: Date) => {
  if (!o.ordered_at) return false;
  const t = new Date(o.ordered_at).getTime();
  return t >= from.getTime() && t <= to.getTime();
};

export function summarize(orders: OrderRow[], from: Date, to: Date): Summary {
  let paid = 0;
  let pending = 0;
  let completed = 0;
  let unsuccessful = 0;
  const revenue: CurrencyTotals = {};

  for (const o of orders) {
    if (!inRange(o, from, to)) continue;
    switch (o.payment_status) {
      case 'paid':
        paid++;
        if (o.delivery_status !== 'pending') completed++;
        if (o.currency && typeof o.amount === 'number') revenue[o.currency] = round2((revenue[o.currency] ?? 0) + o.amount);
        break;
      case 'pending':
        pending++;
        break;
      case 'failed':
      case 'abandoned':
        unsuccessful++;
        break;
      default:
        break; // refunded / null : exclus des indicateurs de vente
    }
  }
  const attempts = paid + pending + unsuccessful;
  return {
    paidCount: paid,
    pendingCount: pending,
    completedCount: completed,
    revenueByCurrency: revenue,
    paymentSuccessRate: unsuccessful > 0 ? paid / attempts : null,
  };
}

/** Devise principale = celle qui a le plus de chiffre d'affaires sur la période (pour les courbes). */
export function primaryCurrency(revenue: CurrencyTotals): string | null {
  const entries = Object.entries(revenue);
  if (!entries.length) return null;
  return entries.sort((a, b) => b[1] - a[1])[0][0];
}

export type SeriesPoint = { label: string; sales: number; revenue: number };

/** Série par jour (ou par mois si la période dépasse 92 jours). Tous les jours sont présents, y compris à zéro. */
export function buildSeries(orders: OrderRow[], from: Date, to: Date, currency: string | null): SeriesPoint[] {
  const monthly = to.getTime() - from.getTime() > 92 * DAY;
  const keyOf = (d: Date) => (monthly ? d.toISOString().slice(0, 7) : d.toISOString().slice(0, 10));
  const map = new Map<string, SeriesPoint>();

  const cursor = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), monthly ? 1 : from.getUTCDate()));
  while (cursor.getTime() <= to.getTime()) {
    const k = keyOf(cursor);
    map.set(k, { label: k, sales: 0, revenue: 0 });
    if (monthly) cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    else cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  for (const o of orders) {
    if (o.payment_status !== 'paid' || !inRange(o, from, to)) continue;
    const p = map.get(keyOf(new Date(o.ordered_at!)));
    if (!p) continue;
    p.sales += 1;
    if (currency && o.currency === currency && typeof o.amount === 'number') p.revenue = round2(p.revenue + o.amount);
  }
  return [...map.values()];
}

export function salesByStore(orders: OrderRow[], from: Date, to: Date): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of orders) {
    if (o.payment_status === 'paid' && inRange(o, from, to)) out[o.store_id] = (out[o.store_id] ?? 0) + 1;
  }
  return out;
}

/** Variation en % entre deux valeurs ; null si la période précédente est vide (pas de division par zéro, pas de +∞ %). */
export function deltaPercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
