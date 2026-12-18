import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { Logo } from '../brand/Logo.jsx';
import { ServiceBanner } from '../ServiceBanner.jsx';
import { WalletButton } from '../WalletButton.jsx';
import { WalletErrorBanner } from '../WalletErrorBanner.jsx';
import { useServiceConfig } from '../../context/AppProviders.jsx';
import { cx } from '../ui/index.js';

const NAV = [
  { to: '/app', label: 'Overview', end: true },
  { to: '/app/verify', label: 'Verify access' },
  { to: '/app/credentials', label: 'Credentials' },
  { to: '/app/archive', label: 'Operations Archive' },
  { to: '/admin', label: 'Issuer console', phoneOnly: true },
];

/** Text tabs with the prototype's blue underline on the active one. */
function Tabs({ items, className }) {
  const nav = useRef(null);
  const { pathname } = useLocation();
  // On narrow screens the row scrolls sideways: keep the current tab in view.
  useEffect(() => {
    const row = nav.current;
    const active = row?.querySelector('[aria-current=page]');
    if (active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [pathname]);
  return (
    <nav ref={nav} className={cx('relative flex items-stretch gap-7 overflow-x-auto', className)} aria-label="Sections">
      {items.map(({ to, label, end, phoneOnly }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            cx(
              'relative flex shrink-0 items-center whitespace-nowrap text-[15px] transition-colors',
              phoneOnly && 'md:hidden',
              isActive ? 'font-semibold text-fg after:absolute after:inset-x-0 after:bottom-0 after:h-[3px] after:bg-violet-500' : 'text-fg-muted hover:text-fg',
            )
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Small "service online" indicator for the header. */
export function ServiceStatus() {
  const { status, config } = useServiceConfig();
  const map = {
    ready: ['bg-ok-500', 'Online'],
    refreshing: ['bg-ok-500', 'Online'],
    loading: ['bg-fg-subtle animate-pulse', 'Connecting'],
    offline: ['bg-warn-400', 'Offline'],
    error: ['bg-bad-400', 'Error'],
  };
  const [dot, label] = map[status] ?? map.loading;
  return (
    <span className="hidden items-center gap-2 whitespace-nowrap text-[12.5px] text-fg-muted xl:inline-flex" title={config?.network ? `${config.network.name} · chain ${config.chainId}` : undefined}>
      <span className={cx('size-2 rounded-full', dot)} />
      {label}
      {config?.network && <span className="text-fg-subtle">· {config.network.name}</span>}
    </span>
  );
}

// `stackTabs` keeps the tabs on their own row at every width, for navs too long to share the header.
export function ShellFrame({ nav, topRight, badge, stackTabs = false, children }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1400px] items-stretch gap-4 px-5 sm:gap-10 lg:px-10">
          <div className="flex items-center gap-3">
            <Logo compact={!!badge} />
            {badge}
          </div>
          {!stackTabs && <Tabs items={nav} className="hidden xl:flex" />}
          <div className="ml-auto flex items-center gap-4">
            <ServiceStatus />
            {topRight}
          </div>
        </div>
        <Tabs items={nav} className={cx('mx-auto h-12 max-w-[1400px] px-5 lg:px-10', !stackTabs && 'xl:hidden')} />
      </header>
      <ServiceBanner />
      <WalletErrorBanner />
      <main className="mx-auto w-full max-w-[1400px] flex-1 px-5 py-10 lg:px-10 lg:py-12">{children}</main>
    </div>
  );
}

export function AppShell() {
  return (
    <ShellFrame
      nav={NAV}
      topRight={
        <>
          <Link to="/admin" className="hidden whitespace-nowrap text-[15px] font-semibold text-violet-500 hover:text-violet-600 md:inline">
            Issuer console
          </Link>
          <WalletButton />
        </>
      }
    >
      <Outlet />
    </ShellFrame>
  );
}
