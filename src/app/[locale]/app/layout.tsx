import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AlertTriangle } from 'lucide-react';
import { redirect } from '@/i18n/navigation';
import Sidebar, { MobileNav } from '@/components/app/Sidebar';
import Topbar from '@/components/app/Topbar';
import { getSession, isPlatformAdmin } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { createClient } from '@/lib/supabase/server';
import { Link } from '@/i18n/navigation';
import { formatDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const session = await getSession();
  if (!session) {
    // Utilisateur connecté mais sans espace de travail (cas anormal) : message au lieu d'une boucle de redirection
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) redirect({ href: '/login', locale });
    return (
      <main className="mx-auto max-w-md p-8">
        <p role="alert" className="card p-6">{t('errors.FORBIDDEN')}</p>
        <form action={`/auth/signout?locale=${locale}`} method="post" className="mt-4">
          <button className="btn-ghost" type="submit">{t('app.nav.signOut')}</button>
        </form>
      </main>
    );
  }

  const [ent, admin, profileRes] = await Promise.all([
    getEntitlements(session.workspaceId),
    isPlatformAdmin(session.userId),
    session.supabase.from('profiles').select('full_name').eq('id', session.userId).single(),
  ]);
  const name = profileRes.data?.full_name || session.email.split('@')[0];
  const planLabel = t('app.topbar.plan', { plan: t(`plans.${ent.plan}.name`) });

  return (
    <div className="flex min-h-screen">
      <Sidebar isPlatformAdmin={admin} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar name={name} email={session.email} planLabel={planLabel} leading={<MobileNav isPlatformAdmin={admin} />} />

        {session.suspended && (
          <div role="alert" className="flex gap-3 border-b border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger sm:px-6">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <p><strong>{t('app.suspended.title')}.</strong> {t('app.suspended.body')}</p>
          </div>
        )}
        {ent.status === 'past_due' && ent.graceEndsAt && (
          <div role="status" className="flex flex-wrap items-center gap-3 border-b border-warn/30 bg-warn/5 px-4 py-3 text-sm text-warn sm:px-6">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t('subscription.graceUntil', { date: formatDate(ent.graceEndsAt, locale) })}</span>
            <Link href="/app/subscription" className="font-medium underline">{t('app.nav.subscription')}</Link>
          </div>
        )}

        <main id="main" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
