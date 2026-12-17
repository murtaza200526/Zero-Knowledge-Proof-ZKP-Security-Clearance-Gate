import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Fingerprint, KeyRound, Lock, ShieldCheck } from 'lucide-react';

// A looping illustration of what a proof carries: private fields stay on the
// left, the circuit checks constraints in the middle, and the gate on the right
// receives only the claim, the list root and a one-time code.

const CONSTRAINTS = ['On the member list', 'Level is 3 or above', 'Credential not expired', 'One-time code derived'];
const CYCLE = CONSTRAINTS.length + 3;

function useTicker(interval = 900) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTick(CYCLE - 2);
      return;
    }
    const t = setInterval(() => setTick((n) => (n + 1) % CYCLE), interval);
    return () => clearInterval(t);
  }, [interval]);
  return tick;
}

function Connector({ active }) {
  return (
    <div className="relative hidden h-px flex-1 lg:block" aria-hidden>
      <svg className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none">
        <line x1="0" y1="0" x2="100%" y2="0" stroke="rgb(255 255 255 / 0.12)" strokeWidth="1" strokeDasharray="3 5" />
      </svg>
      <motion.span
        className="absolute -top-[3px] size-[7px] rounded-full bg-violet-400 shadow-[0_0_12px_2px_rgb(139_108_255/0.7)]"
        initial={false}
        animate={active ? { left: ['0%', '100%'], opacity: [0, 1, 1, 0] } : { opacity: 0 }}
        transition={{ duration: 0.9, ease: 'easeInOut' }}
      />
    </div>
  );
}

export function ProofVisual() {
  const tick = useTicker();
  const checked = Math.min(Math.max(tick - 1, 0), CONSTRAINTS.length);
  const sent = tick >= CONSTRAINTS.length + 1;
  const granted = tick >= CONSTRAINTS.length + 2;

  return (
    <div className="relative">
      <div className="pointer-events-none absolute -inset-x-10 -inset-y-14 bg-dots mask-radial opacity-60" aria-hidden />
      <div className="relative flex flex-col items-stretch gap-4 lg:flex-row lg:items-center lg:gap-0">
        {/* Private side */}
        <div className="panel w-full p-4 lg:w-[228px]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-fg">Your credential</span>
            <span className="inline-flex items-center gap-1 text-[11px] text-fg-subtle">
              <Lock className="size-3" /> on device
            </span>
          </div>
          <dl className="mt-3.5 space-y-2.5 text-[12px]">
            {[
              ['Name', 'w-20'],
              ['Staff number', 'w-14'],
              ['Exact level', 'w-16'],
            ].map(([k, w]) => (
              <div key={k} className="flex items-center justify-between">
                <dt className="text-fg-muted">{k}</dt>
                <dd className={`redacted ${w}`} />
              </div>
            ))}
            <div className="flex items-center justify-between">
              <dt className="flex items-center gap-1.5 text-fg-muted">
                <KeyRound className="size-3" /> Secret key
              </dt>
              <dd className="font-mono text-[11px] tracking-widest text-fg-subtle">••••••••</dd>
            </div>
          </dl>
        </div>

        <Connector active={tick === 1} />

        {/* Circuit */}
        <div className="panel-focus w-full p-4 lg:w-[252px]">
          <div className="flex items-center gap-2.5">
            <div className="relative grid size-9 place-items-center">
              <span className="absolute inset-0 rounded-full border border-violet-500/30" />
              <span className="absolute inset-1.5 animate-pulse-soft rounded-full border border-azure-500/40" />
              <Fingerprint className="size-4 text-violet-400" />
            </div>
            <div>
              <p className="text-[12.5px] font-medium text-fg">Proof built in browser</p>
              <p className="font-mono text-[10.5px] text-fg-subtle">groth16 · bn254 · 256 bytes</p>
            </div>
          </div>
          <ul className="mt-3.5 space-y-2">
            {CONSTRAINTS.map((c, i) => {
              const done = i < checked;
              return (
                <li key={c} className="flex items-center gap-2 text-[12px]">
                  <span
                    className={`grid size-4 place-items-center rounded-full transition-colors duration-300 ${
                      done ? 'bg-violet-500/90 text-white' : 'ring-1 ring-white/15 text-transparent'
                    }`}
                  >
                    <Check className="size-2.5" strokeWidth={3} />
                  </span>
                  <span className={done ? 'text-fg' : 'text-fg-subtle'}>{c}</span>
                </li>
              );
            })}
          </ul>
        </div>

        <Connector active={sent && !granted} />

        {/* Public side */}
        <div className="panel w-full p-4 lg:w-[228px]">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-fg">Gate receives</span>
            <span className={`text-[11px] transition-colors ${sent ? 'text-ok-400' : 'text-fg-subtle'}`}>{sent ? 'Sent' : 'Waiting'}</span>
          </div>
          <dl className="mt-3.5 space-y-2.5 font-mono text-[11.5px]">
            {[
              ['claim', 'level ≥ 3'],
              ['root', '0x2b7e…91c4'],
              ['code', '0x5ad0…3f18'],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between">
                <dt className="text-fg-subtle">{k}</dt>
                <dd className={`transition-opacity duration-500 ${sent ? 'text-fg/90 opacity-100' : 'opacity-30'}`}>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3.5 h-9">
            <AnimatePresence mode="wait">
              {granted ? (
                <motion.div
                  key="granted"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex h-9 items-center gap-2 rounded-lg border border-ok-500/25 bg-ok-500/10 px-3 text-[12px] font-medium text-ok-400"
                >
                  <ShieldCheck className="size-4" /> Access granted
                </motion.div>
              ) : (
                <motion.div
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex h-9 items-center rounded-lg border border-dashed border-white/10 px-3 text-[12px] text-fg-subtle"
                >
                  Identity never received
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  );
}
