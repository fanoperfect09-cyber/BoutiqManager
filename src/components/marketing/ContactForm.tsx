'use client';

import { useState, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { z } from 'zod';

const schema = z.object({
  name: z.string().trim().min(1, 'required').max(100, 'maxLength'),
  email: z.string().trim().min(1, 'required').email('email'),
  subject: z.string().trim().max(150, 'maxLength').optional(),
  message: z.string().trim().min(5, 'minLength').max(5000, 'maxLength'),
});

export default function ContactForm({ defaultEmail = '', defaultName = '' }: { defaultEmail?: string; defaultName?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const msg = (code?: string) => (code === 'minLength' ? t('validation.minLength', { count: 5 }) : code === 'maxLength' ? t('validation.maxLength', { count: 5000 }) : code ? t(`validation.${code}`) : undefined);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setErrors({});
    const fd = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const parsed = schema.safeParse(fd);
    if (!parsed.success) {
      const fe: Record<string, string> = {};
      for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
      return setErrors(fe);
    }
    setBusy(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parsed.data, locale, website: fd.website ?? '' }),
      });
      if (res.status === 429) return setError(t('errors.RATE_LIMITED'));
      if (!res.ok) return setError(t('marketing.contact.error'));
      setSent(true);
    } catch {
      setError(t('errors.NETWORK'));
    } finally {
      setBusy(false);
    }
  }

  if (sent) return <p role="status" className="rounded-xl bg-brand-50 p-4 text-brand-900">{t('marketing.contact.sent')}</p>;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={busy}>
      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-3.5 py-2.5 text-sm text-danger">{error}</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="c-name" className="label">{t('marketing.contact.name')}</label>
          <input id="c-name" name="name" defaultValue={defaultName} autoComplete="name" className="input" aria-invalid={!!errors.name} />
          {errors.name && <p className="field-error">{msg(errors.name)}</p>}
        </div>
        <div>
          <label htmlFor="c-email" className="label">{t('marketing.contact.email')}</label>
          <input id="c-email" name="email" type="email" defaultValue={defaultEmail} autoComplete="email" className="input" aria-invalid={!!errors.email} />
          {errors.email && <p className="field-error">{msg(errors.email)}</p>}
        </div>
      </div>
      <div>
        <label htmlFor="c-subject" className="label">{t('marketing.contact.subject')} <span className="font-normal text-ink-muted">({t('common.optional')})</span></label>
        <input id="c-subject" name="subject" className="input" />
      </div>
      <div>
        <label htmlFor="c-message" className="label">{t('marketing.contact.message')}</label>
        <textarea id="c-message" name="message" rows={6} className="input" aria-invalid={!!errors.message} />
        {errors.message && <p className="field-error">{msg(errors.message)}</p>}
      </div>
      {/* Champ piège : invisible pour les humains */}
      <div aria-hidden className="absolute left-[-9999px]"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <button type="submit" disabled={busy} className="btn-primary">{busy ? t('marketing.contact.sending') : t('marketing.contact.send')}</button>
      <p className="text-xs text-ink-muted">{t('marketing.contact.responseTime')}</p>
    </form>
  );
}
