import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/**
 * Retour des liens envoyés par Supabase Auth (confirmation d'email, réinitialisation du mot de passe).
 * Flux PKCE : ?code=... échangé contre une session. `next` n'accepte que des chemins internes
 * (protection contre la redirection ouverte).
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  const nextRaw = url.searchParams.get('next') || '/app';
  const locale = url.searchParams.get('locale') === 'en' ? 'en' : 'fr';
  const next = nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/app';
  const withLocale = /^\/(fr|en)(\/|$)/.test(next) ? next : `/${locale}${next}`;

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(withLocale, url.origin));
  }
  return NextResponse.redirect(new URL(`/${locale}/login?error=invalid_link`, url.origin));
}
