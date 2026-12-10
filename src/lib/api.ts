import 'server-only';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError, fromDatabaseError } from '@/lib/errors';
import { logError } from '@/lib/log';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Enveloppe commune des Route Handlers : erreurs typées -> JSON propre, validation Zod -> 400,
 * erreurs inattendues -> journalisées (error_logs) et masquées au client (500 générique).
 */
export async function handleApi<T>(fn: () => Promise<T>): Promise<NextResponse> {
  try {
    const result = await fn();
    if (result instanceof NextResponse) return result;
    return NextResponse.json(result ?? { ok: true });
  } catch (err) {
    if (err instanceof AppError) {
      return NextResponse.json({ error: { code: err.code, message: err.message, ...err.details } }, { status: err.status });
    }
    if (err instanceof ZodError) {
      return NextResponse.json({ error: { code: 'VALIDATION', issues: err.flatten() } }, { status: 400 });
    }
    const dbErr = fromDatabaseError(err as { message?: string; code?: string });
    if (dbErr) {
      return NextResponse.json({ error: { code: dbErr.code, message: dbErr.message, ...dbErr.details } }, { status: dbErr.status });
    }
    await logError('api', err);
    return NextResponse.json({ error: { code: 'INTERNAL' } }, { status: 500 });
  }
}

/** IP du client derrière le proxy de l'hébergeur */
export function clientIp(req: Request): string | null {
  const fwd = req.headers.get('x-forwarded-for');
  return fwd ? fwd.split(',')[0].trim() : req.headers.get('x-real-ip');
}

/**
 * Limitation de débit (fenêtre fixe, stockée en base : fonctionne en serverless).
 * Lève une 429 si le plafond est dépassé.
 */
export async function rateLimit(bucket: string, max: number, windowSeconds: number) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc('hit_rate_limit', {
    p_bucket: bucket,
    p_window_seconds: windowSeconds,
    p_max: max,
  });
  if (error) throw error;
  if (data === false) throw new AppError(429, 'RATE_LIMITED');
}
