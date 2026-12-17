import { Link } from 'react-router';

export function LogoMark({ className = 'size-8' }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <defs>
        <linearGradient id="lm-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#a48bff" />
          <stop offset="1" stopColor="#3d8bff" />
        </linearGradient>
      </defs>
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="#0c1226" stroke="rgb(255 255 255 / 0.09)" />
      <path d="M9 25V14a7 7 0 0 1 14 0v11h-4.2V14.2a2.8 2.8 0 0 0-5.6 0V25z" fill="url(#lm-g)" />
      <rect x="14.4" y="19" width="3.2" height="6" rx="1" fill="#e9ecff" />
    </svg>
  );
}

export function Logo({ to = '/', compact = false }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-2.5" aria-label="Clearance Gate home">
      <LogoMark />
      {!compact && (
        <span className="flex items-baseline gap-2">
          <span className="font-display text-[16px] font-semibold tracking-tight text-fg">Clearance Gate</span>
          <span className="rounded border border-violet-500/30 bg-violet-500/10 px-1 py-px font-mono text-[9.5px] font-medium tracking-wider text-violet-400">
            ZK
          </span>
        </span>
      )}
    </Link>
  );
}
