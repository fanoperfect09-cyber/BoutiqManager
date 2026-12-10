import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PricingCards from '@/components/pricing/PricingCards';
import CurrencySelect from '@/components/pricing/CurrencySelect';
import { resolveDisplayCurrency } from '@/lib/display-currency';
import { getFxRates } from '@/lib/fx';
import { FX_ATTRIBUTION } from '@/lib/currency';

// Dépend du pays et du cookie de devise de chaque visiteur : jamais mise en cache statique
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'marketing.pricing' });
  return { title: t('title'), description: t('subtitle') };
}

export default async function PricingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('marketing.pricing');

  const { currency, auto, manual } = await resolveDisplayCurrency();
  // Le FCFA est à parité fixe : aucun appel réseau nécessaire. Sinon, taux en cache (24 h) avec repli.
  const needsRates = currency !== 'EUR' && currency !== 'XOF' && currency !== 'XAF';
  const rates = needsRates ? await getFxRates() : null;
  const ratesUnavailable = needsRates && !rates;
  const stale = !!rates?.stale;

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-center text-4xl font-semibold tracking-tight">{t('title')}</h1>
      <p className="mx-auto mt-3 max-w-2xl text-center text-ink-muted">{t('subtitle')}</p>
      <div className="mt-6 flex justify-center">
        <CurrencySelect value={manual ? currency : 'auto'} autoCurrency={auto} />
      </div>

      <div className="mt-10">
        <PricingCards locale={locale} currency={currency} rates={rates} />
      </div>

      <div className="mx-auto mt-8 max-w-2xl space-y-1 text-center text-xs text-ink-muted">
        <p>{t('monthlyOnly')}</p>
        <p>{t('indicativeNote')}</p>
        <p>{t('noAiUnlimited')}</p>
        {stale && <p className="text-warn">* {t('staleRates')}</p>}
        {ratesUnavailable && <p className="text-warn">{t('ratesUnavailable')}</p>}
        {needsRates && rates && (
          // Attribution exigée par les conditions de la source de taux (open.er-api.com)
          <p>
            <a href={FX_ATTRIBUTION.href} className="underline" rel="noopener noreferrer" target="_blank">{FX_ATTRIBUTION.label}</a>
          </p>
        )}
      </div>

      <section className="mx-auto mt-16 max-w-3xl">
        <h2 className="text-2xl font-semibold">{t('faqTitle')}</h2>
        <dl className="mt-6 space-y-4">
          {(['payment', 'cancel', 'downgrade', 'failed'] as const).map((k) => (
            <div key={k} className="card p-5">
              <dt className="font-medium">{t(`faq.${k}.q`)}</dt>
              <dd className="mt-2 text-sm text-ink-muted">{t(`faq.${k}.a`)}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
