import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Rafraîchit la session Supabase et pose les cookies mis à jour sur la réponse.
 * Retourne aussi l'utilisateur pour que le middleware puisse protéger les routes privées.
 * `base` est la réponse produite par le middleware i18n : on y ajoute les cookies de session.
 */
export async function updateSession(request: NextRequest, base: NextResponse) {
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        cookiesToSet.forEach(({ name, value, options }) => base.cookies.set(name, value, options));
      },
    },
  });

  // getUser() valide le jeton auprès de Supabase Auth (contrairement à getSession qui lit seulement le cookie)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return { user, response: base };
}
