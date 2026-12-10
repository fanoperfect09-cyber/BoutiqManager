'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { SELECTABLE_CURRENCIES } from '@/lib/currency';

export const CURRENCY_COOKIE = 'bm_cur';

/** Choix manuel de la devise d'affichage (cookie 1 an). « auto » = détection par pays. */
export default function CurrencySelect({ value, autoCurrency }: { value: string; autoCurrency: string }) {
  const t = useTranslations('marketing.pricing');
  const router = useRouter();

  function onChange(next: string) {
    const maxAge = 60 * 60 * 24 * 365;
    document.cookie =
      next === 'auto'
        ? `${CURRENCY_COOKIE}=; path=/; max-age=0; samesite=lax`
        : `${CURRENCY_COOKIE}=${next}; path=/; max-age=${maxAge}; samesite=lax`;
    router.refresh();
  }

  return (
    <label className="inline-flex items-center gap-2 text-sm text-ink-soft">
      {t('selectCurrency')}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="input w-auto py-1.5">
        <option value="auto">{t('automaticCurrency', { currency: autoCurrency })}</option>
        {SELECTABLE_CURRENCIES.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </select>
    </label>
  );
}
