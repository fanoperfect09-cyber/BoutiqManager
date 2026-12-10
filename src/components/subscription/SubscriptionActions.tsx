'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { formatDate } from '@/lib/format';

type Paid = 'pro' | 'business';

async function post(url: string, body?: unknown) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

export default function SubscriptionActions({
  selectedPlan, planName, email, isOwner, canCancel, accessUntil,
}: {
  selectedPlan: Paid | null;
  planName: string | null;
  email: string;
  isOwner: boolean;
  canCancel: boolean;
  accessUntil: string | null;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const errorText = (json: { error?: { code?: string; metric?: string; limit?: number } }) => {
    const code = json.error?.code ?? 'INTERNAL';
    return t.has(`errors.${code}`) ? t(`errors.${code}`, { metric: json.error?.metric ?? '', limit: json.error?.limit ?? '' }) : t('errors.INTERNAL');
  };

  async function startCheckout() {
    if (!selectedPlan) return;
    setBusy(true);
    try {
      const { ok, json } = await post('/api/billing/checkout', { plan: selectedPlan });
      if (!ok) return toast.error(errorText(json));
      // Le paiement a lieu sur Chariow ; l'activation se fera uniquement sur confirmation serveur (Pulse signé).
      window.location.assign(json.url);
    } catch {
      toast.error(t('errors.NETWORK'));
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      const { ok, json } = await post('/api/billing/cancel');
      if (!ok) return toast.error(errorText(json));
      toast.success(t('subscription.cancelled', { date: formatDate(json.accessUntil ?? accessUntil, locale) }));
      setConfirmCancel(false);
      router.refresh();
    } catch {
      toast.error(t('errors.NETWORK'));
    } finally {
      setBusy(false);
    }
  }

  if (!isOwner) return <p className="text-sm text-ink-muted">{t('subscription.ownerOnly')}</p>;

  return (
    <div className="space-y-4">
      {selectedPlan && (
        <section className="card border-brand-500 p-5" aria-label={t('subscription.upgradeTo', { plan: planName ?? '' })}>
          <h2 className="font-semibold">{t('subscription.upgradeTo', { plan: planName ?? '' })}</h2>
          <p className="mt-2 text-sm text-ink-muted">{t('subscription.payOnChariow', { email })}</p>
          <button type="button" onClick={startCheckout} disabled={busy} className="btn-primary mt-4">
            {busy ? t('common.loading') : t('subscription.continueToChariow')}
          </button>
        </section>
      )}

      {canCancel && !confirmCancel && (
        <button type="button" onClick={() => setConfirmCancel(true)} className="btn-ghost text-danger">{t('subscription.cancel')}</button>
      )}
      {canCancel && confirmCancel && (
        <section role="alertdialog" aria-labelledby="cancel-title" className="card border-danger/40 p-5">
          <h2 id="cancel-title" className="font-semibold">{t('subscription.cancelTitle')}</h2>
          <p className="mt-2 text-sm text-ink-muted">{t('subscription.cancelBody')}</p>
          <p className="mt-2 text-sm text-warn">{t('subscription.cancelChariowNote')}</p>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={cancel} disabled={busy} className="btn-danger">{t('subscription.cancelConfirm')}</button>
            <button type="button" onClick={() => setConfirmCancel(false)} className="btn-ghost">{t('common.cancel')}</button>
          </div>
        </section>
      )}
    </div>
  );
}
