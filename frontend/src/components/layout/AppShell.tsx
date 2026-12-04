/**
 * The signed-in frame (ui-design.md §6, ui-components.md §2): sidebar from tablet width up, top bar and bottom bar
 * on phones, the (+) quick actions everywhere, and page-level banners.
 */
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Ellipsis, LogOut, Plus } from 'lucide-react';
import { useSession } from '@/auth/session';
import { accountNav, adminNav, bottomNavLeft, bottomNavRight, mainNav, moreNav, quickActions, visible, type NavItem } from '@/app/navigation';
import { Mark } from '@/components/brand/Mark';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { cn } from '@/lib/cn';
import { PAGE_TITLE_ID } from './PageHeader';
import { SessionBanners } from './SessionBanners';
import { useDemo } from '@/features/demo/useDemo';

export function AppShell() {
  const { can, me, signOut } = useSession();
  const demo = useDemo();
  const [sheet, setSheet] = useState<'new' | 'more' | null>(null);
  const close = () => setSheet(null);

  return (
    <div className="min-h-dvh tablet:grid tablet:grid-cols-[88px_1fr] desktop:grid-cols-[248px_1fr]">
      <a
        href="#main"
        className="sr-only z-[60] rounded-[var(--radius-control)] bg-surface px-4 py-3 font-semibold text-brand focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <RouteFocus />

      {/* Sidebar: tablet shows icons with short labels, desktop adds the wordmark and full labels. */}
      {/* The global focus ring is brand red, invisible on this red panel, so focus turns white inside it. */}
      <aside className="sticky top-0 hidden h-dvh flex-col bg-brand text-on-brand tablet:flex [&_:focus-visible]:outline-white">
        <div className="flex items-center gap-2 px-3 py-4 desktop:px-4">
          <Mark className="size-10" />
          <span className="hidden font-heading text-xl font-bold desktop:inline">Ausan</span>
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto px-2 desktop:px-3">
          <SideLinks items={visible(mainNav, can)} />
          {visible(adminNav, can).length > 0 ? (
            <>
              <p className="mt-4 hidden px-3 text-xs font-semibold tracking-wide uppercase opacity-80 desktop:block">Admin</p>
              <hr className="mx-2 my-2 border-white/20 desktop:hidden" />
              <SideLinks items={visible(adminNav, can)} />
            </>
          ) : null}
        </nav>
        <div className="flex flex-col gap-1 border-t border-white/20 px-2 py-3 desktop:px-3">
          <SideLinks items={[accountNav]} />
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] px-2 text-xs font-semibold hover:bg-brand-hover desktop:flex-row desktop:justify-start desktop:gap-3 desktop:px-3 desktop:text-base"
          >
            <LogOut aria-hidden className="size-5" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Phone top bar: mark and name only; the page's h1 says where you are. */}
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-4 py-2 tablet:hidden">
          <span className="flex items-center gap-2 font-heading text-lg font-bold text-brand">
            <Mark className="size-8" /> Ausan
            {demo.enabled ? <DemoPill /> : null}
          </span>
          <span className="truncate text-sm text-muted">{me?.displayName}</span>
        </header>

        {/* Desktop top bar: who is signed in and the quick actions. */}
        <div className="hidden items-center justify-end gap-3 border-b border-border bg-surface px-6 py-2 tablet:flex">
          {demo.enabled ? <DemoPill /> : null}
          <span className="mr-auto text-sm text-muted">
            Signed in as <span className="font-semibold text-text">{me?.displayName}</span>
            {me?.role === 'OWNER' ? ' (Owner)' : ' (Assistant)'}
          </span>
          <Button icon={<Plus className="size-5" />} onClick={() => setSheet('new')} aria-haspopup="dialog">
            New
          </Button>
        </div>

        <SessionBanners />

        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-4 pb-28 outline-none tablet:px-6 tablet:pt-6 tablet:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Phone bottom bar: Home, Deliveries, (+), Stock, More. */}
      <nav
        aria-label="Main menu"
        className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] tablet:hidden"
      >
        {[...bottomNavLeft].map((item) => (
          <BottomLink key={item.to} item={item.to === '/' ? { ...item, label: 'Home' } : item} />
        ))}
        <div className="flex items-center justify-center">
          <button
            type="button"
            onClick={() => setSheet('new')}
            aria-haspopup="dialog"
            aria-label="New: create delivery, record purchase or expense"
            className="-mt-5 inline-flex size-14 items-center justify-center rounded-full bg-brand text-on-brand shadow-[var(--shadow-menu)]"
          >
            <Plus aria-hidden className="size-7" />
          </button>
        </div>
        {bottomNavRight.map((item) => (
          <BottomLink key={item.to} item={item} />
        ))}
        <button
          type="button"
          onClick={() => setSheet('more')}
          aria-haspopup="dialog"
          className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold text-muted"
        >
          <Ellipsis aria-hidden className="size-6" />
          More
        </button>
      </nav>

      <Sheet open={sheet === 'new'} onClose={() => setSheet(null)} title="New">
        <SheetLinks items={visible(quickActions, can)} onNavigate={close} />
      </Sheet>
      <Sheet open={sheet === 'more'} onClose={() => setSheet(null)} title="More">
        <SheetLinks items={visible(moreNav, can)} onNavigate={close} />
        <button
          type="button"
          onClick={() => void signOut()}
          className="flex min-h-12 w-full items-center gap-3 rounded-[var(--radius-control)] px-3 text-left font-semibold hover:bg-bg"
        >
          <LogOut aria-hidden className="size-5 text-muted" />
          Sign out
        </button>
      </Sheet>
    </div>
  );
}

