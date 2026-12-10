import createIntlMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from '@/i18n/routing';
import { updateSession } from '@/lib/supabase/middleware';

const intlMiddleware = createIntlMiddleware(routing);

const LOCALE_RE = /^\/(fr|en)(\/.*)?$/;

/**
 * 1) i18n (préfixe /fr ou /en, cookie NEXT_LOCALE)
 * 2) rafraîchissement de la session Supabase
 * 3) protection des routes privées (/app, /admin) : redirection vers la connexion si pas de session.
 *    Ce n'est qu'une première barrière : chaque page, action et route d'API revérifie l'utilisateur,
 *    son espace de travail, son rôle et (pour /admin) la table platform_admins, côté serveur.
 */
export default async function middleware(request: NextRequest) {
  const intlResponse = intlMiddleware(request);
  const { user, response } = await updateSession(request, intlResponse);

  const match = request.nextUrl.pathname.match(LOCALE_RE);
  if (match) {
    const locale = match[1];
    const rest = match[2] ?? '/';
    const isPrivate = rest === '/app' || rest.startsWith('/app/') || rest === '/admin' || rest.startsWith('/admin/');
    if (isPrivate && !user) {
      const url = request.nextUrl.clone();
      url.pathname = `/${locale}/login`;
      url.search = `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
      return NextResponse.redirect(url);
    }
    const isAuthPage = ['/login', '/signup'].includes(rest);
    if (isAuthPage && user) {
      const url = request.nextUrl.clone();
      url.pathname = `/${locale}/app`;
      url.search = '';
      return NextResponse.redirect(url);
    }
  }
  return response;
}

export const config = {
  // Toutes les pages, sauf l'API, les fichiers statiques et les ressources Next
  matcher: ['/((?!api|auth|_next|_vercel|.*\\..*).*)'],
};
