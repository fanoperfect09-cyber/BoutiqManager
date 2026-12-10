import test from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MS, computeNextPeriod, effectivePlan, graceEnd } from '../src/lib/billing/period.ts';

const NOW = new Date('2026-12-10T12:00:00Z');
const days = (n: number) => new Date(NOW.getTime() + n * DAY_MS);

test('première souscription : période de 30 jours à partir de maintenant', () => {
  const p = computeNextPeriod({ now: NOW, currentPeriodEnd: null, samePlan: false, periodDays: 30 });
  assert.equal(p.start.getTime(), NOW.getTime());
  assert.equal(p.end.getTime(), days(30).getTime());
});

test('renouvellement en avance : on prolonge depuis la fin de période (aucun jour perdu)', () => {
  const p = computeNextPeriod({ now: NOW, currentPeriodEnd: days(5), samePlan: true, periodDays: 30 });
  assert.equal(p.start.getTime(), days(5).getTime());
  assert.equal(p.end.getTime(), days(35).getTime());
});

test('renouvellement en retard : on repart de maintenant', () => {
  const p = computeNextPeriod({ now: NOW, currentPeriodEnd: days(-3), samePlan: true, periodDays: 30 });
  assert.equal(p.start.getTime(), NOW.getTime());
});

test('changement de plan : on repart de maintenant, sans empiler', () => {
  const p = computeNextPeriod({ now: NOW, currentPeriodEnd: days(10), samePlan: false, periodDays: 30 });
  assert.equal(p.start.getTime(), NOW.getTime());
  assert.equal(p.end.getTime(), days(30).getTime());
});

test('grâce de 7 jours', () => {
  assert.equal(graceEnd(NOW, 7).getTime(), days(7).getTime());
});

test('plan effectif : actif', () => {
  assert.equal(effectivePlan({ plan: 'pro', status: 'active', currentPeriodEnd: days(10), graceEndsAt: null }, NOW), 'pro');
  assert.equal(effectivePlan({ plan: 'pro', status: 'active', currentPeriodEnd: days(-0.5), graceEndsAt: null }, NOW), 'pro'); // tolérance 1 jour
  assert.equal(effectivePlan({ plan: 'pro', status: 'active', currentPeriodEnd: days(-2), graceEndsAt: null }, NOW), 'starter');
});

test('plan effectif : annulé = avantages conservés jusqu’à la fin de la période payée', () => {
  assert.equal(effectivePlan({ plan: 'business', status: 'cancelled', currentPeriodEnd: days(12), graceEndsAt: null }, NOW), 'business');
  assert.equal(effectivePlan({ plan: 'business', status: 'cancelled', currentPeriodEnd: days(-1), graceEndsAt: null }, NOW), 'starter');
});

test('plan effectif : paiement échoué = plan conservé pendant la grâce, puis Starter', () => {
  assert.equal(effectivePlan({ plan: 'pro', status: 'past_due', currentPeriodEnd: days(-1), graceEndsAt: days(6) }, NOW), 'pro');
  assert.equal(effectivePlan({ plan: 'pro', status: 'past_due', currentPeriodEnd: days(-9), graceEndsAt: days(-2) }, NOW), 'starter');
});

test('plan effectif : pending, expired, suspended, starter => Starter', () => {
  for (const status of ['pending', 'expired', 'suspended', 'starter'] as const) {
    assert.equal(effectivePlan({ plan: 'business', status, currentPeriodEnd: days(20), graceEndsAt: days(20) }, NOW), 'starter');
  }
});
