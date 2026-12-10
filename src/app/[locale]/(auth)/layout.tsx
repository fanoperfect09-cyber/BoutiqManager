import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import LanguageSwitcher from '@/components/LanguageSwitcher';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('brand');
  return (
    <div className="flex min-h-screen flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <Link href="/" className="text-lg font-semibold tracking-tight text-brand-900">{t('name')}</Link>
        <LanguageSwitcher />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-md flex-1 items-start px-4 pb-16 pt-6 sm:items-center sm:pt-0">
        <div className="card w-full p-6 sm:p-8">{children}</div>
      </main>
    </div>
  );
}