/** Marks a demo server so nobody mistakes sample figures for real ones. */
function DemoPill() {
  return (
    <span className="rounded-full bg-low-bg px-2.5 py-0.5 font-sans text-xs font-semibold text-low-fg" title="Sample data; the owner can reset it in Settings">
      Demo data
    </span>
  );
}

function SideLinks({ items }: { items: NavItem[] }) {
  return items.map(({ to, label, icon: Icon }) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[var(--radius-control)] border-l-4 border-transparent px-1 text-center text-xs font-semibold hover:bg-brand-hover',
          'desktop:flex-row desktop:justify-start desktop:gap-3 desktop:px-3 desktop:text-left desktop:text-base',
          // Active: darker fill plus the yolk bar (5.1:1 on brand), so it is not shown by colour alone.
          isActive && 'border-accent bg-brand-hover font-bold',
        )
      }
    >
      <Icon aria-hidden className="size-5 shrink-0" />
      <span>{label}</span>
    </NavLink>
  ));
}

function BottomLink({ item: { to, label, icon: Icon } }: { item: NavItem }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn(
          'flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-4 border-transparent text-xs font-semibold text-muted',
          isActive && 'border-brand text-brand',
        )
      }
    >
      <Icon aria-hidden className="size-6" />
      {label}
    </NavLink>
  );
}

function SheetLinks({ items, onNavigate }: { items: NavItem[]; onNavigate: () => void }) {
  return (
    <ul className="flex flex-col">
      {items.map(({ to, label, icon: Icon }) => (
        <li key={to}>
          <NavLink to={to} onClick={onNavigate} className="flex min-h-12 items-center gap-3 rounded-[var(--radius-control)] px-3 font-semibold hover:bg-bg aria-[current=page]:text-brand">
            <Icon aria-hidden className="size-5 text-muted" />
            {label}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}

/** After each navigation, move focus to the new page's h1 so screen readers announce it (ui-components.md §5). */
function RouteFocus() {
  const { pathname } = useLocation();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const frame = window.requestAnimationFrame(() => document.getElementById(PAGE_TITLE_ID)?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);
  return null;
}
