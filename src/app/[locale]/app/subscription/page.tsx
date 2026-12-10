import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PricingCards from '@/components/pricing/PricingCards';
import SubscriptionActions from '@/components/subscription/SubscriptionActions';
import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { createAdminClient } from '@/lib/supabase/admin';
import { resolveDisplayCurrency } from '@/lib/display-currency';
import { getFxRates } from '@/lib/fx';
import { FX_ATTRIBUTION } from '@/lib/currency';
import { formatBytes, formatDate, formatDateTime } from '@/lib/format';
import { isPaidPlan } from '@/lib/plans';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'subscription' });
  return { title: t('title') };
}

function Usage({ label, used, limit, fmt, unlimited }: { label: string; used: number; limit: number; fmt: (n: number) => string; unlimited: string }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-ink-muted">{fmt(used)} / {limit < 0 ? unlimited : fmt(limit)}</span>
      </div>
      {limit >= 0 && (
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-canvas-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
          <div className={`h-full rounded-full ${pct >= 90 ? 'bg-danger' : 'bg-brand-500'}`} style={{ width: `${pct}%` }} />
        </div>
      )}
    </div>
  );
}

export default async function SubscriptionPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ plan?: string }>;
}) {
  const { locale } = await params;
  const { plan: planParam } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations();
  const session = await requireSession();
  const ent = await getEntitlements(session.workspaceId);
  const admin = createAdminClient();

  const [payments, events, profile] = await Promise.all([
    session.supabase.from('payments').select('id, amount, currency, status, plan, created_at').eq('workspace_id', session.workspaceId).order('created_at', { ascending: false }).limit(20),
    session.supabase.from('subscription_events').select('id, type, from_plan, to_plan, to_status, source, created_at').eq('workspace_id', session.workspaceId).order('created_at', { ascending: false }).limit(20),
    admin.from('profiles').select('display_currency').eq('id', session.userId).single(),
  ]);

  const { currency } = await resolveDisplayCurrency(profile.data?.display_currency);
  const needsRates = !['EUR', 'XOF', 'XAF'].includes(currency);
  const rates = needsRates ? await getFxRates() : null;

  const isOwner = session.role === 'owner';
  const selected = planParam && isPaidPlan(planParam) ? planParam : null;
  const canCancel = isOwner && ent.plan !== 'starter' && ['active', 'past_due'].includes(ent.status);
  const { limits, usage } = ent;
  const n = (v: number) => new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB').format(v);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t('subscription.title')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('subscription.subtitle')}</p>
      </header>

      <section className="card p-6" aria-label={t('subscription.currentPlan')}>
        <p className="text-sm text-ink-muted">{t('subscription.currentPlan')}</p>
        <p className="mt-1 text-2xl font-semibold">{t(`plans.${ent.plan}.name`)}</p>
        <p className="mt-1 text-sm">{t(`subscription.status.${ent.status}`)}</p>
        {ent.status === 'active' && ent.currentPeriodEnd && <p className="mt-1 text-sm text-ink-muted">{t('subscription.renewsOn', { date: formatDate(ent.currentPeriodEnd, locale) })}</p>}
        {ent.status === 'cancelled' && ent.currentPeriodEnd && <p className="mt-1 text-sm text-ink-muted">{t('subscription.endsOn', { date: formatDate(ent.currentPeriodEnd, locale) })}</p>}
        {ent.status === 'past_due' && ent.graceEndsAt && <p className="mt-1 text-sm text-warn">{t('subscription.graceUntil', { date: formatDate(ent.graceEndsAt, locale) })}</p>}
        {ent.status === 'pending' && <p className="mt-2 text-sm text-ink-muted">{t('subscription.pendingBody')}</p>}
        {ent.plan === 'starter' && <p className="mt-3 text-xs text-ink-muted">{t('subscription.downgradeInfo')}</p>}

        <div className="mt-6">
          <SubscriptionActions
            selectedPlan={selected}
            planName={selected ? t(`plans.${selected}.name`) : null}
            email={session.email}
            isOwner={isOwner}
            canCancel={canCancel}
            accessUntil={ent.currentPeriodEnd}
          />
        </div>
      </section>

      <section className="card space-y-4 p-6" aria-label={t('subscription.usageTitle')}>
        <h2 className="font-semibold">{t('subscription.usageTitle')}</h2>
        <Usage label={t('subscription.usage.stores')} used={usage.stores} limit={limits.stores} fmt={n} unlimited={t('subscription.unlimited')} />
        <Usage label={t('subscription.usage.products')} used={usage.products} limit={limits.products} fmt={n} unlimited={t('subscription.unlimited')} />
        <Usage label={t('subscription.usage.storage')} used={usage.storageBytes} limit={limits.storageBytes} fmt={(b) => formatBytes(b, locale)} unlimited={t('subscription.unlimited')} />
        <Usage label={t('subscription.usage.pdfExports')} used={usage.pdfExportsThisMonth} limit={limits.pdfExportsPerMonth} fmt={n} unlimited={t('subscription.unlimited')} />
        {limits.teamMembers > 1 && <Usage label={t('subscription.usage.team')} used={usage.teamMembers} limit={limits.teamMembers} fmt={n} unlimited={t('subscription.unlimited')} />}
        {limits.aiCreditsPerMonth > 0 && (
          <div className="flex justify-between text-sm"><span>{t('subscription.usage.aiCredits')}</span><span className="text-ink-muted">{n(usage.aiCredits)}</span></div>
        )}
      </section>

      <PricingCards locale={locale} currency={currency} rates={rates} currentPlan={ent.plan} />
      <p className="text-center text-xs text-ink-muted">
        {t('marketing.pricing.indicativeNote')}{' '}
        {needsRates && rates && <a href={FX_ATTRIBUTION.href} className="underline" target="_blank" rel="noopener noreferrer">{FX_ATTRIBUTION.label}</a>}
      </p>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="font-semibold">{t('subscription.history')}</h2>
          {payments.data?.length ? (
            <ul className="mt-4 divide-y divide-canvas-line text-sm">
              {payments.data.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 py-2.5">
                  <span>{formatDateTime(p.created_at, locale)} · {p.plan ? t(`plans.${p.plan}.name`) : '—'}</span>
                  <span className={p.status === 'completed' ? 'text-ok' : 'text-danger'}>
                    {p.amount != null && p.currency ? `${p.amount} ${p.currency} · ` : ''}{t(`subscription.paymentStatus.${p.status === 'completed' ? 'completed' : 'failed'}`)}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-ink-muted">{t('subscription.noPayments')}</p>}
        </section>
        <section className="card p-6">
          <h2 className="font-semibold">{t('subscription.events')}</h2>
          {events.data?.length ? (
            <ul className="mt-4 divide-y divide-canvas-line text-sm">
              {events.data.map((e) => (
                <li key={e.id} className="flex justify-between gap-3 py-2.5">
                  <span>{formatDateTime(e.created_at, locale)}</span>
                  <span className="text-ink-muted">{e.type}{e.from_plan && e.to_plan && e.from_plan !== e.to_plan ? ` · ${e.from_plan} → ${e.to_plan}` : ''}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-3 text-sm text-ink-muted">{t('subscription.noEvents')}</p>}
        </section>
      </div>
    </div>
  );
}
