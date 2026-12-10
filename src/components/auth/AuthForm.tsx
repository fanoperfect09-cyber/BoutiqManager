'use client';

import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link, useRouter } from '@/i18n/navigation';
import { createClient } from '@/lib/supabase/browser';
import { forgotSchema, loginSchema, resetSchema, safeNext, signupSchema } from '@/lib/validation';

type Mode = 'login' | 'signup' | 'forgot' | 'reset';
type FieldErrors = Record<string, string>;

function mapAuthError(err: { code?: string; message?: string; status?: number }): string {
  switch (err.code) {
    case 'invalid_credentials':
      return 'invalid_credentials';
    case 'email_not_confirmed':
      return 'email_not_confirmed';
    case 'user_already_exists':
    case 'email_exists':
      return 'user_already_exists';
    case 'weak_password':
      return 'weak_password';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'rate_limited';
    default:
      return err.status === 429 ? 'rate_limited' : 'generic';
  }
}

export default function AuthForm({ mode, hasResetSession = true }: { mode: Mode; hasResetSession?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(params.get('error') === 'invalid_link' ? 'invalid_link' : null);
  const [done, setDone] = useState<null | 'check_email' | 'sent' | 'updated'>(null);
  const [sentTo, setSentTo] = useState('');
  const [accepted, setAccepted] = useState(false);

  const fieldMsg = (code?: string) => {
    if (!code) return undefined;
    if (code === 'passwords_mismatch') return t('auth.errors.passwords_mismatch');
    if (code === 'minLength') return t('validation.minLength', { count: 8 });
    if (code === 'maxLength') return t('validation.maxLength', { count: 128 });
    return t(`validation.${code}`);
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrors({});
    setFormError(null);
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;

    const schema = { login: loginSchema, signup: signupSchema, forgot: forgotSchema, reset: resetSchema }[mode];
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const fe: FieldErrors = {};
      for (const issue of parsed.error.issues) fe[String(issue.path[0])] ??= issue.message;
      setErrors(fe);
      return;
    }
    if (mode === 'signup' && !accepted) {
      setFormError('terms_required');
      return;
    }

    setBusy(true);
    const supabase = createClient();
    const origin = window.location.origin;
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: data.email.trim(), password: data.password });
        if (error) return setFormError(mapAuthError(error));
        const next = safeNext(params.get('next'));
        // Après connexion, la langue enregistrée dans le profil prime sur celle de l'URL
        const { data: userRes } = await supabase.auth.getUser();
        const { data: profile } = userRes.user
          ? await supabase.from('profiles').select('locale').eq('id', userRes.user.id).single()
          : { data: null };
        const target = profile?.locale && profile.locale !== locale ? profile.locale : locale;
        if (next) window.location.assign(next);
        else window.location.assign(`/${target}/app`);
        return;
      }

      if (mode === 'signup') {
        const { data: res, error } = await supabase.auth.signUp({
          email: data.email.trim(),
          password: data.password,
          options: {
            data: { full_name: data.fullName.trim(), locale },
            emailRedirectTo: `${origin}/auth/callback?locale=${locale}`,
          },
        });
        if (error) return setFormError(mapAuthError(error));
        if (res.session) return router.replace('/app'); // confirmation d'email désactivée côté Supabase
        setSentTo(data.email.trim());
        return setDone('check_email');
      }

      if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(data.email.trim(), {
          redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(`/${locale}/reset-password`)}&locale=${locale}`,
        });
        if (error && error.status === 429) return setFormError('rate_limited');
        // Réponse volontairement identique que le compte existe ou non (pas d'énumération de comptes)
        return setDone('sent');
      }

      if (mode === 'reset') {
        const { error } = await supabase.auth.updateUser({ password: data.password });
        if (error) return setFormError(mapAuthError(error));
        setDone('updated');
        setTimeout(() => router.replace('/app'), 1200);
      }
    } catch {
      setFormError('generic');
    } finally {
      setBusy(false);
    }
  }

  const base = mode === 'reset' ? 'auth.reset' : `auth.${mode}`;

  if (done === 'check_email') {
    return (
      <div role="status" className="space-y-2">
        <h1 className="text-2xl font-semibold">{t('auth.signup.checkEmailTitle')}</h1>
        <p className="text-ink-muted">{t('auth.signup.checkEmailBody', { email: sentTo })}</p>
      </div>
    );
  }
  if (done === 'sent') {
    return (
      <div role="status" className="space-y-4">
        <h1 className="text-2xl font-semibold">{t('auth.forgot.title')}</h1>
        <p className="text-ink-muted">{t('auth.forgot.sent')}</p>
        <Link href="/login" className="btn-ghost">{t('auth.forgot.backToLogin')}</Link>
      </div>
    );
  }
  if (done === 'updated') {
    return <p role="status" className="rounded-xl bg-brand-50 p-4 text-brand-900">{t('auth.reset.done')}</p>;
  }
  if (mode === 'reset' && !hasResetSession) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">{t('auth.reset.title')}</h1>
        <p role="alert" className="text-danger">{t('auth.reset.invalidLink')}</p>
        <Link href="/forgot-password" className="btn-primary">{t('auth.forgot.submit')}</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={busy}>
      <div>
        <h1 className="text-2xl font-semibold">{t(`${base}.title`)}</h1>
        <p className="mt-1 text-sm text-ink-muted">{t(`${base}.subtitle`)}</p>
      </div>

      {formError && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">
          {formError === 'invalid_link' ? t('auth.reset.invalidLink') : t(`auth.errors.${formError}`)}
        </p>
      )}

      {mode === 'signup' && (
        <div>
          <label htmlFor="fullName" className="label">{t('common.fullName')}</label>
          <input id="fullName" name="fullName" autoComplete="name" className="input" aria-invalid={!!errors.fullName} />
          {errors.fullName && <p className="field-error">{fieldMsg(errors.fullName)}</p>}
        </div>
      )}

      {mode !== 'reset' && (
        <div>
          <label htmlFor="email" className="label">{t('common.email')}</label>
          <input id="email" name="email" type="email" autoComplete="email" className="input" aria-invalid={!!errors.email} />
          {errors.email && <p className="field-error">{fieldMsg(errors.email)}</p>}
        </div>
      )}

      {mode !== 'forgot' && (
        <div>
          <label htmlFor="password" className="label">{mode === 'reset' ? t('auth.reset.newPassword') : t('common.password')}</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            className="input"
            aria-invalid={!!errors.password}
          />
          {mode === 'signup' && !errors.password && <p className="mt-1 text-xs text-ink-muted">{t('auth.signup.passwordHint')}</p>}
          {errors.password && <p className="field-error">{fieldMsg(errors.password)}</p>}
        </div>
      )}

      {mode === 'reset' && (
        <div>
          <label htmlFor="confirm" className="label">{t('auth.reset.confirmPassword')}</label>
          <input id="confirm" name="confirm" type="password" autoComplete="new-password" className="input" aria-invalid={!!errors.confirm} />
          {errors.confirm && <p className="field-error">{fieldMsg(errors.confirm)}</p>}
        </div>
      )}

      {mode === 'signup' && (
        <label className="flex items-start gap-2 text-sm text-ink-soft">
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-1 h-4 w-4 rounded border-canvas-line" />
          <span>
            {t.rich('auth.signup.acceptTerms', {
              terms: (c) => <Link href="/legal/terms" className="underline" target="_blank">{c}</Link>,
              privacy: (c) => <Link href="/legal/privacy" className="underline" target="_blank">{c}</Link>,
            })}
          </span>
        </label>
      )}

      <button type="submit" disabled={busy} className="btn-primary w-full">
        {busy ? t(mode === 'login' ? 'auth.login.submitting' : mode === 'signup' ? 'auth.signup.submitting' : 'common.saving') : t(`${base}.submit`)}
      </button>

      {mode === 'login' && (
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:justify-between">
          <Link href="/forgot-password" className="text-brand-600 hover:underline">{t('auth.login.forgot')}</Link>
          <span className="text-ink-muted">
            {t('auth.login.noAccount')}{' '}
            <Link href="/signup" className="font-medium text-brand-600 hover:underline">{t('auth.login.createAccount')}</Link>
          </span>
        </div>
      )}
      {mode === 'signup' && (
        <p className="text-sm text-ink-muted">
          {t('auth.signup.haveAccount')}{' '}
          <Link href="/login" className="font-medium text-brand-600 hover:underline">{t('auth.signup.signIn')}</Link>
        </p>
      )}
      {mode === 'forgot' && (
        <Link href="/login" className="text-sm text-brand-600 hover:underline">{t('auth.forgot.backToLogin')}</Link>
      )}
    </form>
  );
}
