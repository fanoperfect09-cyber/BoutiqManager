import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PLANS, planFromChariowProductId, chariowPaymentUrl, chariowProductId, planHasFeature } from '../src/lib/plans.ts';

test('limites du cahier des charges (section 18)', () => {
  assert.deepEqual(
    [PLANS.starter.limits.stores, PLANS.pro.limits.stores, PLANS.business.limits.stores],
    [1, 2, 5],
  );
  assert.deepEqual(
    [PLANS.starter.limits.products, PLANS.pro.limits.products, PLANS.business.limits.products],
    [5, 100, 500],
  );
  assert.deepEqual(
    [PLANS.starter.limits.pdfExportsPerMonth, PLANS.pro.limits.pdfExportsPerMonth, PLANS.business.limits.pdfExportsPerMonth],
    [2, 20, 100],
  );
  assert.equal(PLANS.starter.limits.ordersViewedPerMonth, 100);
  assert.equal(PLANS.starter.limits.aiCreditsPerMonth, 0);
  assert.equal(PLANS.pro.priceEur, 5.34);
  assert.equal(PLANS.business.priceEur, 11.43);
  assert.equal(PLANS.pro.recommended, true);
});

test('les liens de paiement PRO et BUSINESS ne sont pas inversés', () => {
  assert.equal(chariowPaymentUrl('pro'), 'https://ttzibtgw.mychariow.online/prd_r2bvxfio');
  assert.equal(chariowPaymentUrl('business'), 'https://ttzibtgw.mychariow.online/prd_jc2ebfpa');
  assert.equal(planFromChariowProductId('prd_r2bvxfio'), 'pro');
  assert.equal(planFromChariowProductId('prd_jc2ebfpa'), 'business');
  assert.equal(planFromChariowProductId('prd_autre'), null);
  assert.equal(planFromChariowProductId(null), null);
  assert.notEqual(chariowProductId('pro'), chariowProductId('business'));
});

test('fonctionnalités par plan', () => {
  assert.equal(planHasFeature('starter', 'ai'), false);
  assert.equal(planHasFeature('pro', 'team'), false);
  assert.equal(planHasFeature('business', 'team'), true);
  assert.equal(planHasFeature('pro', 'automations_advanced'), false);
  assert.equal(planHasFeature('business', 'automations_advanced'), true);
});

test('cohérence TypeScript <-> SQL : mêmes limites dans plan_limit()', () => {
  const sql = readFileSync(new URL('../supabase/migrations/0002_functions.sql', import.meta.url), 'utf8');
  const expect = (metric: string, values: [number, number, number]) => {
    const block = sql.split(`when '${metric}'`)[1]?.split('\n')[0] ?? '';
    const nums = [...block.matchAll(/\b(\d+)\b/g)].map((m) => Number(m[1]));
    for (const v of values) assert.ok(nums.includes(v), `${metric}: ${v} absent du SQL (${block.trim()})`);
  };
  expect('stores', [1, 2, 5]);
  expect('products', [5, 100, 500]);
  expect('pdf_exports', [2, 20, 100]);
  expect('orders_viewed', [100, 100, 100]);
});
