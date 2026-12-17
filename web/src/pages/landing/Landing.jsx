import { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Binary,
  Blocks,
  ChevronDown,
  CircleOff,
  Fingerprint,
  GitBranch,
  KeyRound,
  Layers,
  Lock,
  RefreshCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { SiteNav } from '../../components/layout/SiteNav.jsx';
import { SiteFooter } from '../../components/layout/SiteFooter.jsx';
import { ProofVisual } from '../../components/brand/ProofVisual.jsx';
import { Button, SectionHeading, cx } from '../../components/ui/index.js';

const fadeUp = {
  initial: { opacity: 0, y: 14 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] },
};

export function Landing() {
  return (
    <div className="relative overflow-x-clip">
      <SiteNav />
      <Hero />
      <Features />
      <HowItWorks />
      <Routes />
      <Privacy />
      <Technology />
      <Faq />
      <ClosingCta />
      <SiteFooter />
    </div>
  );
}

// ---------------------------------------------------------------------------

function Hero() {
  return (
    <section className="relative">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[640px] bg-grid mask-fade-b opacity-70" aria-hidden />
      <div className="pointer-events-none absolute left-1/2 top-24 h-72 w-[720px] -translate-x-1/2 rounded-full bg-violet-600/20 blur-[120px]" aria-hidden />

      <div className="relative mx-auto max-w-6xl px-5 pb-20 pt-16 sm:pt-24">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="max-w-3xl">
          <a
            href="#how-it-works"
            className="group inline-flex items-center gap-2 rounded-full border border-white/[0.09] bg-white/[0.03] py-1 pl-1 pr-3 text-[12.5px] text-fg-muted transition-colors hover:border-white/[0.16]"
          >
            <span className="rounded-full bg-violet-500/15 px-2 py-0.5 font-mono text-[10.5px] font-medium text-violet-400">GROTH16</span>
            Zero-knowledge access control
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </a>
          <h1 className="mt-6 text-[42px] font-semibold leading-[1.02] tracking-[-0.035em] sm:text-[60px] lg:text-[68px]">
            Prove your clearance.
            <br />
            <span className="text-gradient">Keep your identity.</span>
          </h1>
          <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-fg-muted">
            Clearance Gate lets people prove they hold the right security level or belong to an approved team without revealing
            their name, staff number or exact level. The proof is built in your browser and checked by a smart contract.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button to="/app" size="lg" iconRight={ArrowRight}>
              Verify access
            </Button>
            <Button href="#how-it-works" size="lg" variant="secondary">
              Explore how it works
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13px] text-fg-subtle">
            {['Proofs built on your device', 'Verified by a Solidity contract', 'No identity stored by the gate'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <ShieldCheck className="size-3.5 text-violet-400" /> {t}
              </li>
            ))}
          </ul>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
          className="mt-16 lg:mt-20"
        >
          <ProofVisual />
        </motion.div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

const FEATURES = [
  {
    icon: CircleOff,
    title: 'Prove, don’t disclose',
    body: 'The gate learns one fact, such as “level 3 or above”. It never sees your name, staff number, exact level or which entry on the member list is yours.',
  },
  {
    icon: Fingerprint,
    title: 'Built on your device',
    body: 'Your secret key and credential are encrypted in your browser. The proof is generated locally with SnarkJS; only the proof and its public values leave the tab.',
  },
  {
    icon: RefreshCcw,
    title: 'One-time codes stop replay',
    body: 'Every proof carries a nullifier tied to the gate and a 30-minute window. Reuse it and the contract refuses, yet two visits can’t be linked to each other.',
  },
  {
    icon: Blocks,
    title: 'Checked by a contract, not a person',
    body: 'A Groth16 verifier on Ethereum decides. The result, the one-time code and the transaction are public; the person behind them is not.',
  },
  {
    icon: GitBranch,
    title: 'Revocable member lists',
    body: 'Issuers publish only a Merkle root. Removing a member changes the root, and old proofs stop working once the grace period ends.',
  },
];

