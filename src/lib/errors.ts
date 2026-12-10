/** Erreurs applicatives typées, converties en réponses HTTP par handleApi (src/lib/api.ts). */

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message ?? code);
  }
}

export class PlanLimitError extends AppError {
  constructor(public metric: string, public limit: number) {
    super(402, 'PLAN_LIMIT', `Plan limit reached for ${metric}`, { metric, limit });
  }
}

export class PlanFeatureError extends AppError {
  constructor(public feature: string) {
    super(402, 'PLAN_FEATURE', `Feature not included in plan: ${feature}`, { feature });
  }
}

export const unauthorized = () => new AppError(401, 'UNAUTHORIZED');
export const forbidden = () => new AppError(403, 'FORBIDDEN');
export const notFound = () => new AppError(404, 'NOT_FOUND');

/**
 * Traduit les exceptions levées par les triggers SQL (« PLAN_LIMIT:products:5 », « PLAN_FEATURE:team »)
 * en erreurs typées, pour qu'une insertion bloquée par la base produise le même message qu'un contrôle applicatif.
 */
export function fromDatabaseError(err: { message?: string; code?: string } | null | undefined): AppError | null {
  const msg = err?.message ?? '';
  const limit = msg.match(/PLAN_LIMIT:([a-z_]+):(-?\d+)/);
  if (limit) return new PlanLimitError(limit[1], Number(limit[2]));
  const feat = msg.match(/PLAN_FEATURE:([a-z_]+)/);
  if (feat) return new PlanFeatureError(feat[1]);
  if (msg.includes('OWNER_PROTECTED')) return new AppError(403, 'OWNER_PROTECTED');
  if (err?.code === '42501') return forbidden(); // violation RLS
  return null;
}
