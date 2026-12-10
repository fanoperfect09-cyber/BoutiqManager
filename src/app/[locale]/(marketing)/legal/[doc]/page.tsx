import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AlertTriangle } from 'lucide-react';
import { routing } from '@/i18n/routing';
import { formatDate } from '@/lib/format';

const DOCS = {
  privacy: ['controller', 'data', 'purpose', 'processors', 'customers', 'retention', 'rights', 'security'],
  terms: ['service', 'account', 'plans', 'cancellation', 'acceptable', 'content', 'ai', 'liability', 'law'],
  cookies: ['what', 'used', 'analytics', 'manage'],
} as const;
type Doc = keyof typeof DOCS;

// Date de dernière révision du texte : à mettre à jour à chaque modification juridique
const LAST_UPDATED = '2026-12-10';

export function generateStaticParams() {
  return routing.locales.flatMap((locale) => (Object.keys(DOCS) as Doc[]).map((doc) => ({ locale, doc })));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string; doc: string }> }): Promise<Metadata> {
  const { locale, doc } = await params;
  if (!(doc in DOCS)) return {};
  const t = await getTranslations({ locale, namespace: `legal.${doc as Doc}` });
  return { title: t('title') };
}

export default async function LegalPage({ params }: { params: Promise<{ locale: string; doc: string }> }) {
  const { locale, doc } = await params;
  if (!(doc in DOCS)) notFound();
  setRequestLocale(locale);
  const d = doc as Doc;
  const t = await getTranslations(`legal.${d}`);
  const legal = await getTranslations('legal');

  return (
    <article className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="mt-2 text-sm text-ink-muted">{legal('lastUpdated', { date: formatDate(LAST_UPDATED, locale) })}</p>
      <p className="mt-6 flex gap-2 rounded-xl border border-warn/30 bg-warn/5 p-4 text-sm text-warn" role="note">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {legal('reviewBanner')}
      </p>
      <div className="mt-8 space-y-8">
        {DOCS[d].map((s, i) => (
          <section key={s}>
            <h2 className="text-xl font-semibold">{i + 1}. {t(`sections.${s}.title`)}</h2>
            <p className="mt-2 leading-relaxed text-ink-soft">{t(`sections.${s}.body`)}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
