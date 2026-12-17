export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-4 grid size-11 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-fg-muted">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </div>
      )}
      <p className="font-display text-[15px] font-medium text-fg">{title}</p>
      {children && <p className="mt-1.5 max-w-sm text-[13.5px] leading-relaxed text-fg-muted">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
