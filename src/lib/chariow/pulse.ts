import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Pulses Chariow (webhooks). Sources : https://chariow.dev/en/guides/pulses.md
 *                                      https://chariow.dev/en/guides/pulse-security.md
 *  - En-tête de signature : x-chariow-signature = "sha256=<hex>" (HMAC-SHA256 du CORPS BRUT)
 *  - Clé : secret du Pulse (whsec_...), propre à chaque Pulse
 *  - Idempotence : x-pulse-delivery-id (stable entre les relances d'une même livraison)
 *  - Événements documentés : successful.sale, abandoned.sale, failed.sale, license.*, affiliate.joined
 * Ce module est pur (aucune dépendance Next/Supabase) afin d'être testable seul.
 */

export const PULSE_HEADERS = {
  signature: 'x-chariow-signature',
  pulseId: 'x-pulse-id',
  deliveryId: 'x-pulse-delivery-id',
  event: 'x-pulse-event',
} as const;

/** Vérifie la signature sur le corps brut, en temps constant. Ne jamais re-sérialiser le JSON. */
export function verifyPulseSignature(rawBody: string | Buffer, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader || !secret) return false;
  const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Calcule une signature valide (utilisé par les tests et par l'outil de test local du README). */
export function signPulse(rawBody: string | Buffer, secret: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
}

export type PulseSale = {
  saleId: string | null;
  status: string | null;
  amount: number | null;
  currency: string | null;
  productId: string | null;
  productName: string | null;
  buyerEmail: string | null;
  buyerName: string | null;
};

type Json = Record<string, unknown>;
const obj = (v: unknown): Json | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : null);
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);

/** Un montant peut arriver en nombre, ou en objet { value, currency } selon l'endpoint : on accepte les deux. */
function parseAmount(v: unknown): { value: number | null; currency: string | null } {
  if (typeof v === 'number' && Number.isFinite(v)) return { value: v, currency: null };
  const o = obj(v);
  if (o) {
    const value = typeof o.value === 'number' ? o.value : typeof o.value === 'string' ? Number(o.value) : null;
    return { value: value !== null && Number.isFinite(value) ? value : null, currency: str(o.currency) };
  }
  return { value: null, currency: null };
}

/** Extrait les champs utiles d'un Pulse de vente (successful.sale / failed.sale / abandoned.sale). */
export function parseSalePulse(payload: unknown): PulseSale {
  const root = obj(payload) ?? {};
  const sale = obj(root.sale) ?? {};
  const product = obj(root.product) ?? {};
  const customer = obj(root.customer) ?? {};
  const amount = parseAmount(sale.amount);
  const email = str(customer.email);
  return {
    saleId: str(sale.id),
    status: str(sale.status),
    amount: amount.value,
    currency: amount.currency ?? str(obj(product.price)?.currency),
    productId: str(product.id),
    productName: str(product.name),
    buyerEmail: email ? email.trim().toLowerCase() : null,
    buyerName: str(customer.name),
  };
}

/** Statuts de vente Chariow qui confirment un paiement abouti (https://chariow.dev/en/guides/sales.md) */
export const PAID_SALE_STATUSES = ['completed', 'settled'] as const;
export const isPaidSaleStatus = (s: string | null) => !!s && (PAID_SALE_STATUSES as readonly string[]).includes(s);
