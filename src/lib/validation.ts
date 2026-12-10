import { z } from 'zod';

/** Schémas partagés client/serveur. Les messages sont des CLÉS i18n (namespace « validation »). */
export const emailSchema = z.string().trim().min(1, 'required').email('email').max(254, 'maxLength');
export const passwordSchema = z.string().min(8, 'minLength').max(128, 'maxLength');

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, 'required') });
export const signupSchema = z.object({
  fullName: z.string().trim().min(1, 'required').max(100, 'maxLength'),
  email: emailSchema,
  password: passwordSchema,
});
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'passwords_mismatch' });

/** Chemin de retour sûr après connexion : interne uniquement. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//')) return null;
  return next;
}
