import { Suspense } from 'react';
import { setRequestLocale } from 'next-intl/server';
import AuthForm from '@/components/auth/AuthForm';
import { createClient } from '@/lib/supabase/server';
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return (
    <Suspense fallback={<div className="skeleton h-64 w-full" />}>
      <AuthForm mode="reset" hasResetSession={!!data.user} />
    </Suspense>
  );
}
