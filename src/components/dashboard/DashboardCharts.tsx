'use client';

import { useTranslations } from 'next-intl';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const BRAND = '#5b5bd6';
const ACCENT = '#c8a24a';
const MUTED = '#b9b7ae';
const PIE = ['#5b5bd6', '#c8a24a', '#1f9d6b', '#c2410c', '#6b6b80', '#3b37a3'];

type Point = { label: string; sales: number; revenue: number };

function Card({ title, children, empty, emptyText }: { title: string; children: React.ReactNode; empty?: boolean; emptyText: string }) {
  return (
    <section className="card p-5" aria-label={title}>
      <h3 className="text-sm font-semibold">{title}</h3>
      <div className="mt-4 h-64">
        {empty ? <p className="flex h-full items-center justify-center text-sm text-ink-muted">{emptyText}</p> : children}
      </div>
    </section>
  );
}

export default function DashboardCharts({
  series, currency, currentTotals, previousTotals, byStore, topProducts, advanced,
}: {
  series: Point[];
  currency: string | null;
  currentTotals: { sales: number; revenue: number };
  previousTotals: { sales: number; revenue: number };
  byStore: { name: string; value: number }[];
  topProducts: { name: string; value: number }[];
  advanced: boolean;
}) {
  const t = useTranslations('dashboard.charts');
  const td = useTranslations('dashboard');
  const noData = t('noData');
  const hasSales = series.some((p) => p.sales > 0);
  const tick = { fontSize: 11, fill: '#6b6b80' };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title={t('salesOverTime')} empty={!hasSales} emptyText={noData}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={series} margin={{ left: -16, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8e6e0" />
            <XAxis dataKey="label" tick={tick} tickLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
            <Tooltip />
            <Bar dataKey="sales" name={t('sales')} fill={BRAND} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title={`${t('revenueOverTime')}${currency ? ` (${currency})` : ''}`} empty={!hasSales || !currency} emptyText={noData}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ left: -8, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8e6e0" />
            <XAxis dataKey="label" tick={tick} tickLine={false} minTickGap={24} />
            <YAxis tick={tick} tickLine={false} axisLine={false} />
            <Tooltip />
            <Line type="monotone" dataKey="revenue" name={t('revenue')} stroke={ACCENT} strokeWidth={2.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </Card>

      {advanced ? (
        <>
          <Card title={t('periodComparison')} empty={currentTotals.sales === 0 && previousTotals.sales === 0} emptyText={noData}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[
                  { name: t('sales'), current: currentTotals.sales, previous: previousTotals.sales },
                  { name: `${t('revenue')}${currency ? ` (${currency})` : ''}`, current: currentTotals.revenue, previous: previousTotals.revenue },
                ]}
                margin={{ left: -8, right: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8e6e0" />
                <XAxis dataKey="name" tick={tick} tickLine={false} />
                <YAxis tick={tick} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend />
                <Bar dataKey="current" name={t('current')} fill={BRAND} radius={[4, 4, 0, 0]} />
                <Bar dataKey="previous" name={t('previous')} fill={MUTED} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          <Card title={t('salesByStore')} empty={byStore.length === 0} emptyText={noData}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={byStore} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                  {byStore.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          <div className="lg:col-span-2">
            <Card title={t('topProducts')} empty={topProducts.length === 0} emptyText={noData}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts} layout="vertical" margin={{ left: 24, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e8e6e0" />
                  <XAxis type="number" allowDecimals={false} tick={tick} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={140} tick={tick} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="value" name={t('sales')} fill={BRAND} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>
        </>
      ) : (
        <div className="card p-6 lg:col-span-2">
          <h3 className="font-semibold">{td('advancedLocked.title')}</h3>
          <p className="mt-1 text-sm text-ink-muted">{td('advancedLocked.body')}</p>
        </div>
      )}
    </div>
  );
}
