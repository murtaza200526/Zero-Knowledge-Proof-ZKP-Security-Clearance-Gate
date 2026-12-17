import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cx } from './cx.js';

const tones = {
  info: { icon: Info, cls: 'border-azure-500/20 bg-azure-500/[0.06] text-azure-400' },
  warn: { icon: AlertTriangle, cls: 'border-warn-400/20 bg-warn-400/[0.06] text-warn-400' },
  bad: { icon: XCircle, cls: 'border-bad-500/25 bg-bad-500/[0.07] text-bad-400' },
  ok: { icon: CheckCircle2, cls: 'border-ok-500/20 bg-ok-500/[0.06] text-ok-400' },
};

export function Notice({ tone = 'info', title, children, action, className }) {
  const { icon: Icon, cls } = tones[tone];
  return (
    <div className={cx('flex gap-3 rounded-xl border px-4 py-3', cls, className)} role={tone === 'bad' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-[13.5px] leading-relaxed">
        {title && <p className="font-medium text-fg">{title}</p>}
        {children && <div className="text-fg-muted">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
