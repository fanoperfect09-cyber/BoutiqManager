import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Store } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { requireSession } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import { planHasFeature } from '@/lib/plans';
import { buildSeries, deltaPercent, primaryCurrency, resolveRange, salesByStore, summarize, type OrderRow } from '@/lib/dashboard';
import { formatMoney, } from '@/lib/currency';
import { formatNumber } from '@/lib/format';
import DashboardCharts from '@/components/dashboard/DashboardCharts';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'dashboard' });
  return { title: t('title') };
}

const FILTERS = [
  ['today', 'today'],
  ['7', 'last7'],
  ['30', 'last30'],
  ['90', 'last90'],
  ['year', 'thisYear'],
] as const;

export default async function DashboardPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ range?: string; from?: string; to?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('dashboard');
  const session = await requireSession();
  const ent = await getEntitlements(session.workspaceId);
  const advanced = planHasFeature(ent.plan, 'advanced_stats');
  const range = resolveRange(sp.range, sp.from, sp.to);
  const db = session.supabase;

  // Les requêtes passent par le client de l'utilisateur : la RLS garantit l'isolation par espace de travail.
  const [stores, orders, productsCount, customersCount] = await Promise.all([
    db.from('stores').select('id, name').eq('workspace_id', session.workspaceId),
    db
      .from('orders')
      .select('store_id, amount, currency, payment_status, delivery_status, ordered_at')
      .eq('workspace_id', session.workspaceId)
      .gte('ordered_at', range.prevFrom.toISOString())
      .lte('ordered_at', range.to.toISOString())
      .limit(10000),
    db.from('products').select('id', { count: 'exact', head: true }).eq('workspace_id', session.workspaceId).neq('status', 'archived'),
    db.from('customers').select('id', { count: 'exact', head: true }).eq('workspace_id', session.workspaceId),
  ]);

  const rows = (orders.data ?? []) as OrderRow[];
  const current = summarize(rows, range.from, range.to);
  const previous = summarize(rows, range.prevFrom, range.prevTo);
  const currency = primaryCurrency(current.revenueByCurrency);
  const series = buildSeries(rows, range.from, range.to, currency);
  const storeNames = new Map((stores.data ?? []).map((s) => [s.id as string, s.name as string]));
  const byStore = Object.entries(salesByStore(rows, range.from, range.to)).map(([id, value]) => ({ name: storeNames.get(id) ?? '—', value }));

  // Produits les plus vendus (plan Pro et plus) : lignes de commandes payées de la période
  let topProducts: { name: string; value: number }[] = [];
  if (advanced) {
    const { data: items } = await db
      .from('order_items')
      .select('name, quantity, orders!inner(ordered_at, payment_status)')
      .eq('workspace_id', session.workspaceId)
      .eq('orders.payment_status', 'paid')
      .gte('orders.ordered_at', range.from.toISOString())
      .lte('orders.ordered_at', range.to.toISOString())
      .limit(10000);
    const totals = new Map<string, number>();
    for (const it of items ?? []) totals.set(it.name ?? '—', (totals.get(it.name ?? '—') ?? 0) + (it.quantity ?? 1));
    topProducts = [...totals.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
  }

  const hasStores = (stores.data?.length ?? 0) > 0;
  const hasSales = current.paidCount > 0;
  const revenueEntries = Object.entries(current.revenueByCurrency);
  const prevRevenue = currency ? previous.revenueByCurrency[currency] ?? 0 : 0;
  const revDelta = currency ? deltaPercent(current.revenueByCurrency[currency] ?? 0, prevRevenue) : null;
  const salesDelta = deltaPercent(current.paidCount, previous.paidCount);
  const fmtDelta = (d: number | null) => (d === null ? t('noPrevious') : t('vsPrevious', { delta: `${d > 0 ? '+' : ''}${formatNumber(d, locale)} %` }));

  const qs = (r: string) => `/app?range=${r}`;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t('subtitle')}</p>
      </header>

      <div className="flex flex-wrap items-end gap-2" role="group" aria-label="Filtres">
        {FILTERS.map(([key, label]) => (
          <Link key={key} href={qs(key)} aria-current={range.key === key ? 'true' : undefined} className={`rounded-xl border px-3 py-2 text-sm ${range.key === key ? 'border-brand-900 bg-brand-900 text-white' : 'border-canvas-line bg-white hover:bg-canvas'}`}>
            {t(`filters.${label}`)}
          </Link>
        ))}
        <form method="get" action="" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="range" value="custom" />
          <label className="text-xs text-ink-muted">{t('filters.from')}
            <input type="date" name="from" required defaultValue={sp.from} className="input mt-1 block w-auto py-1.5" />
          </label>
          <label className="text-xs text-ink-muted">{t('filters.to')}
            <input type="date" name="to" required defaultValue={sp.to} className="input mt-1 block w-auto py-1.5" />
          </label>
          <button type="submit" className={`btn ${range.key === 'custom' ? 'bg-brand-900 text-white' : 'btn-ghost'}`}>{t('filters.apply')}</button>
        </form>
      </div>

      {!hasStores ? (
        <section className="card flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700"><Store className="h-6 w-6" aria-hidden /></span>
          <h2 className="mt-4 text-lg font-semibold">{t('empty.noStoreTitle')}</h2>
          <p className="mt-2 max-w-md text-sm text-ink-muted">{t('empty.noStoreBody')}</p>
          <Link href="/app/stores" className="btn-primary mt-6">{t('empty.noStoreCta')}</Link>
        </section>
      ) : (
        <>
          <section aria-label="KPI" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label={t('kpi.revenue')} hint={fmtDelta(revDelta)}>
              {revenueEntries.length === 0 ? '—' : revenueEntries.map(([c, v]) => <span key={c} className="block">{formatMoney(v, c, locale)}</span>)}
            </Kpi>
            <Kpi label={t('kpi.sales')} hint={fmtDelta(salesDelta)}>{formatNumber(current.paidCount, locale)}</Kpi>
            <Kpi label={t('kpi.pendingOrders')}>{formatNumber(current.pendingCount, locale)}</Kpi>
            <Kpi label={t('kpi.completedOrders')}>{formatNumber(current.completedCount, locale)}</Kpi>
            <Kpi label={t('kpi.products')}>{formatNumber(productsCount.count ?? 0, locale)}</Kpi>
            <Kpi label={t('kpi.customers')}>{formatNumber(customersCount.count ?? 0, locale)}</Kpi>
            <Kpi label={t('kpi.conversion')} hint={current.paymentSuccessRate === null ? t('kpi.conversionUnavailable') : t('kpi.conversionHint')}>
              {current.paymentSuccessRate === null ? '—' : `${formatNumber(Math.round(current.paymentSuccessRate * 1000) / 10, locale)} %`}
            </Kpi>
          </section>
          {revenueEntries.length > 1 && <p className="text-xs text-ink-muted">{t('currencyNote')}</p>}

          {!hasSales && (
            <section className="card px-6 py-8 text-center">
              <h2 className="font-semibold">{t('empty.noSalesTitle')}</h2>
              <p className="mt-1 text-sm text-ink-muted">{t('empty.noSalesBody')}</p>
            </section>
          )}

          <DashboardCharts
            series={series}
            currency={currency}
            currentTotals={{ sales: current.paidCount, revenue: currency ? current.revenueByCurrency[currency] ?? 0 : 0 }}
            previousTotals={{ sales: previous.paidCount, revenue: prevRevenue }}
            byStore={byStore}
            topProducts={topProducts}
            advanced={advanced}
          />
        </>
      )}
    </div>
  );
}

function Kpi({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <article className="card p-5">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-2 text-2xl font-semibold tracking-tight">{children}</p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </article>
  );
}
