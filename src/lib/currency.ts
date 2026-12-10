/**
 * Affichage multidevise : le prix contractuel est TOUJOURS en euros ; la conversion est indicative.
 * - XOF et XAF (FCFA) sont arrimés à l'euro à parité fixe (655,957) : conversion exacte, sans appel réseau.
 * - Autres devises : taux du jour (open.er-api.com), mis en cache en base 24 h.
 * - Si le service est indisponible : dernier taux en cache (marqué « périmé »), sinon aucune conversion (euro seul).
 *   Aucun taux inventé n'est jamais affiché.
 */

export const FCFA_PEG = 655.957; // 1 EUR = 655,957 XOF/XAF (parité fixe)

export const FX_ATTRIBUTION = { label: 'Rates By Exchange Rate API', href: 'https://www.exchangerate-api.com' } as const;

const EURO_COUNTRIES = new Set([
  'AT', 'BE', 'HR', 'CY', 'EE', 'FI', 'FR', 'DE', 'GR', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PT', 'SK', 'SI', 'ES',
  'AD', 'MC', 'SM', 'VA', 'ME', 'XK',
]);

/** Pays -> devise locale (liste ciblée : Afrique + principaux marchés). Inconnu => EUR (pas de conversion). */
const COUNTRY_CURRENCY: Record<string, string> = {
  // Zone FCFA UEMOA (XOF)
  TG: 'XOF', BJ: 'XOF', BF: 'XOF', CI: 'XOF', ML: 'XOF', NE: 'XOF', SN: 'XOF', GW: 'XOF',
  // Zone FCFA CEMAC (XAF)
  CM: 'XAF', GA: 'XAF', CG: 'XAF', TD: 'XAF', CF: 'XAF', GQ: 'XAF',
  // Afrique
  NG: 'NGN', GH: 'GHS', KE: 'KES', ZA: 'ZAR', MA: 'MAD', DZ: 'DZD', TN: 'TND', EG: 'EGP', UG: 'UGX', TZ: 'TZS',
  RW: 'RWF', ET: 'ETB', CD: 'CDF', GN: 'GNF', MG: 'MGA', MU: 'MUR', ZM: 'ZMW', BW: 'BWP', NA: 'NAD', AO: 'AOA',
  // Reste du monde
  US: 'USD', GB: 'GBP', CA: 'CAD', CH: 'CHF', AU: 'AUD', AE: 'AED', IN: 'INR', BR: 'BRL', JP: 'JPY', CN: 'CNY',
  TR: 'TRY', SA: 'SAR', MX: 'MXN', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN',
};

export function currencyForCountry(country: string | null | undefined): string {
  if (!country) return 'EUR';
  const c = country.toUpperCase();
  if (EURO_COUNTRIES.has(c)) return 'EUR';
  return COUNTRY_CURRENCY[c] ?? 'EUR';
}

/**
 * Pays du visiteur sans demander la géolocalisation : en-têtes posés par l'hébergeur
 * (Vercel : x-vercel-ip-country ; Cloudflare : cf-ipcountry), sinon région de Accept-Language.
 */
export function detectCountry(headers: Headers): string | null {
  const fromHost = headers.get('x-vercel-ip-country') || headers.get('cf-ipcountry');
  if (fromHost && /^[A-Za-z]{2}$/.test(fromHost) && fromHost.toUpperCase() !== 'XX') return fromHost.toUpperCase();
  const accept = headers.get('accept-language') || '';
  const m = accept.match(/[a-z]{2,3}-([A-Z]{2})/);
  return m ? m[1] : null;
}

export type FxRates = { base: 'EUR'; rates: Record<string, number>; fetchedAt: string; stale: boolean };

export type ConvertedPrice = {
  eur: number;
  currency: string;
  /** null = pas de conversion à afficher (même devise ou taux indisponible) */
  local: number | null;
  /** true si le taux provient d'un cache périmé */
  stale: boolean;
  /** true si l'arrondi « prix psychologique » FCFA a été appliqué */
  approximate: true;
};

function roundLocal(value: number, currency: string): number {
  if (currency === 'XOF' || currency === 'XAF') return Math.round(value / 50) * 50; // 3 500 FCFA, 7 500 FCFA
  if (['JPY', 'KRW', 'UGX', 'RWF', 'GNF', 'TZS', 'NGN', 'CDF', 'MGA'].includes(currency)) return Math.round(value);
  return Math.round(value * 100) / 100;
}

/** Conversion indicative d'un montant en euros. `rates` peut être null (service indisponible). */
export function convertFromEur(eur: number, currency: string, rates: FxRates | null): ConvertedPrice {
  const cur = currency.toUpperCase();
  if (cur === 'EUR') return { eur, currency: 'EUR', local: null, stale: false, approximate: true };
  if (cur === 'XOF' || cur === 'XAF') {
    return { eur, currency: cur, local: roundLocal(eur * FCFA_PEG, cur), stale: false, approximate: true };
  }
  const rate = rates?.rates?.[cur];
  if (!rate || !Number.isFinite(rate)) return { eur, currency: cur, local: null, stale: false, approximate: true };
  return { eur, currency: cur, local: roundLocal(eur * rate, cur), stale: rates!.stale, approximate: true };
}

export function formatMoney(amount: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
      style: 'currency',
      currency,
      maximumFractionDigits: ['XOF', 'XAF', 'JPY'].includes(currency) ? 0 : 2,
    }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

export const SELECTABLE_CURRENCIES = [
  'EUR', 'XOF', 'XAF', 'USD', 'GBP', 'CAD', 'CHF', 'NGN', 'GHS', 'KES', 'ZAR', 'MAD', 'DZD', 'TND', 'EGP', 'AED',
] as const;
