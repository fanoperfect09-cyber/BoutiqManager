'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Bell, ChevronDown, LogOut, Search, UserRound } from 'lucide-react';
import { Link, useRouter } from '@/i18n/navigation';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { formatDateTime } from '@/lib/format';

type Notification = { id: string; type: string; title: string; body: string | null; read_at: string | null; created_at: string; data: Record<string, unknown> | null };
type Results = {
  products: { id: string; name: string }[];
  orders: { id: string; number: string | null; external_id: string }[];
  customers: { id: string; name: string | null; email: string | null }[];
  files: { id: string; name: string }[];
  stores: { id: string; name: string; platform: string }[];
};

/** Ferme un panneau au clic extérieur et à Échap */
function useDismiss(ref: React.RefObject<HTMLElement | null>, onClose: () => void, active: boolean) {
  useEffect(() => {
    if (!active) return;
    const click = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', click);
      document.removeEventListener('keydown', key);
    };
  }, [ref, onClose, active]);
}

function GlobalSearch() {
  const t = useTranslations('app.topbar');
  const tn = useTranslations('app.nav');
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<Results | null>(null);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, close, open);

  useEffect(() => {
    if (q.trim().length < 2) {
      setRes(null);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`, { signal: ctrl.signal });
        if (r.ok) setRes(await r.json());
      } catch {
        /* requête annulée ou réseau : on garde l'état précédent */
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [q]);

  const go = (href: string) => {
    setOpen(false);
    setQ('');
    router.push(href);
  };

  const groups: { label: string; items: { key: string; text: string; href: string }[] }[] = res
    ? [
        { label: tn('products'), items: res.products.map((p) => ({ key: p.id, text: p.name, href: `/app/products/${p.id}` })) },
        { label: tn('orders'), items: res.orders.map((o) => ({ key: o.id, text: `#${o.number ?? o.external_id}`, href: `/app/orders/${o.id}` })) },
        { label: tn('customers'), items: res.customers.map((c) => ({ key: c.id, text: [c.name, c.email].filter(Boolean).join(' · '), href: `/app/customers/${c.id}` })) },
        { label: tn('files'), items: res.files.map((f) => ({ key: f.id, text: f.name, href: `/app/files?q=${encodeURIComponent(f.name)}` })) },
        { label: tn('stores'), items: res.stores.map((s) => ({ key: s.id, text: `${s.name} (${s.platform})`, href: '/app/stores' })) },
      ].filter((g) => g.items.length)
    : [];

  return (
    <div ref={box} className="relative w-full max-w-md">
      <label htmlFor="global-search" className="sr-only">{t('search')}</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
      <input
        id="global-search"
        type="search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={t('searchPlaceholder')}
        className="input pl-9"
        autoComplete="off"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 max-h-96 overflow-y-auto rounded-2xl border border-canvas-line bg-white p-2 shadow-pop" role="listbox">
          {loading && !res && <div className="skeleton m-2 h-5" />}
          {res && groups.length === 0 && !loading && <p className="p-3 text-sm text-ink-muted">—</p>}
          {groups.map((g) => (
            <div key={g.label} className="mb-1">
              <p className="px-3 pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">{g.label}</p>
              {g.items.map((it) => (
                <button key={it.key} type="button" role="option" aria-selected={false} onClick={() => go(it.href)} className="block w-full truncate rounded-lg px-3 py-2 text-left text-sm hover:bg-canvas">
                  {it.text}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const t = useTranslations();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, close, open);

  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/notifications', { cache: 'no-store' });
      if (!r.ok) throw new Error();
      const d = await r.json();
      setItems(d.items);
      setUnread(d.unread);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  async function markAll() {
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    setUnread(0);
    await fetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ all: true }) }).catch(() => load());
  }

  // Les titres générés par le serveur sont des clés i18n (« notif.… ») ; sinon texte brut
  const label = (n: Notification) => (n.title.startsWith('notif.') ? t(n.title) : n.title);

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t('app.topbar.notifications')} className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-canvas-line bg-white hover:bg-canvas">
        <Bell className="h-[18px] w-[18px]" aria-hidden />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-semibold text-ink">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[90vw] rounded-2xl border border-canvas-line bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-canvas-line px-4 py-3">
            <p className="text-sm font-semibold">{t('app.topbar.notifications')}</p>
            {unread > 0 && <button type="button" onClick={markAll} className="text-xs text-brand-600 hover:underline">{t('app.topbar.markAllRead')}</button>}
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {failed && <li className="p-4 text-sm text-danger">{t('errors.NETWORK')}</li>}
            {!failed && items.length === 0 && <li className="p-4 text-sm text-ink-muted">{t('app.topbar.noNotifications')}</li>}
            {items.map((n) => (
              <li key={n.id} className={`border-b border-canvas-line px-4 py-3 last:border-0 ${n.read_at ? '' : 'bg-brand-50/60'}`}>
                <p className="text-sm">{label(n)}</p>
                {n.body && <p className="mt-0.5 text-xs text-ink-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-ink-muted">{formatDateTime(n.created_at, locale)}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AccountMenu({ name, email }: { name: string; email: string }) {
  const t = useTranslations('app');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, close, open);

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={t('topbar.account')} className="flex h-10 items-center gap-2 rounded-xl border border-canvas-line bg-white px-2.5 hover:bg-canvas">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-brand-700"><UserRound className="h-3.5 w-3.5" aria-hidden /></span>
        <ChevronDown className="h-4 w-4 text-ink-muted" aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-60 rounded-2xl border border-canvas-line bg-white p-2 shadow-pop">
          <div className="px-3 py-2">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-ink-muted">{email}</p>
          </div>
          <Link href="/app/settings" onClick={close} className="block rounded-lg px-3 py-2 text-sm hover:bg-canvas">{t('nav.settings')}</Link>
          <Link href="/app/subscription" onClick={close} className="block rounded-lg px-3 py-2 text-sm hover:bg-canvas">{t('nav.subscription')}</Link>
          <form action={`/auth/signout?locale=${locale}`} method="post">
            <button type="submit" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-canvas">
              <LogOut className="h-4 w-4" aria-hidden /> {t('nav.signOut')}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

export default function Topbar({ name, email, planLabel, leading }: { name: string; email: string; planLabel: string; leading?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-canvas-line bg-canvas/90 px-4 py-3 backdrop-blur sm:px-6">
      {leading}
      <GlobalSearch />
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <Link href="/app/subscription" className="hidden rounded-full bg-accent-soft px-3 py-1.5 text-xs font-semibold text-ink sm:inline-block">{planLabel}</Link>
        <LanguageSwitcher />
        <Notifications />
        <AccountMenu name={name} email={email} />
      </div>
    </div>
  );
}
