import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BarChart3, Bot, BookOpen, FolderLock, Package, Store, Zap } from 'lucide-react';
import { Link } from '@/i18n/navigation';

const VALUE = [
  { key: 'stores', Icon: Store },
  { key: 'products', Icon: Package },
  { key: 'ebooks', Icon: BookOpen },
  { key: 'analytics', Icon: BarChart3 },
  { key: 'files', Icon: FolderLock },
  { key: 'automation', Icon: Zap },
] as const;

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('marketing.home');

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 text-center sm:pt-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-canvas-line bg-white px-3 py-1 text-xs font-medium text-brand-700">
          <Bot className="h-3.5 w-3.5" aria-hidden /> {t('badge')}
        </span>
        <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold tracking-tight text-ink sm:text-6xl">{t('title')}</h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-ink-muted">{t('subtitle')}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/signup" className="btn-primary px-6 py-3 text-base">{t('ctaPrimary')}</Link>
          <Link href="/pricing" className="btn-ghost px-6 py-3 text-base">{t('ctaSecondary')}</Link>
        </div>
        <p className="mt-4 text-sm text-ink-muted">{t('noCard')}</p>
      </section>

      <section className="border-y border-canvas-line bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-3xl font-semibold tracking-tight">{t('valueTitle')}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-ink-muted">{t('valueSubtitle')}</p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {VALUE.map(({ key, Icon }) => (
              <article key={key} className="card p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <h3 className="mt-4 font-semibold">{t(`value.${key}.title`)}</h3>
                <p className="mt-2 text-sm text-ink-muted">{t(`value.${key}.body`)}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className="text-center text-3xl font-semibold tracking-tight">{t('howTitle')}</h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          {(['one', 'two', 'three'] as const).map((k, i) => (
            <li key={k} className="card p-6">
              <span className="text-sm font-semibold text-accent">0{i + 1}</span>
              <h3 className="mt-2 font-semibold">{t(`how.${k}.title`)}</h3>
              <p className="mt-2 text-sm text-ink-muted">{t(`how.${k}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="px-4 pb-20">
        <div className="mx-auto max-w-4xl rounded-3xl bg-brand-900 px-6 py-14 text-center text-white">
          <h2 className="text-3xl font-semibold tracking-tight">{t('finalTitle')}</h2>
          <p className="mx-auto mt-3 max-w-xl text-brand-100">{t('finalBody')}</p>
          <Link href="/signup" className="btn-accent mt-8 px-6 py-3 text-base">{t('ctaPrimary')}</Link>
        </div>
      </section>
    </>
  );
}
