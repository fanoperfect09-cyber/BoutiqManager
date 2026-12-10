'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { usePathname, useRouter } from '@/i18n/navigation';
import { routing, type Locale } from '@/i18n/routing';
import { createClient } from '@/lib/supabase/browser';

/**
 * Change la langue en gardant la même page : seul le préfixe d'URL change, donc le travail en cours
 * (état serveur, brouillons enregistrés) est conservé. Si l'utilisateur est connecté, la langue est
 * aussi enregistrée dans son profil pour les prochaines connexions.
 */
export default function LanguageSwitcher({ className = '' }: { className?: string }) {
  const locale = useLocale();
  const t = useTranslations('common');
  const pathname = usePathname();
  const router = useRouter();
  const search = useSearchParams();

  async function change(next: Locale) {
    if (next === locale) return;
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (data.user) await supabase.from('profiles').update({ locale: next }).eq('id', data.user.id);
    } catch {
      /* la préférence en base est facultative : le cookie NEXT_LOCALE suffit */
    }
    const qs = search.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { locale: next });
  }

  return (
    <div role="group" aria-label={t('language')} className={`inline-flex rounded-xl border border-canvas-line bg-white p-0.5 text-xs font-medium ${className}`}>
      {routing.locales.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => change(l)}
          aria-pressed={l === locale}
          className={`rounded-lg px-2.5 py-1.5 uppercase transition-colors ${l === locale ? 'bg-brand-900 text-white' : 'text-ink-soft hover:bg-canvas'}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
