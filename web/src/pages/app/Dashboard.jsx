import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, Blocks, Clock, GitBranch, History, KeyRound, Layers, ScanFace, ShieldCheck, Users, Wallet } from 'lucide-react';
import { useServiceConfig, useVault, useWallet } from '../../context/AppProviders.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, EmptyState, Hash, Spinner, cx } from '../../components/ui/index.js';
import { api } from '../../lib/api.js';
import { loadHistory } from '../../lib/history.js';
import { formatRemaining, formatWhen, shortAddress } from '../../lib/format.js';
import { useAsync } from '../../lib/useAsync.js';
import { credentialStatus, groupName } from '../../components/app/credentialStatus.js';

export function Dashboard() {
  const { config } = useServiceConfig();
  const gate = config?.gates?.find((g) => g.active) ?? config?.gates?.[0];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Member dashboard"
        title="Access overview"
        actions={
          <Button to="/app/verify" icon={ScanFace}>
            Verify access
          </Button>
        }
      >
        Prove you meet a gate’s requirement without revealing who you are. Everything below about you is read from this browser.
      </PageHeader>

      <StatusRow />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <MethodPicker gate={gate} groups={config?.groups} />
          <RecentActivity />
        </div>
        <div className="space-y-6">
          <ActivePass gate={gate} />
          <CredentialSummary groups={config?.groups} />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function StatusTile({ icon: Icon, label, value, tone = 'neutral', action, delay = 0 }) {
  const dot = { ok: 'bg-ok-400', warn: 'bg-warn-400', bad: 'bg-bad-400', neutral: 'bg-fg-subtle' }[tone];
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.35 }} className="panel flex flex-col p-4">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-[12.5px] text-fg-muted">
          <Icon className="size-3.5" /> {label}
        </span>
        <span className={cx('size-1.5 rounded-full', dot)} />
      </div>
      <p className="mt-3 truncate text-[15px] font-medium text-fg">{value}</p>
      {action && <div className="mt-2 text-[12.5px]">{action}</div>}
    </motion.div>
  );
}

function StatusRow() {
  const wallet = useWallet();
  const vault = useVault();
  const { status, config } = useServiceConfig();
  const tree = useAsync(() => api.tree(), [status], { enabled: status === 'ready' });

  const walletTile = !wallet.address
    ? { value: 'Not connected', tone: 'warn', action: <LinkButton onClick={wallet.connect}>{wallet.available ? 'Connect MetaMask' : 'Install MetaMask'}</LinkButton> }
    : wallet.wrongNetwork
      ? { value: shortAddress(wallet.address), tone: 'warn', action: <LinkButton onClick={wallet.fixNetwork}>Switch to {config?.network?.name ?? 'the gate network'}</LinkButton> }
      : { value: shortAddress(wallet.address), tone: 'ok', action: <span className="text-fg-subtle">Receives your passes</span> };

  const vaultTile = {
    none: { value: 'Not set up', tone: 'warn', action: <Link to="/app/credentials" className="text-violet-400 hover:underline">Create vault</Link> },
    locked: { value: 'Locked', tone: 'neutral', action: <Link to="/app/credentials" className="text-violet-400 hover:underline">Unlock</Link> },
    unlocked: { value: `${vault.credentials.length} credential${vault.credentials.length === 1 ? '' : 's'}`, tone: 'ok', action: <span className="text-fg-subtle">Unlocked in this tab</span> },
  }[vault.state];

  let treeTile;
  if (status !== 'ready') treeTile = { value: 'Unavailable', tone: 'bad', action: <span className="text-fg-subtle">Service offline</span> };
  else if (tree.status === 'loading') treeTile = { value: <Spinner className="size-4 text-fg-subtle" />, tone: 'neutral' };
  else if (tree.error) treeTile = { value: 'Unavailable', tone: 'bad', action: <span className="text-fg-subtle">{tree.error.message}</span> };
  else treeTile = { value: `${tree.data.memberCount} members`, tone: tree.data.inSync ? 'ok' : 'warn', action: tree.data.root ? <Hash value={tree.data.root} copy={false} className="!text-[11.5px] text-fg-subtle" /> : null };

  const contractTile =
    status === 'ready'
      ? { value: config.contractName ?? 'ClearanceGate', tone: config.paused ? 'warn' : 'ok', action: <span className="font-mono text-[11.5px] text-fg-subtle">{config.paused ? 'Paused' : shortAddress(config.contractAddress)}</span> }
      : { value: 'Unavailable', tone: 'bad', action: <span className="text-fg-subtle">Service offline</span> };

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatusTile icon={Wallet} label="Wallet" {...walletTile} />
      <StatusTile icon={KeyRound} label="Credential vault" {...vaultTile} delay={0.04} />
      <StatusTile icon={GitBranch} label="Member list" {...treeTile} delay={0.08} />
      <StatusTile icon={Blocks} label="Gate contract" {...contractTile} delay={0.12} />
    </div>
  );
}

