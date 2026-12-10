import test from 'node:test';
import assert from 'node:assert/strict';
import { convertFromEur, currencyForCountry, detectCountry, FCFA_PEG, type FxRates } from '../src/lib/currency.ts';
import { PLANS } from '../src/lib/plans.ts';

const rates: FxRates = { base: 'EUR', rates: { USD: 1.1, GBP: 0.85 }, fetchedAt: '2026-12-10T00:00:00Z', stale: false };

test('Togo : 5,34 € => environ 3 500 FCFA ; 11,43 € => 7 500 FCFA (parité fixe, sans réseau)', () => {
  assert.equal(currencyForCountry('TG'), 'XOF');
  assert.equal(convertFromEur(PLANS.pro.priceEur, 'XOF', null).local, 3500);
  assert.equal(convertFromEur(PLANS.business.priceEur, 'XOF', null).local, 7500);
});

test('les prix en euros sont cohérents avec les prix FCFA de référence', () => {
  for (const plan of [PLANS.pro, PLANS.business]) {
    const eur = Math.round((plan.priceFcfaReference / FCFA_PEG) * 100) / 100;
    assert.equal(eur, plan.priceEur);
  }
});

test('pays de la zone euro : pas de conversion (pas de prix affiché deux fois)', () => {
  for (const c of ['NL', 'FR', 'DE', 'BE', 'IE']) {
    assert.equal(currencyForCountry(c), 'EUR');
    assert.equal(convertFromEur(5.34, currencyForCountry(c), rates).local, null);
  }
});

test('États-Unis et Royaume-Uni : équivalent indicatif à partir des taux', () => {
  assert.equal(currencyForCountry('US'), 'USD');
  assert.equal(currencyForCountry('GB'), 'GBP');
  assert.equal(convertFromEur(5.34, 'USD', rates).local, 5.87);
  assert.equal(convertFromEur(5.34, 'GBP', rates).local, 4.54);
});

test('taux indisponible : aucune valeur inventée, euro seul', () => {
  assert.equal(convertFromEur(5.34, 'USD', null).local, null);
  assert.equal(convertFromEur(5.34, 'NGN', rates).local, null); // devise absente des taux
});

test('taux périmé : conversion marquée stale', () => {
  const r = convertFromEur(5.34, 'USD', { ...rates, stale: true });
  assert.equal(r.stale, true);
  assert.equal(r.local, 5.87);
});

test('pays inconnu ou absent => EUR', () => {
  assert.equal(currencyForCountry(null), 'EUR');
  assert.equal(currencyForCountry('ZZ'), 'EUR');
});

test('détection du pays sans géolocalisation GPS : en-têtes puis Accept-Language', () => {
  assert.equal(detectCountry(new Headers({ 'x-vercel-ip-country': 'tg' })), 'TG');
  assert.equal(detectCountry(new Headers({ 'cf-ipcountry': 'GH' })), 'GH');
  assert.equal(detectCountry(new Headers({ 'accept-language': 'fr-FR,fr;q=0.9' })), 'FR');
  assert.equal(detectCountry(new Headers({ 'x-vercel-ip-country': 'XX' })), null);
  assert.equal(detectCountry(new Headers()), null);
});
