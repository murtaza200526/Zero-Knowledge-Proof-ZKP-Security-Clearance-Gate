import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { Archive, KeyRound, LayoutDashboard, Menu, ScanFace, Shield, X } from 'lucide-react';
import { Logo } from '../brand/Logo.jsx';
import { ServiceBanner } from '../ServiceBanner.jsx';
import { WalletButton } from '../WalletButton.jsx';
import { useServiceConfig } from '../../context/AppProviders.jsx';
import { cx } from '../ui/index.js';

const NAV = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/app/verify', label: 'Verify access', icon: ScanFace },
  { to: '/app/credentials', label: 'Credentials', icon: KeyRound },
  { to: '/app/archive', label: 'Operations Archive', icon: Archive },
];

export function SideNav({ items, footer, onNavigate }) {
  return (
    <nav className="flex flex-1 flex-col gap-0.5" aria-label="App">
      {items.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cx(
              'group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13.5px] transition-colors',
              isActive ? 'bg-white/[0.06] font-medium text-fg' : 'text-fg-muted hover:bg-white/[0.03] hover:text-fg',
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive && <span className="absolute inset-y-2 -left-3 w-[3px] rounded-r bg-gradient-to-b from-violet-400 to-azure-500" />}
              <Icon className={cx('size-4', isActive ? 'text-violet-400' : 'text-fg-subtle group-hover:text-fg-muted')} strokeWidth={1.9} />
              {label}
            </>
          )}
        </NavLink>
      ))}
      <div className="mt-auto">{footer}</div>
    </nav>
  );
}

export function ServiceStatus() {
  const { status, config } = useServiceConfig();
  const map = {
    ready: ['bg-ok-400', 'Gate service online'],
    refreshing: ['bg-ok-400', 'Gate service online'],
    loading: ['bg-fg-subtle animate-pulse', 'Connecting…'],
    offline: ['bg-warn-400', 'Gate service offline'],
    error: ['bg-bad-400', 'Gate service error'],
  };
  const [dot, label] = map[status] ?? map.loading;
  return (
    <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
      <div className="flex items-center gap-2 text-[12.5px] text-fg-muted">
        <span className={cx('size-1.5 rounded-full', dot)} />
        {label}
      </div>
      {config?.network && <p className="mt-1 pl-3.5 font-mono text-[11px] text-fg-subtle">{config.network.name} · chain {config.chainId}</p>}
    </div>
  );
}

export function ShellFrame({ nav, sidebarFooter, topRight, children, badge }) {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[256px_1fr]">
      {/* Sidebar */}
      <aside className="hidden border-r border-white/[0.06] bg-ink-950/40 lg:flex lg:flex-col">
        <div className="sticky top-0 flex h-dvh flex-col px-5 py-5">
          <div className="flex items-center gap-2">
            <Logo />
            {badge}
          </div>
          <div className="mt-8 flex flex-1 flex-col">
            <SideNav items={nav} footer={sidebarFooter} />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-ink-900/75 backdrop-blur-xl">
          <div className="flex h-14 items-center justify-between gap-3 px-5 lg:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <button className="-ml-1.5 rounded-lg p-1.5 text-fg-muted hover:text-fg" onClick={() => setOpen(true)} aria-label="Open menu">
                <Menu className="size-5" />
              </button>
              <Logo compact />
            </div>
            <p className="hidden items-center gap-2 font-mono text-[11.5px] text-fg-subtle lg:flex">
              <Shield className="size-3.5" /> {pathname}
            </p>
            <div className="flex items-center gap-2">{topRight}</div>
          </div>
        </header>
        <ServiceBanner />
        <main className="flex-1 px-5 py-8 lg:px-10 lg:py-10">{children}</main>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-white/[0.08] bg-ink-850 px-5 py-5">
            <div className="flex items-center justify-between">
              <Logo />
              <button className="rounded-lg p-1.5 text-fg-muted hover:text-fg" onClick={() => setOpen(false)} aria-label="Close menu">
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-8 flex flex-1 flex-col">
              <SideNav items={nav} footer={sidebarFooter} onNavigate={() => setOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AppShell() {
  return (
    <ShellFrame nav={NAV} sidebarFooter={<ServiceStatus />} topRight={<WalletButton />}>
      <Outlet />
    </ShellFrame>
  );
}
