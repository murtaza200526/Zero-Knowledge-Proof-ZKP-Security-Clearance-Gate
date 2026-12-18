import { Link } from 'react-router';
import { cx } from '../ui/cx.js';

// The gate mark: a navy arch with the blue "key" at its threshold.
export function LogoMark({ className = 'size-7' }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden>
      <path d="M4 26V12C4 6.5 8.5 2 14 2s10 4.5 10 10v14h-5V12.3a5 5 0 0 0-10 0V26z" fill="var(--color-fg)" />
      <rect x="11.5" y="17" width="5" height="9" fill="var(--color-violet-500)" />
    </svg>
  );
}

// `compact` drops the wordmark on phones, where the header has no room for it.
export function Logo({ to = '/', compact = false }) {
  return (
    <Link to={to} className="inline-flex items-center gap-2.5" aria-label="Clearance Gate home">
      <LogoMark />
      <span className={cx('whitespace-nowrap font-display text-[19px] font-semibold tracking-[-0.02em] text-fg', compact && 'hidden sm:inline')}>Clearance Gate</span>
    </Link>
  );
}
