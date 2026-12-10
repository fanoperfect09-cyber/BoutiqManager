import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import AuthForm from '@/components/auth/AuthForm';

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <Suspense fallback={<div className="skeleton h-64 w-full" />}>
      <AuthForm mode="forgot" />
    </Suspense>
  );
}
