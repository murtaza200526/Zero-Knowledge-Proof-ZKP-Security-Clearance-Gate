import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { shortHex } from '../../lib/format.js';
import { cx } from './cx.js';

/** Monospace hash with a copy button. Shows a shortened value, copies the full one. */
export function Hash({ value, head = 4, tail = 4, copy = true, full = false, className }) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="text-fg-subtle">—</span>;
  const text = full ? value : shortHex(value, head, tail);
  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked: the value is still selectable */
    }
  };
  return (
    <span className={cx('inline-flex items-center gap-1.5 font-mono text-[12.5px] text-fg/90', className)}>
      <span title={value} className={full ? 'break-all' : undefined}>{text}</span>
      {copy && (
        <button
          type="button"
          onClick={onCopy}
          className="rounded p-0.5 text-fg-subtle transition-colors hover:bg-tint-strong hover:text-fg"
          aria-label={copied ? 'Copied' : 'Copy full value'}
        >
          {copied ? <Check className="size-3.5 text-ok-400" /> : <Copy className="size-3.5" />}
        </button>
      )}
    </span>
  );
}
