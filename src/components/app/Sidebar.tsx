'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  Bot, BookOpen, CreditCard, FolderOpen, LayoutDashboard, Menu, Package, Settings, ShieldCheck, ShoppingCart, Store, Users, UsersRound, X, Zap, Star, Tag,
} from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';

const ITEMS = [
  { href: '/app', key: 'dashboard', Icon: LayoutDashboard, exact: true },
  { href: '/app/stores', key: 'stores', Icon: Store },
  { href: '/app/products', key: 'products', Icon: Package },
  { href: '/app/files', key: 'files', Icon: FolderOpen },
  { href: '/app/orders', key: 'orders', Icon: ShoppingCart },
  { href: '/app/customers', key: 'customers', Icon: Users },
  { href: '/app/reviews', key: 'reviews', Icon: Star },
  { href: '/app/discounts', key: 'discounts', Icon: Tag },
  { href: '/app/ebooks', key: 'ebooks', Icon: BookOpen },
  { href: '/app/automations', key: 'automations', Icon: Zap },
  { href: '/app/ai', key: 'ai', Icon: Bot },
  { href: '/app/team', key: 'team', Icon: UsersRound },
  { href: '/app/subscription', key: 'subscription', Icon: CreditCard },
  { href: '/app/settings', key: 'settings', Icon: Settings },
] as const;

function NavList({ isPlatformAdmin, onNavigate }: { isPlatformAdmin: boolean; onNavigate?: () => void }) {
  const t = useTranslations('app.nav');
  const pathname = usePathname();
  const active = (href: string, exact?: boolean) => (exact ? pathname === href : pathname === href || pathname.startsWith(href + '/'));

  return (
    <nav aria-label="Application" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
      {ITEMS.map(({ href, key, Icon, ...rest }) => {
        const isActive = active(href, 'exact' in rest ? rest.exact : false);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={isActive ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${isActive ? 'bg-white/10 font-medium text-white' : 'text-brand-100/80 hover:bg-white/5 hover:text-white'}`}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
            {t(key)}
          </Link>
        );
      })}
      {isPlatformAdmin && (
        <Link href="/admin" onClick={onNavigate} className="mt-4 flex items-center gap-3 rounded-xl border border-accent/40 px-3 py-2.5 text-sm text-accent hover:bg-white/5">
          <ShieldCheck className="h-[18px] w-[18px]" aria-hidden />
          {t('admin')}
        </Link>
      )}
    </nav>
  );
}

/** Sidebar fixe (desktop uniquement) */
export default function Sidebar({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  const t = useTranslations();
  return (
    <aside className="hidden w-64 shrink-0 flex-col bg-brand-900 text-white lg:flex">
      <div className="px-6 py-5 text-lg font-semibold tracking-tight">{t('brand.name')}</div>
      <NavList isPlatformAdmin={isPlatformAdmin} />
    </aside>
  );
}

/** Bouton + tiroir de navigation (mobile et tablette), placé dans la barre supérieure */
export function MobileNav({ isPlatformAdmin }: { isPlatformAdmin: boolean }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-xl border border-canvas-line bg-white"
        aria-label={t('app.nav.openMenu')}
        aria-expanded={open}
      >
        <Menu className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
          <div className="absolute inset-0 bg-ink/50" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-brand-900 text-white shadow-pop">
            <div className="flex items-center justify-between px-6 py-5">
              <span className="text-lg font-semibold tracking-tight">{t('brand.name')}</span>
              <button type="button" onClick={() => setOpen(false)} aria-label={t('app.nav.closeMenu')} className="rounded-lg p-1 hover:bg-white/10">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <NavList isPlatformAdmin={isPlatformAdmin} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </div>
  );
}
