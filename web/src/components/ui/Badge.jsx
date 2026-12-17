import { cx } from './cx.js';

const tones = {
  neutral: 'text-fg-muted bg-white/[0.05] ring-white/[0.08]',
  violet: 'text-violet-400 bg-violet-500/10 ring-violet-500/25',
  azure: 'text-azure-400 bg-azure-500/10 ring-azure-500/25',
  ok: 'text-ok-400 bg-ok-500/10 ring-ok-500/25',
  bad: 'text-bad-400 bg-bad-500/10 ring-bad-500/25',
  warn: 'text-warn-400 bg-warn-400/10 ring-warn-400/25',
};

export function Badge({ tone = 'neutral', dot, pulse, className, children }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset', tones[tone], className)}>
      {dot && (
        <span className="relative flex size-1.5">
          {pulse && <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />}
          <span className="relative inline-flex size-1.5 rounded-full bg-current" />
        </span>
      )}
      {children}
    </span>
  );
}