function LinkButton({ children, onClick }) {
  return (
    <button onClick={onClick} className="text-violet-400 hover:underline">
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------

function MethodPicker({ gate, groups }) {
  const methods = [
    {
      route: 'clearance',
      icon: Layers,
      title: 'Security clearance',
      claim: gate?.minLevel ? `I hold Level ${gate.minLevel} or above` : 'Not accepted by this gate',
      learns: 'Gate learns you meet the minimum, not your exact level.',
      enabled: !!gate?.minLevel,
    },
    {
      route: 'membership',
      icon: Users,
      title: 'Group membership',
      claim: gate?.groupId ? `I belong to ${groupName(groups, gate.groupId)}` : 'Not accepted by this gate',
      learns: 'Gate learns you are a member, not which one.',
      enabled: !!gate?.groupId,
    },
  ];
  return (
    <section className="panel p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold">Start a verification</h2>
          <p className="mt-1 text-[13.5px] text-fg-muted">
            {gate ? (
              <>
                <span className="text-fg">{gate.name}</span> opens with either proof.
              </>
            ) : (
              'Gate details load from the gate service.'
            )}
          </p>
        </div>
        {gate && <Badge tone={gate.active ? 'ok' : 'warn'} dot>{gate.active ? 'Gate open' : 'Gate closed'}</Badge>}
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {methods.map(({ route, icon: Icon, title, claim, learns, enabled }) => (
          <Link
            key={route}
            to={`/app/verify?route=${route}`}
            aria-disabled={!enabled}
            className={cx(
              'group relative rounded-xl border p-5 transition-all duration-200',
              enabled
                ? 'border-white/[0.08] bg-white/[0.02] hover:-translate-y-0.5 hover:border-violet-500/40 hover:bg-violet-500/[0.04] hover:shadow-[0_12px_30px_-18px_rgb(139_108_255/0.6)]'
                : 'pointer-events-none border-white/[0.05] opacity-50',
            )}
          >
            <div className="flex items-center justify-between">
              <div className="grid size-9 place-items-center rounded-lg border border-white/[0.08] bg-ink-950/50 text-violet-400">
                <Icon className="size-4" />
              </div>
              <ArrowUpRight className="size-4 text-fg-subtle transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-400" />
            </div>
            <p className="mt-4 text-[12.5px] text-fg-muted">{title}</p>
            <p className="mt-1 text-[15.5px] font-semibold text-fg">{claim}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-fg-subtle">{learns}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

function useHistory() {
  const [items, setItems] = useState(loadHistory);
  useEffect(() => {
    const on = () => setItems(loadHistory());
    window.addEventListener('zkgate:history', on);
    window.addEventListener('storage', on);
    return () => {
      window.removeEventListener('zkgate:history', on);
      window.removeEventListener('storage', on);
    };
  }, []);
  return items;
}

const RESULT_BADGE = {
  granted: ['ok', 'Granted'],
  refused: ['warn', 'Not sent'],
  rejected: ['bad', 'Rejected'],
  error: ['bad', 'Failed'],
};

function RecentActivity() {
  const history = useHistory();
  return (
    <section className="panel">
      <div className="flex items-center justify-between px-6 pt-5">
        <div>
          <h2 className="text-[17px] font-semibold">Recent activity</h2>
          <p className="mt-1 text-[13px] text-fg-muted">Your access history. Kept only in this browser; the gate keeps no history about you.</p>
        </div>
        <History className="size-4 text-fg-subtle" />
      </div>
      {history.length === 0 ? (
        <EmptyState icon={ScanFace} title="No verifications yet" action={<Button to="/app/verify" size="sm" variant="secondary" iconRight={ArrowRight}>Verify access</Button>}>
          Each proof you build and its result will appear here.
        </EmptyState>
      ) : (
        <ul className="mt-4 divide-y divide-white/[0.05] border-t border-white/[0.06]">
          {history.slice(0, 8).map((h) => {
            const [tone, label] = RESULT_BADGE[h.result] ?? RESULT_BADGE.error;
            return (
              <li key={h.id}>
                <Link to={`/app/activity/${h.id}`} className="grid grid-cols-[1fr_auto] items-center gap-4 px-6 py-3.5 transition-colors hover:bg-white/[0.02] sm:grid-cols-[140px_1fr_auto_auto]">
                  <span className="text-[13px] text-fg-muted">{formatWhen(h.at)}</span>
                  <span className="hidden font-mono text-[12.5px] text-fg sm:block">{h.claim}</span>
                  <span className="hidden sm:block">{h.txHash ? <Hash value={h.txHash} copy={false} className="!text-[12px] text-fg-subtle" /> : <span className="text-[12px] text-fg-subtle">Not submitted</span>}</span>
                  <Badge tone={tone}>{label}</Badge>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------

function ActivePass({ gate }) {
  const wallet = useWallet();
  const { status } = useServiceConfig();
  const passes = useAsync(() => api.passes(wallet.address), [wallet.address, status], { enabled: !!wallet.address && status === 'ready' });
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);
  const pass = useMemo(() => passes.data?.passes?.find((p) => p.gateId === gate?.id && p.validUntil * 1000 > Date.now()), [passes.data, gate]);

  return (
    <section className={cx(pass ? 'panel-focus' : 'panel', 'p-5')}>
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Active pass</h2>
        <Clock className="size-4 text-fg-subtle" />
      </div>
      {!wallet.address ? (
        <p className="mt-3 text-[13.5px] leading-relaxed text-fg-muted">Connect a wallet to see passes granted to it.</p>
      ) : passes.status === 'loading' ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-fg-subtle">
          <Spinner /> Checking the contract…
        </div>
      ) : pass ? (
        <div className="mt-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-ok-400" />
            <p className="text-[16px] font-semibold">{gate.name}</p>
          </div>
          <p className="mt-1 text-[13px] text-fg-muted">{formatRemaining(pass.validUntil)} · until {formatWhen(pass.validUntil * 1000)}</p>
          <Button to="/app/archive" size="sm" className="mt-4 w-full" iconRight={ArrowRight}>
            Open archive
          </Button>
        </div>
      ) : (
        <p className="mt-3 text-[13.5px] leading-relaxed text-fg-muted">
          {passes.error ? passes.error.message : 'No active pass for this wallet. A successful proof grants one for 30 minutes.'}
        </p>
      )}
    </section>
  );
}

function CredentialSummary({ groups }) {
  const vault = useVault();
  return (
    <section className="panel p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold">Credentials</h2>
        <Link to="/app/credentials" className="text-[12.5px] text-violet-400 hover:underline">
          Manage
        </Link>
      </div>
      {vault.state !== 'unlocked' ? (
        <p className="mt-3 text-[13.5px] leading-relaxed text-fg-muted">
          {vault.state === 'none' ? 'You have no credential vault in this browser yet.' : 'Your vault is locked. Unlock it to see your credentials.'}
        </p>
      ) : vault.credentials.length === 0 ? (
        <p className="mt-3 text-[13.5px] leading-relaxed text-fg-muted">No credentials yet. Create one and send its commitment to your issuer.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {vault.credentials.slice(0, 4).map((c) => {
            const st = credentialStatus(c);
            return (
              <li key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.015] px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[13.5px] font-medium">{c.issued ? `Level ${c.issued.level}, ${groupName(groups, c.issued.groupId)}` : c.label}</p>
                  <Hash value={c.commitment} copy={false} className="!text-[11.5px] text-fg-subtle" />
                </div>
                <Badge tone={st.tone}>{st.label}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
