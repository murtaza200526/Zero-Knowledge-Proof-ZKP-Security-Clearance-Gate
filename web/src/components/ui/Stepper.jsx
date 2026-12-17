import { cx } from './cx.js';

export function Stepper({ steps, current }) {
  return (
    <ol className="grid gap-4" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="min-w-0">
            <div className="h-[3px] overflow-hidden bg-line-strong">
              <div
                className={cx(
                  'h-full transition-[width] duration-500 ease-out',
                  'bg-violet-500',
                )}
                style={{ width: done || active ? '100%' : '0%' }}
              />
            </div>
            <p className={cx('mt-2.5 truncate text-[13.5px]', active ? 'font-semibold text-fg' : done ? 'text-fg' : 'text-fg-muted')} aria-current={active ? 'step' : undefined}>
              {label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
