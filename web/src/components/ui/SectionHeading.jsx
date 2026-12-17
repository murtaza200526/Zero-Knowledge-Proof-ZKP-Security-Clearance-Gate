import { cx } from './cx.js';

export function SectionHeading({ eyebrow, title, children, align = 'left', className }) {
  return (
    <div className={cx(align === 'center' && 'mx-auto text-center', 'max-w-2xl', className)}>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="mt-3 text-[30px] font-semibold leading-[1.1] sm:text-[38px]">{title}</h2>
      {children && <p className="mt-4 text-[16px] leading-relaxed text-fg-muted">{children}</p>}
    </div>
  );
}
