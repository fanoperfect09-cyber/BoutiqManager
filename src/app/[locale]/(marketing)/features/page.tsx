import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

const ITEMS = ['dashboard', 'stores', 'products', 'files', 'orders', 'ebooks', 'ai', 'automations', 'delivery', 'team'] as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.features' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function FeaturesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('marketing.features');
  const home = await getTranslations('marketing.home');

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-center text-4xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="mx-auto mt-3 max-w-2xl text-center text-ink-muted">{t('subtitle')}</p>
      <div className="mt-12 grid gap-5 md:grid-cols-2">
        {ITEMS.map((k) => (
          <article key={k} className="card p-6">
            <h2 className="font-semibold">{t(`items.${k}.title`)}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t(`items.${k}.body`)}</p>
          </article>
        ))}
      </div>
      <div className="mt-12 text-center">
        <Link href="/signup" className="btn-primary px-6 py-3 text-base">{home('ctaPrimary')}</Link>
      </div>
    </div>
  );
}
