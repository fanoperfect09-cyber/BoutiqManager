import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { isPaidSaleStatus, parseSalePulse, signPulse, verifyPulseSignature } from '../src/lib/chariow/pulse.ts';

const SECRET = 'whsec_test_secret';
const BODY = JSON.stringify({
  event: 'successful.sale',
  sale: { id: 'sal_1', status: 'completed', amount: { value: 5.34, currency: 'EUR' } },
  product: { id: 'prd_r2bvxfio', name: 'BOUTIQMANAGER PRO' },
  customer: { id: 'cus_1', name: 'Ama K', email: '  Ama@Example.COM ' },
});

test('signature valide acceptée (format sha256=<hex> sur le corps brut)', () => {
  const header = 'sha256=' + createHmac('sha256', SECRET).update(BODY).digest('hex');
  assert.equal(verifyPulseSignature(BODY, header, SECRET), true);
  assert.equal(verifyPulseSignature(Buffer.from(BODY), header, SECRET), true);
});

test('signature absente, vide ou mauvaise refusée', () => {
  assert.equal(verifyPulseSignature(BODY, null, SECRET), false);
  assert.equal(verifyPulseSignature(BODY, '', SECRET), false);
  assert.equal(verifyPulseSignature(BODY, 'sha256=deadbeef', SECRET), false);
  assert.equal(verifyPulseSignature(BODY, signPulse(BODY, 'autre_secret'), SECRET), false);
});

test('corps modifié d’un octet => signature refusée', () => {
  const header = signPulse(BODY, SECRET);
  assert.equal(verifyPulseSignature(BODY.replace('5.34', '0.01'), header, SECRET), false);
});

test('re-sérialiser le JSON change la signature (on signe le corps brut)', () => {
  const raw = '{"a":"\\/path","b":1}';
  const header = signPulse(raw, SECRET);
  const reserialized = JSON.stringify(JSON.parse(raw));
  assert.notEqual(reserialized, raw);
  assert.equal(verifyPulseSignature(reserialized, header, SECRET), false);
  assert.equal(verifyPulseSignature(raw, header, SECRET), true);
});

test('secret vide refusé même avec en-tête cohérent', () => {
  assert.equal(verifyPulseSignature(BODY, signPulse(BODY, ''), ''), false);
});

test('parseSalePulse extrait montant objet, produit, email normalisé', () => {
  const p = parseSalePulse(JSON.parse(BODY));
  assert.equal(p.saleId, 'sal_1');
  assert.equal(p.productId, 'prd_r2bvxfio');
  assert.equal(p.amount, 5.34);
  assert.equal(p.currency, 'EUR');
  assert.equal(p.buyerEmail, 'ama@example.com');
});

test('parseSalePulse accepte un montant numérique et des champs manquants', () => {
  const p = parseSalePulse({ sale: { id: 's', amount: 12 }, product: {}, customer: {} });
  assert.equal(p.amount, 12);
  assert.equal(p.productId, null);
  assert.equal(p.buyerEmail, null);
  assert.deepEqual(parseSalePulse(null).saleId, null);
});

test('statuts de vente payés', () => {
  assert.equal(isPaidSaleStatus('completed'), true);
  assert.equal(isPaidSaleStatus('settled'), true);
  for (const s of ['initiated', 'awaiting_payment', 'failed', 'abandoned', null]) {
    assert.equal(isPaidSaleStatus(s as string | null), false);
  }
});
