import 'server-only';
import { cookies, headers } from 'next/headers';
import { currencyForCountry, detectCountry, SELECTABLE_CURRENCIES } from '@/lib/currency';

/**
 * Devise d'affichage : choix manuel (cookie bm_cur) > préférence du profil > pays détecté (en-têtes, sans GPS) > EUR.
 * Le résultat n'affecte QUE l'équivalent indicatif ; le montant facturé reste en euros.
 */
export async function resolveDisplayCurrency(profileCurrency?: string | null) {
  const h = await headers();
  const c = await cookies();
  const country = detectCountry(h);
  const auto = currencyForCountry(country);
  const manual = c.get('bm_cur')?.value?.toUpperCase();
  const valid = (v?: string | null): v is string => !!v && (SELECTABLE_CURRENCIES as readonly string[]).includes(v);

  if (valid(manual)) return { currency: manual, auto, manual: true, country };
  if (valid(profileCurrency) && profileCurrency !== 'EUR') return { currency: profileCurrency, auto, manual: true, country };
  return { currency: auto, auto, manual: false, country };
}
