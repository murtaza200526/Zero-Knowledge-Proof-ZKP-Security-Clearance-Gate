import { Check } from 'lucide-react';
import { cx } from './cx.js';

export function Stepper({ steps, current }) {
  return (
    <ol className="grid gap-3" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="min-w-0">
            <div className="h-[3px] overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className={cx(
                  'h-full rounded-full transition-[width] duration-500 ease-out',
                  'bg-[linear-gradient(90deg,var(--color-violet-500),var(--color-azure-500))]',
                )}
                style={{ width: done || active ? '100%' : '0%' }}
              />
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              <span
                className={cx(
                  'grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-semibold',
                  done ? 'bg-violet-500 text-white' : active ? 'ring-1 ring-violet-400 text-violet-400' : 'ring-1 ring-white/15 text-fg-subtle',
                )}
              >
                {done ? <Check className="size-2.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cx('truncate text-[12.5px]', active ? 'font-medium text-fg' : done ? 'text-fg-muted' : 'text-fg-subtle')}>{label}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
