import type { ReactNode } from 'react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Menu } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import LanguageSwitcher from '@/components/LanguageSwitcher';

export default async function MarketingLayout({ children, params }: { children: ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations();

  const links = [
    { href: '/features', label: t('nav.features') },
    { href: '/pricing', label: t('nav.pricing') },
    { href: '/contact', label: t('nav.contact') },
  ] as const;

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        {t('common.skipToContent')}
      </a>
      <header className="sticky top-0 z-40 border-b border-canvas-line bg-canvas/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="text-lg font-semibold tracking-tight text-brand-900">{t('brand.name')}</Link>
          <nav aria-label="Principal" className="hidden items-center gap-6 text-sm md:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="text-ink-soft hover:text-ink">{l.label}</Link>
            ))}
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            <LanguageSwitcher />
            <Link href="/login" className="text-sm text-ink-soft hover:text-ink">{t('nav.login')}</Link>
            <Link href="/signup" className="btn-primary">{t('nav.signup')}</Link>
          </div>
          {/* Menu mobile sans JavaScript : <details> */}
          <details className="group relative md:hidden">
            <summary className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-xl border border-canvas-line bg-white" aria-label={t('nav.menu')}>
              <Menu className="h-5 w-5" aria-hidden />
            </summary>
            <div className="absolute right-0 mt-2 w-64 space-y-1 rounded-2xl border border-canvas-line bg-white p-3 shadow-pop">
              {links.map((l) => (
                <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-canvas">{l.label}</Link>
              ))}
              <Link href="/login" className="block rounded-lg px-3 py-2 text-sm hover:bg-canvas">{t('nav.login')}</Link>
              <Link href="/signup" className="btn-primary mt-2 w-full">{t('nav.signup')}</Link>
              <div className="pt-2"><LanguageSwitcher /></div>
            </div>
          </details>
        </div>
      </header>

      <main id="main" className="flex-1">{children}</main>

      <footer className="border-t border-canvas-line bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
          <div>
            <p className="font-semibold text-brand-900">{t('brand.name')}</p>
            <p className="mt-2 max-w-xs text-sm text-ink-muted">{t('brand.tagline')}</p>
          </div>
          <div>
            <p className="text-sm font-medium">{t('footer.product')}</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              {links.map((l) => (
                <li key={l.href}><Link href={l.href} className="hover:text-ink">{l.label}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-sm font-medium">{t('footer.legal')}</p>
            <ul className="mt-3 space-y-2 text-sm text-ink-muted">
              <li><Link href="/legal/privacy" className="hover:text-ink">{t('footer.privacy')}</Link></li>
              <li><Link href="/legal/terms" className="hover:text-ink">{t('footer.terms')}</Link></li>
              <li><Link href="/legal/cookies" className="hover:text-ink">{t('footer.cookies')}</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-canvas-line py-4 text-center text-xs text-ink-muted">
          © {new Date().getFullYear()} {t('brand.name')}. {t('footer.rights')}
        </div>
      </footer>
    </div>
  );
}
