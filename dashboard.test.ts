import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSeries, deltaPercent, primaryCurrency, resolveRange, salesByStore, summarize, type OrderRow } from '../src/lib/dashboard.ts';

const NOW = new Date('2026-12-10T15:00:00Z');
const row = (o: Partial<OrderRow>): OrderRow => ({
  store_id: 's1', amount: 10, currency: 'EUR', payment_status: 'paid', delivery_status: 'delivered', ordered_at: '2026-12-09T10:00:00Z', ...o,
});

test('périodes : 7 jours = 7 jours civils complets terminant aujourd’hui (UTC)', () => {
  const r = resolveRange('7', undefined, undefined, NOW);
  assert.equal(r.from.toISOString(), '2026-12-04T00:00:00.000Z');
  assert.equal(r.to.toISOString(), '2026-12-10T23:59:59.999Z');
  assert.equal(r.prevTo.toISOString(), '2026-12-03T23:59:59.999Z');
  assert.equal(r.prevFrom.toISOString(), '2026-11-27T00:00:00.000Z');
});

test('périodes : aujourd’hui, 30, 90, cette année', () => {
  assert.equal(resolveRange('today', undefined, undefined, NOW).from.toISOString(), '2026-12-10T00:00:00.000Z');
  assert.equal(resolveRange('30', undefined, undefined, NOW).from.toISOString(), '2026-11-11T00:00:00.000Z');
  assert.equal(resolveRange('90', undefined, undefined, NOW).from.toISOString(), '2026-09-12T00:00:00.000Z');
  assert.equal(resolveRange('year', undefined, undefined, NOW).from.toISOString(), '2026-01-01T00:00:00.000Z');
});

test('période personnalisée valide ; dates invalides ou inversées => retour à 30 jours', () => {
  const ok = resolveRange('custom', '2026-11-01', '2026-11-30', NOW);
  assert.equal(ok.key, 'custom');
  assert.equal(ok.to.toISOString(), '2026-11-30T23:59:59.999Z');
  assert.equal(resolveRange('custom', '2026-11-30', '2026-11-01', NOW).key, '30');
  assert.equal(resolveRange('custom', 'abc', 'def', NOW).key, '30');
  assert.equal(resolveRange('n’importe quoi', undefined, undefined, NOW).key, '30');
});

test('synthèse : ne compte que la période, par devise, sans conversion', () => {
  const r = resolveRange('30', undefined, undefined, NOW);
  const orders = [
    row({ amount: 10 }),
    row({ amount: 5.5 }),
    row({ amount: 7000, currency: 'XOF' }),
    row({ payment_status: 'pending' }),
    row({ ordered_at: '2026-01-01T00:00:00Z' }), // hors période
  ];
  const s = summarize(orders, r.from, r.to);
  assert.equal(s.paidCount, 3);
  assert.equal(s.pendingCount, 1);
  assert.deepEqual(s.revenueByCurrency, { EUR: 15.5, XOF: 7000 });
});

test('commande terminée = payée et livraison non « pending »', () => {
  const r = resolveRange('30', undefined, undefined, NOW);
  const s = summarize([row({}), row({ delivery_status: 'pending' }), row({ delivery_status: null }), row({ delivery_status: 'not_applicable' })], r.from, r.to);
  assert.equal(s.paidCount, 4);
  assert.equal(s.completedCount, 3);
});

test('taux de réussite du paiement : indisponible sans tentative non aboutie, sinon payées / tentatives', () => {
  const r = resolveRange('30', undefined, undefined, NOW);
  assert.equal(summarize([row({}), row({})], r.from, r.to).paymentSuccessRate, null);
  const s = summarize([row({}), row({}), row({ payment_status: 'failed' }), row({ payment_status: 'abandoned' })], r.from, r.to);
  assert.equal(s.paymentSuccessRate, 0.5);
});

test('remboursées et statut inconnu exclus des ventes et du chiffre d’affaires', () => {
  const r = resolveRange('30', undefined, undefined, NOW);
  const s = summarize([row({ payment_status: 'refunded' }), row({ payment_status: null })], r.from, r.to);
  assert.equal(s.paidCount, 0);
  assert.deepEqual(s.revenueByCurrency, {});
});

test('aucune donnée : zéros et séries à zéro, jamais de chiffres inventés', () => {
  const r = resolveRange('7', undefined, undefined, NOW);
  const s = summarize([], r.from, r.to);
  assert.equal(s.paidCount, 0);
  assert.equal(primaryCurrency(s.revenueByCurrency), null);
  const series = buildSeries([], r.from, r.to, null);
  assert.equal(series.length, 7);
  assert.ok(series.every((p) => p.sales === 0 && p.revenue === 0));
});

test('série journalière : tous les jours présents, ventes et CA de la devise principale', () => {
  const r = resolveRange('7', undefined, undefined, NOW);
  const series = buildSeries([row({ amount: 10 }), row({ amount: 20 }), row({ amount: 999, currency: 'USD' })], r.from, r.to, 'EUR');
  const d = series.find((p) => p.label === '2026-12-09')!;
  assert.equal(d.sales, 3);
  assert.equal(d.revenue, 30); // USD exclu du CA en EUR
});

test('série mensuelle au-delà de 92 jours', () => {
  const r = resolveRange('year', undefined, undefined, NOW);
  const series = buildSeries([row({ ordered_at: '2026-03-15T00:00:00Z' })], r.from, r.to, 'EUR');
  assert.equal(series.length, 12);
  assert.equal(series.find((p) => p.label === '2026-03')!.sales, 1);
});

test('répartition par boutique et devise principale', () => {
  const r = resolveRange('30', undefined, undefined, NOW);
  assert.deepEqual(salesByStore([row({}), row({}), row({ store_id: 's2' })], r.from, r.to), { s1: 2, s2: 1 });
  assert.equal(primaryCurrency({ EUR: 10, XOF: 5000 }), 'XOF');
});

test('variation : null si période précédente vide', () => {
  assert.equal(deltaPercent(10, 0), null);
  assert.equal(deltaPercent(15, 10), 50);
  assert.equal(deltaPercent(5, 10), -50);
});
