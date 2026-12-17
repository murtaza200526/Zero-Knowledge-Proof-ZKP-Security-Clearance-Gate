import { AnimatePresence, motion } from 'motion/react';
import { EyeOff, Radio } from 'lucide-react';
import { Badge, Hash } from './ui/index.js';

/**
 * The side panel from the original prototype, kept because it is the clearest
 * way to show what a zero-knowledge proof hides: the left list never changes,
 * the right list fills in only with what is actually sent.
 */
export function PrivacyLedger({ privateItems, publicItems = [], sent = false, emptyText = 'Nothing yet. This list fills in as you build the proof.', publicTitle = 'What the gate receives' }) {
  return (
    <aside className="panel p-5 lg:sticky lg:top-6">
      <div className="flex items-center gap-2">
        <EyeOff className="size-4 text-violet-400" aria-hidden />
        <h3 className="text-[14px] font-semibold">Stays on your device</h3>
      </div>
      <dl className="mt-3 divide-y divide-white/[0.06]">
        {privateItems.map((item) => (
          <div key={item} className="flex items-center justify-between py-2.5 text-[13px]">
            <dt className="text-fg-muted">{item}</dt>
            <dd className="redacted w-20" aria-label="Hidden" />
          </div>
        ))}
      </dl>

      <div className="mt-6 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className="size-4 text-azure-400" aria-hidden />
          <h3 className="text-[14px] font-semibold">{publicTitle}</h3>
        </div>
        <Badge tone={sent ? 'ok' : 'neutral'}>{sent ? 'Sent' : 'Not sent'}</Badge>
      </div>
      {publicItems.length === 0 ? (
        <p className="mt-3 text-[13px] leading-relaxed text-fg-subtle">{emptyText}</p>
      ) : (
        <dl className="mt-3 divide-y divide-white/[0.06]">
          <AnimatePresence initial={false}>
            {publicItems.map(({ label, value, hash }) => (
              <motion.div
                key={label}
                initial={{ opacity: 0, x: 6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center justify-between gap-3 py-2.5 text-[13px]"
              >
                <dt className="text-fg-muted">{label}</dt>
                <dd className="min-w-0 truncate text-right">
                  {hash ? <Hash value={value} copy={false} /> : <span className="font-mono text-[12.5px] text-fg/90">{value}</span>}
                </dd>
              </motion.div>
            ))}
          </AnimatePresence>
        </dl>
      )}
    </aside>
  );
}
