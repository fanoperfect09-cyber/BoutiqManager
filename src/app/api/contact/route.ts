import { z } from 'zod';
import { handleApi, clientIp, rateLimit } from '@/lib/api';
import { createAdminClient } from '@/lib/supabase/admin';
import { AppError } from '@/lib/errors';
import { getSession } from '@/lib/auth/session';

export const runtime = 'nodejs';

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(254),
  subject: z.string().trim().max(150).optional(),
  message: z.string().trim().min(5).max(5000),
  locale: z.enum(['fr', 'en']).default('fr'),
  website: z.string().max(0).optional(), // champ piège anti-robots : doit rester vide
});

export async function POST(req: Request) {
  return handleApi(async () => {
    const ip = clientIp(req) ?? 'unknown';
    await rateLimit(`contact:${ip}`, 5, 3600); // 5 messages par heure et par IP

    const body = schema.parse(await req.json());
    if (body.website) return { ok: true }; // robot : on feint le succès sans rien enregistrer

    const session = await getSession().catch(() => null);
    const admin = createAdminClient();
    const { error } = await admin.from('contact_messages').insert({
      name: body.name,
      email: body.email.toLowerCase(),
      subject: body.subject || null,
      message: body.message,
      locale: body.locale,
      user_id: session?.userId ?? null,
      ip: ip === 'unknown' ? null : ip,
    });
    if (error) throw new AppError(500, 'INTERNAL');
    return { ok: true };
  });
}
