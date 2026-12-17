import { cx } from './cx.js';

// Flat tinted chips, as in the prototype's status labels.
const tones = {
  neutral: 'text-fg-muted bg-tint-strong',
  violet: 'text-violet-600 bg-[#e6eafb]',
  azure: 'text-violet-600 bg-[#e6eafb]',
  ok: 'text-ok-700 bg-[#dcefe5]',
  bad: 'text-bad-400 bg-[#fbe4e1]',
  warn: 'text-warn-400 bg-[#fbefd5]',
};

export function Badge({ tone = 'neutral', dot, pulse, className, children }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-[4px] px-2 py-0.5 text-[12px] font-semibold', tones[tone], className)}>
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
