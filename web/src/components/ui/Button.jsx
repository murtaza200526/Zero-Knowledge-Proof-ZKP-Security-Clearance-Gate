import { Link } from 'react-router';
import { cx } from './cx.js';
import { Spinner } from './Spinner.jsx';

const variants = {
  primary: 'text-white bg-violet-500 hover:bg-violet-600',
  secondary: 'text-violet-600 bg-white border border-line-strong hover:border-violet-500',
  ghost: 'text-violet-600 hover:bg-tint-strong',
  danger: 'text-white bg-bad-500 hover:bg-bad-400',
  light: 'text-ok-700 bg-white hover:bg-tint',
  outlineLight: 'text-white border border-white/70 hover:bg-white/10',
};

const sizes = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-[5px]',
  md: 'h-10 px-4 text-sm gap-2 rounded-[6px]',
  lg: 'h-12 px-6 text-[15px] gap-2.5 rounded-[6px]',
};

export function Button({ variant = 'primary', size = 'md', to, href, loading, icon: Icon, iconRight: IconRight, className, children, disabled, ...rest }) {
  const classes = cx(
    'inline-flex select-none items-center justify-center font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 active:translate-y-px',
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
