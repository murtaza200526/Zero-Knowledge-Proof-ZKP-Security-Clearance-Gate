export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-2 text-[28px] font-semibold leading-tight sm:text-[32px]">{title}</h1>
        {children && <p className="mt-2 text-[15px] leading-relaxed text-fg-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