function Features() {
  return (
    <section className="relative border-t border-white/[0.05]">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <motion.div {...fadeUp} className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading eyebrow="Why it exists" title="Access control that doesn’t collect identities">
            Badge checks and logins answer “who are you?” when the real question is “are you allowed in?”. Zero-knowledge proofs
            answer only the second, so a breach of the gate leaks nothing about the people who used it.
          </SectionHeading>
        </motion.div>
        <ul className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
          {FEATURES.map(({ icon: Icon, title, body }, i) => (
            <motion.li key={title} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.05 }} className="group flex gap-5 py-7">
              <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-violet-400 transition-colors group-hover:border-violet-500/30 group-hover:bg-violet-500/[0.07]">
                <Icon className="size-[18px]" strokeWidth={1.8} />
              </div>
              <div>
                <h3 className="text-[17px] font-semibold">{title}</h3>
                <p className="mt-1.5 text-[14.5px] leading-relaxed text-fg-muted">{body}</p>
              </div>
            </motion.li>
          ))}
        </ul>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

const STEPS = [
  {
    n: '01',
    title: 'Create a credential',
    body: 'Your browser generates a random secret key and derives a commitment from it. The secret stays here, encrypted with your passphrase.',
    moves: 'commitment → issuer',
  },
  {
    n: '02',
    title: 'The issuer adds you',
    body: 'After checking your clearance in person, the issuer records your commitment with a level, group and expiry, then publishes a new member-list root.',
    moves: 'root → blockchain',
  },
  {
    n: '03',
    title: 'Build the proof',
    body: 'Your browser finds your place on the list, checks you meet the requirement, and runs the Circom circuit to produce a Groth16 proof.',
    moves: 'nothing leaves yet',
  },
  {
    n: '04',
    title: 'The gate verifies',
    body: 'The contract checks the proof, the list root and the one-time code, then grants your wallet a pass for 30 minutes.',
    moves: 'proof → contract',
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 border-t border-white/[0.05] bg-ink-950/40">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <motion.div {...fadeUp}>
          <SectionHeading eyebrow="How it works" title="From secret key to open gate in four steps">
            Each step moves as little information as possible. The tag under each step shows exactly what leaves your device.
          </SectionHeading>
        </motion.div>
        <ol className="relative mt-14 grid gap-px overflow-hidden rounded-2xl border border-white/[0.07] bg-white/[0.06] md:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.li key={s.n} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.07 }} className="flex flex-col bg-ink-850 p-6">
              <span className="font-mono text-[12px] text-violet-400">{s.n}</span>
              <h3 className="mt-5 text-[17px] font-semibold">{s.title}</h3>
              <p className="mt-2 flex-1 text-[14px] leading-relaxed text-fg-muted">{s.body}</p>
              <p className="mt-6 inline-flex w-fit items-center gap-1.5 rounded-md border border-white/[0.07] bg-ink-950/60 px-2 py-1 font-mono text-[11px] text-fg-subtle">
                <span className="size-1 rounded-full bg-azure-400" />
                {s.moves}
              </p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

function Routes() {
  const routes = [
    {
      icon: Layers,
      tag: 'Clearance route',
      title: 'I hold Level 3 or above',
      learns: 'Your level meets the minimum.',
      hidden: 'Your exact level, your name, your entry on the list.',
      code: 'level ≥ minLevel',
    },
    {
      icon: Users,
      tag: 'Membership route',
      title: 'I belong to Incident Response',
      learns: 'You are one of the group’s members.',
      hidden: 'Which member you are, your level, your name.',
      code: 'groupId == requiredGroup',
    },
  ];
  return (
    <section className="border-t border-white/[0.05]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <motion.div {...fadeUp}>
          <SectionHeading eyebrow="Two routes" title="One gate, two ways to prove you belong">
            A gate can accept a minimum clearance level, membership of a group, or either. Both use the same member list and the same
            one-time code, so a person cannot collect two passes in one window.
          </SectionHeading>
        </motion.div>
        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {routes.map(({ icon: Icon, tag, title, learns, hidden, code }, i) => (
            <motion.div key={tag} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.08 }} className={cx(i === 0 ? 'panel-focus' : 'panel', 'p-7')}>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[13px] font-medium text-fg-muted">
                  <Icon className="size-4 text-violet-400" /> {tag}
                </span>
                <code className="rounded-md bg-white/[0.04] px-2 py-1 text-[11.5px] text-azure-400">{code}</code>
              </div>
              <p className="mt-6 font-display text-[22px] font-semibold tracking-tight">“{title}”</p>
              <dl className="mt-6 space-y-3 text-[14px]">
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-fg-subtle">Gate learns</dt>
                  <dd className="text-fg">{learns}</dd>
                </div>
                <div className="flex gap-3">
                  <dt className="w-28 shrink-0 text-fg-subtle">Stays hidden</dt>
                  <dd className="text-fg-muted">{hidden}</dd>
                </div>
              </dl>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

const PRIVACY_ROWS = [
  ['Your name', 'Shown or stored', 'Never sent'],
  ['Staff number', 'Shown or stored', 'Never sent'],
  ['Exact clearance level', 'Shown', 'Only “meets the minimum”'],
  ['Which member you are', 'Known', 'Hidden among all members'],
  ['Link between visits', 'Every visit logged to you', 'Unlinkable one-time codes'],
  ['What a breach exposes', 'Identities and history', 'Proofs and hashes only'],
];

function Privacy() {
  return (
    <section id="privacy" className="scroll-mt-20 border-t border-white/[0.05] bg-ink-950/40">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <motion.div {...fadeUp}>
          <SectionHeading eyebrow="Privacy model" title="What the gate can and cannot learn">
            The guarantee comes from mathematics, not policy. A valid Groth16 proof convinces the verifier that the hidden inputs
            satisfy every constraint while revealing nothing else about them.
          </SectionHeading>
          <div className="mt-8 space-y-3 text-[14px] text-fg-muted">
            <p className="flex gap-3">
              <Lock className="mt-0.5 size-4 shrink-0 text-violet-400" />
              Your secret key is encrypted with AES-GCM under your passphrase and never leaves this browser.
            </p>
            <p className="flex gap-3">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-violet-400" />
              The issuer sees only a commitment, a Poseidon hash of 248 random bits that cannot be reversed.
            </p>
            <p className="flex gap-3">
              <Binary className="mt-0.5 size-4 shrink-0 text-violet-400" />
              The member list is published as a single Merkle root; the leaves reveal nothing without your secret.
            </p>
          </div>
        </motion.div>

        <motion.div {...fadeUp} className="panel overflow-hidden">
          <table className="w-full text-left text-[14px]">
            <thead>
              <tr className="border-b border-white/[0.07] text-[12px] uppercase tracking-[0.1em] text-fg-subtle">
                <th className="px-5 py-4 font-medium">Information</th>
                <th className="px-5 py-4 font-medium">Badge or login</th>
                <th className="px-5 py-4 font-medium text-violet-400">Clearance Gate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {PRIVACY_ROWS.map(([info, old, zk]) => (
                <tr key={info} className="transition-colors hover:bg-white/[0.015]">
                  <td className="px-5 py-3.5 text-fg">{info}</td>
                  <td className="px-5 py-3.5 text-fg-subtle">{old}</td>
                  <td className="px-5 py-3.5">
                    <span className="inline-flex items-center gap-2 text-fg">
                      <ShieldCheck className="size-3.5 shrink-0 text-ok-400" /> {zk}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

const STACK = [
  ['Circuits', 'Circom 2', 'Clearance and membership circuits with range-checked comparisons'],
  ['Proof system', 'Groth16 on BN254', '256-byte proofs, constant-time on-chain verification'],
  ['Hashing', 'Poseidon', 'SNARK-friendly hash for commitments, leaves and nullifiers'],
  ['Member list', 'Merkle tree, depth 16', 'Up to 65,536 members behind one 32-byte root'],
  ['Proving', 'SnarkJS (WASM)', 'Runs in the browser; witnesses never leave the device'],
  ['Contracts', 'Solidity + OpenZeppelin', 'AccessControl roles, Pausable, custom errors, events'],
  ['Chain access', 'Ethers.js v6 + MetaMask', 'Wallet sign-in and direct proof submission'],
  ['Backend', 'Node.js + Express', 'Relayer, member registry, rate limits, Zod validation'],
  ['Frontend', 'React + Vite + Tailwind', 'Framer Motion transitions, Lucide icons'],
  ['Dev network', 'Hardhat', 'Local chain for development, Sepolia configuration for testnet'],
];

function Technology() {
  return (
    <section id="technology" className="scroll-mt-20 border-t border-white/[0.05]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <motion.div {...fadeUp}>
          <SectionHeading eyebrow="Technology" title="Real cryptography, end to end">
            Nothing here is simulated. Every access decision is a Groth16 proof checked by a verifier contract generated from the
            circuit’s own verification key.
          </SectionHeading>
        </motion.div>
        <motion.dl {...fadeUp} className="mt-12 grid overflow-hidden rounded-2xl border border-white/[0.07] sm:grid-cols-2">
          {STACK.map(([k, v, d], i) => (
            <div
              key={k}
              className={cx(
                'flex gap-5 border-white/[0.06] p-5 transition-colors hover:bg-white/[0.015]',
                i < STACK.length - (STACK.length % 2 === 0 ? 2 : 1) && 'border-b',
                i % 2 === 0 && 'sm:border-r',
              )}
            >
              <dt className="w-28 shrink-0 pt-0.5 font-mono text-[11.5px] uppercase tracking-[0.08em] text-fg-subtle">{k}</dt>
              <dd>
                <p className="text-[15px] font-medium text-fg">{v}</p>
                <p className="mt-1 text-[13.5px] leading-relaxed text-fg-muted">{d}</p>
              </dd>
            </div>
          ))}
        </motion.dl>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

const FAQS = [
  [
    'What exactly is a zero-knowledge proof?',
    'A short piece of data that convinces a verifier a statement is true (“the hidden credential is on this list and its level is at least 3”) without revealing the hidden values. Checking it takes milliseconds; faking one is computationally infeasible.',
  ],
  [
    'Can the issuer tell who opened the gate?',
    'No. The issuer knows which commitment belongs to which person, but a proof only reveals the list root and a one-time code. The code is derived from your secret key, which the issuer never sees.',
  ],
  [
    'What stops someone reusing my proof?',
    'Each proof is bound to your wallet address and carries a one-time code for this gate and 30-minute window. The contract records the code; a second use is rejected, and a copied proof can only ever grant a pass to your wallet.',
  ],
  [
    'What happens if my credential is revoked?',
    'The issuer publishes a new member-list root without your entry. Proofs against the old root stop working after a 10-minute grace period, or immediately if the issuer chooses.',
  ],
  [
    'Why do I need a wallet?',
    'The pass is granted to a wallet address, and you sign a challenge with it to open the archive. By default the gate’s relayer pays the transaction fee, so your wallet doesn’t need funds.',
  ],
  [
    'Is this production-ready?',
    'It is a working university project with real circuits, contracts and tests, but it has not been audited, and its trusted setup was run by a single party. Both would need to change before real-world use.',
  ],
];

function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section id="faq" className="scroll-mt-20 border-t border-white/[0.05] bg-ink-950/40">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
        <motion.div {...fadeUp}>
          <SectionHeading eyebrow="FAQ" title="Questions people ask first" />
        </motion.div>
        <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
          {FAQS.map(([q, a], i) => {
            const isOpen = open === i;
            return (
              <div key={q}>
                <button
                  className="flex w-full items-center justify-between gap-6 py-5 text-left"
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  aria-expanded={isOpen}
                >
                  <span className={cx('text-[15.5px] font-medium transition-colors', isOpen ? 'text-fg' : 'text-fg/85')}>{q}</span>
                  <ChevronDown className={cx('size-4 shrink-0 text-fg-subtle transition-transform duration-300', isOpen && 'rotate-180 text-violet-400')} />
                </button>
                <motion.div initial={false} animate={{ height: isOpen ? 'auto' : 0, opacity: isOpen ? 1 : 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
                  <p className="pb-5 pr-10 text-[14.5px] leading-relaxed text-fg-muted">{a}</p>
                </motion.div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

function ClosingCta() {
  return (
    <section className="border-t border-white/[0.05]">
      <div className="mx-auto max-w-6xl px-5 py-24">
        <motion.div {...fadeUp} className="panel-focus relative overflow-hidden px-8 py-14 sm:px-14">
          <div className="pointer-events-none absolute -right-20 -top-24 size-80 rounded-full bg-azure-500/15 blur-[90px]" aria-hidden />
          <div className="pointer-events-none absolute inset-0 bg-grid opacity-40 mask-radial" aria-hidden />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="text-[30px] font-semibold leading-tight sm:text-[36px]">Ready to open the Operations Archive?</h2>
              <p className="mt-3 text-[15.5px] text-fg-muted">Create a credential, have it issued, and prove your clearance in under a minute.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button to="/app" size="lg" iconRight={ArrowRight}>Verify access</Button>
              <Button to="/app/credentials" size="lg" variant="secondary">Create a credential</Button>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
