import { Link } from 'react-router';
import { cx } from './cx.js';
import { Spinner } from './Spinner.jsx';

const variants = {
  primary:
    'text-white bg-[linear-gradient(135deg,var(--color-violet-500),var(--color-azure-500))] shadow-[0_1px_0_0_rgb(255_255_255/0.25)_inset,0_10px_24px_-12px_rgb(110_90_255/0.9)] hover:brightness-110 active:brightness-95',
  secondary:
    'text-fg bg-white/[0.04] border border-white/[0.1] hover:bg-white/[0.07] hover:border-white/[0.16]',
  ghost: 'text-fg-muted hover:text-fg hover:bg-white/[0.05]',
  danger: 'text-white bg-bad-500/90 hover:bg-bad-500 shadow-[0_10px_24px_-14px_rgb(239_68_68/0.9)]',
  light: 'text-ink-900 bg-white hover:bg-white/90',
};

const sizes = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-[9px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[10px]',
  lg: 'h-12 px-5 text-[15px] gap-2.5 rounded-xl',
};

export function Button({ variant = 'primary', size = 'md', to, href, loading, icon: Icon, iconRight: IconRight, className, children, disabled, ...rest }) {
  const classes = cx(
    'inline-flex select-none items-center justify-center font-medium whitespace-nowrap transition-[filter,background-color,border-color,color,transform] duration-150 active:translate-y-px',
    'disabled:pointer-events-none disabled:opacity-45',
    variants[variant],
    sizes[size],
    className,
  );
  const content = (
    <>
      {loading ? <Spinner className="size-4" /> : Icon ? <Icon className="size-4 shrink-0" strokeWidth={2} aria-hidden /> : null}
      {children}
      {IconRight && !loading ? <IconRight className="size-4 shrink-0" strokeWidth={2} aria-hidden /> : null}
    </>
  );
  if (to) return <Link to={to} className={classes} {...rest}>{content}</Link>;
  if (href) return <a href={href} className={classes} {...rest}>{content}</a>;
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  );
}
