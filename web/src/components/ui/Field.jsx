import { useId } from 'react';

export function Field({ label, hint, error, children, optional }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className="flex items-baseline justify-between text-[13px] font-medium text-fg">
          {label}
          {optional && <span className="text-[12px] font-normal text-fg-subtle">Optional</span>}
        </label>
      )}
      {children(id)}
      {error ? (
        <p className="text-[12.5px] text-bad-400" role="alert">{error}</p>
      ) : hint ? (
        <p className="text-[12.5px] text-fg-subtle">{hint}</p>
      ) : null}
    </div>
  );
}
