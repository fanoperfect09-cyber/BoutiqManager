import { Check } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { PLANS, PLAN_IDS, type FeatureKey, type PlanId } from '@/lib/plans';
import { convertFromEur, formatMoney, type FxRates } from '@/lib/currency';
import { formatBytes, formatNumber } from '@/lib/format';

const EXTRA_FEATURES: Record<PlanId, string[]> = {
  starter: ['starter_basic_customers', 'starter_basic_dashboard', 'starter_manual_ebooks', 'starter_free_covers'],
  pro: ['pro_better_customers'],
  business: ['business_priority_support'],
};

/**
 * Cartes de tarifs. Prix principal TOUJOURS en euros ; équivalent local indicatif à côté
 * seulement si la devise locale diffère de l'euro et qu'un taux fiable existe (jamais de valeur inventée).
 * `currentPlan` : si fourni (page Abonnement), le bouton du plan actuel est désactivé.
 */
export default async function PricingCards({
  locale,
  currency,
  rates,
  currentPlan,
  onSelect = 'link',
}: {
  locale: string;
  currency: string;
  rates: FxRates | null;
  currentPlan?: PlanId;
  onSelect?: 'link';
}) {
  const t = await getTranslations({ locale });

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {PLAN_IDS.map((id) => {
        const plan = PLANS[id];
        const price = convertFromEur(plan.priceEur, currency, rates);
        const L = plan.limits;
        const limits = [
          t('limits.stores', { count: L.stores }),
          t('limits.products', { count: L.products }),
          L.ordersViewedPerMonth < 0 ? t('limits.ordersUnlimited') : t('limits.ordersViewed', { count: formatNumber(L.ordersViewedPerMonth, locale) }),
          t('limits.pdfExports', { count: L.pdfExportsPerMonth }),
          ...(L.teamMembers > 1 ? [t('limits.teamMembers', { count: L.teamMembers })] : []),
          t('limits.storage', { size: formatBytes(L.storageBytes, locale) }),
          L.aiCreditsPerMonth > 0 ? t('limits.aiCredits', { count: L.aiCreditsPerMonth }) : t('limits.noAiCredits'),
        ];
        const features = [...plan.features.map((f: FeatureKey) => `features.${f}`), ...EXTRA_FEATURES[id].map((f) => `features.${f}`)];
        const isCurrent = currentPlan === id;
        const cta = id === 'starter' ? t('marketing.pricing.startFree') : id === 'pro' ? t('marketing.pricing.choosePro') : t('marketing.pricing.chooseBusiness');
        const href = id === 'starter' ? '/signup' : (`/app/subscription?plan=${id}` as const);

        return (
          <article
            key={id}
            className={`card relative flex flex-col p-6 ${plan.recommended ? 'border-brand-500 ring-2 ring-brand-500/30 lg:-my-3 lg:py-9' : ''}`}
          >
            {plan.recommended && (
              <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-ink">
                {t('marketing.pricing.recommended')}
              </span>
            )}
            <h2 className="text-xl font-semibold">{t(`plans.${id}.name`)}</h2>
            <p className="mt-1 text-sm text-ink-muted">{t(`plans.${id}.tagline`)}</p>

            <div className="mt-5">
              {plan.priceEur === 0 ? (
                <p className="text-4xl font-semibold">{t('marketing.pricing.free')}</p>
              ) : (
                <>
                  <p className="text-4xl font-semibold tracking-tight">
                    {formatMoney(plan.priceEur, 'EUR', locale)}
                    <span className="ml-1 text-base font-normal text-ink-muted">{t('common.perMonth')}</span>
                  </p>
                  {price.local !== null && (
                    <p className="mt-1 text-sm text-ink-muted">
                      {t('marketing.pricing.indicativeLocal', { amount: formatMoney(price.local, price.currency, locale) })}
                      {price.stale && <span className="ml-1 text-warn">*</span>}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-ink-muted">{t('marketing.pricing.billedInEur')}</p>
                </>
              )}
            </div>

            {isCurrent ? (
              <span className="btn-ghost mt-6 cursor-default opacity-70" aria-disabled="true">{t('marketing.pricing.currentPlan')}</span>
            ) : (
              <Link href={href} className={`${plan.recommended ? 'btn-primary' : 'btn-ghost'} mt-6`}>{cta}</Link>
            )}

            <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('marketing.pricing.limitsTitle')}</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {limits.map((l) => (
                <li key={l} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden />{l}</li>
              ))}
            </ul>
            {features.length > 0 && (
              <>
                <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-muted">{t('marketing.pricing.featuresTitle')}</h3>
                <ul className="mt-2 space-y-2 text-sm">
                  {features.map((f) => (
                    <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-hidden />{t(f)}</li>
                  ))}
                </ul>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
