/** Calculs de période d'abonnement : fonctions pures, testées dans tests/billing.test.ts. */

export const DAY_MS = 24 * 60 * 60 * 1000;

export type PeriodInput = {
  now: Date;
  /** Fin de période courante si l'abonnement est déjà actif sur le même plan, sinon null */
  currentPeriodEnd: Date | null;
  samePlan: boolean;
  periodDays: number;
};

/**
 * Un renouvellement prolonge à partir de la fin de période (pas de jours perdus si le paiement arrive en avance),
 * un changement de plan ou une première souscription repart de maintenant.
 */
export function computeNextPeriod({ now, currentPeriodEnd, samePlan, periodDays }: PeriodInput) {
  const start = samePlan && currentPeriodEnd && currentPeriodEnd.getTime() > now.getTime() ? currentPeriodEnd : now;
  return { start, end: new Date(start.getTime() + periodDays * DAY_MS) };
}

export function graceEnd(now: Date, graceDays: number): Date {
  return new Date(now.getTime() + graceDays * DAY_MS);
}

export type SubStatus = 'starter' | 'pending' | 'active' | 'past_due' | 'cancelled' | 'expired' | 'suspended';

/**
 * Plan effectif côté TypeScript : doit refléter public.effective_plan() (SQL).
 * Le test tests/billing.test.ts vérifie les cas limites (grâce, annulation, expiration).
 */
export function effectivePlan(
  s: { plan: 'starter' | 'pro' | 'business'; status: SubStatus; currentPeriodEnd: Date | null; graceEndsAt: Date | null },
  now = new Date(),
): 'starter' | 'pro' | 'business' {
  switch (s.status) {
    case 'active':
      return !s.currentPeriodEnd || s.currentPeriodEnd.getTime() + DAY_MS > now.getTime() ? s.plan : 'starter';
    case 'cancelled':
      return s.currentPeriodEnd && s.currentPeriodEnd.getTime() > now.getTime() ? s.plan : 'starter';
    case 'past_due':
      return s.graceEndsAt && s.graceEndsAt.getTime() > now.getTime() ? s.plan : 'starter';
    default:
      return 'starter';
  }
}
