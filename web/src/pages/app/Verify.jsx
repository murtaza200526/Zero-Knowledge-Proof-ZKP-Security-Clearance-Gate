import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Cpu, Layers, Radio, Send, Users, Wallet, X } from 'lucide-react';
import { Interface } from 'ethers';
import {
  MerkleTree,
  ROUTES,
  PUBLIC_SIGNALS,
  buildCircuitInput,
  checkRequirement,
  credentialLeaf,
  currentEpoch,
  nullifierHash as computeNullifier,
  toHex,
  toSolidityProof,
} from '@zkgate/core';
import { useServiceConfig, useVault, useWallet } from '../../context/AppProviders.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { PrivacyLedger } from '../../components/PrivacyLedger.jsx';
import { VaultGate } from '../../components/app/VaultGate.jsx';
import { ResultPanel } from '../../components/app/ResultPanel.jsx';
import { credentialStatus, groupName } from '../../components/app/credentialStatus.js';
import { Badge, Button, EmptyState, Hash, Notice, Spinner, Stepper, cx } from '../../components/ui/index.js';
import { api } from '../../lib/api.js';
import { generateProof } from '../../lib/prover.js';
import { gateContract, explainWalletError } from '../../lib/wallet.js';
import { CONTRACT_ERRORS, GATE_ABI } from '../../lib/contract.js';
import { addHistory } from '../../lib/history.js';
import { claimLabel, formatDate, formatWhen, shortAddress } from '../../lib/format.js';

const STEPS = ['Claim', 'Credential', 'Proof', 'Result'];

const STAGES = [
  ['unlock', 'Credential unlocked'],
  ['requirement', 'Requirement checked on this device'],
  ['list', 'Found on the member list'],
  ['prove', 'Proof built in your browser'],
  ['submit', 'Proof checked by the gate contract'],
];

const REFUSAL_TEXT = {
  'level-too-low': (c, g) => `This credential is Level ${c.issued.level} and the gate needs Level ${g.minLevel} or above.`,
  'wrong-group': (c, g, groups) => `This credential belongs to ${groupName(groups, c.issued.groupId)} and the gate needs ${groupName(groups, g.groupId)}.`,
  expired: (c) => `This credential expires on ${formatDate(c.issued.expiry)}, before the end of the current 30-minute window.`,
  'not-issued': () => 'This credential has not been issued yet.',
  'route-disabled': () => 'This gate does not accept this kind of proof.',
};

const gateIface = new Interface(GATE_ABI);

export function Verify() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { config, status: serviceStatus } = useServiceConfig();
  const wallet = useWallet();
  const vault = useVault();

  const [step, setStep] = useState(0);
  const [route, setRoute] = useState(params.get('route') === 'membership' ? 'membership' : 'clearance');
  const [gateId, setGateId] = useState(null);
  const [credId, setCredId] = useState(null);
  const [mode, setMode] = useState('relay');
  const [stages, setStages] = useState({});
  const [failure, setFailure] = useState(null);
  const [publicData, setPublicData] = useState({});
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState(null);
  const [refusal, setRefusal] = useState(null);
  const [logEntry, setLogEntry] = useState(null);
  const running = useRef(false);

  const gates = config?.gates ?? [];
  const gate = gates.find((g) => g.id === gateId) ?? gates.find((g) => g.active) ?? gates[0];
  const credential = vault.credentials.find((c) => c.id === credId);
  const claim = gate ? claimLabel({ route, gate, groups: config?.groups }) : null;

  const ledgerPrivate = route === 'clearance'
    ? ['Secret key', 'Exact level', 'Group', 'Expiry date', 'Position on list']
    : ['Secret key', 'Clearance level', 'Which member', 'Expiry date', 'Position on list'];

  const ledgerPublic = useMemo(() => {
    if (step === 0 || !gate) return [];
    const items = [
      { label: 'Claim', value: claim },
      { label: 'Gate', value: gate.slug ?? gate.name },
    ];
    if (publicData.root) items.push({ label: 'Member list root', value: publicData.root, hash: true });
    if (publicData.nullifier) items.push({ label: 'One-time code', value: publicData.nullifier, hash: true });
    if (publicData.recipient) items.push({ label: 'Pass holder', value: shortAddress(publicData.recipient) });
    if (publicData.proof) items.push({ label: 'Proof', value: 'Groth16, 256 bytes' });
    return items;
  }, [step, gate, claim, publicData]);

  const setStage = (key, state, extra) => setStages((s) => ({ ...s, [key]: { state, ...extra } }));

  function record(entry) {
    const saved = addHistory({ route, gateId: gate.id, gateName: gate.name, claim, ...entry });
    return saved;
  }

  async function run() {
    if (running.current || !credential || !gate) return;
    running.current = true;
    setStep(2);
    setStages({});
    setFailure(null);
    setPublicData({});
    setSent(false);
    setResult(null);
    setRefusal(null);
    setLogEntry(null);

    let stage = 'unlock';
    let sentNullifier = null;
    try {
      setStage('unlock', 'done');

      // 1. Requirement pre-check. If it fails, nothing is built or sent.
      stage = 'requirement';
      setStage('requirement', 'active');
      const epoch = currentEpoch();
      const check = checkRequirement({ credential, gate, route, epoch });
      if (!check.ok) {
        setStage('requirement', 'failed');
        const text = (REFUSAL_TEXT[check.reason] ?? (() => 'This credential cannot satisfy the gate.'))(credential, gate, config.groups);
        setRefusal({ reason: check.reason, text });
        record({ result: 'refused', proofStatus: 'not-built', explanation: `${text} No proof was sent, so the gate doesn’t know you tried.` });
        setStep(3);
        return;
      }
      setStage('requirement', 'done');

      // 2. Download the published leaves and locate our own leaf locally.
      stage = 'list';
      setStage('list', 'active');
      const treeData = await api.tree();
      if (!treeData.inSync || !treeData.root) {
        throw new StageError('The member list on the server does not match the one on the blockchain yet. Ask your issuer to publish the latest root.');
      }
      const tree = new MerkleTree(treeData.leaves, treeData.depth);
      if (toHex(tree.root) !== treeData.root) throw new StageError('The member list failed its integrity check: its root does not match the contract.');
      const leaf = credentialLeaf({ identityCommitment: credential.commitment, ...credential.issued });
      const index = tree.indexOf(leaf);
      if (index < 0) throw new StageError('Your credential is not on the current member list. It may have been revoked, or the issuer has not published it yet.');
      const merkleProof = tree.proof(index);
      const root = toHex(tree.root);
      setPublicData((d) => ({ ...d, root }));
      setStage('list', 'done', { note: `${treeData.memberCount} members` });

      // 3. Build the Groth16 proof in this tab.
      stage = 'prove';
      if (!wallet.address) throw new StageError('Connect a wallet first. The pass is granted to your wallet address.');
      setStage('prove', 'active', { note: 'Loading circuit…' });
      const input = buildCircuitInput({ secret: credential.secret, issued: credential.issued, merkleProof, root, route, gate, epoch, recipient: wallet.address });
      const { proof, publicSignals, ms } = await generateProof({
        circuit: route,
        input,
        onStage: (s) => setStage('prove', 'active', { note: s === 'proving' ? 'Computing witness and proof…' : s === 'self-check' ? 'Self-checking…' : 'Loading circuit…' }),
      });
      const nullifier = toHex(publicSignals[PUBLIC_SIGNALS.nullifierHash]);
      if (BigInt(publicSignals[PUBLIC_SIGNALS.nullifierHash]) !== computeNullifier(credential.secret, gate.id, epoch)) {
        throw new StageError('The proof’s one-time code does not match the expected value.');
      }
      sentNullifier = nullifier;
      setPublicData((d) => ({ ...d, nullifier, recipient: wallet.address, proof: true }));
      setStage('prove', 'done', { note: `${(ms / 1000).toFixed(1)} s` });

      // 4. Submit for on-chain verification.
      stage = 'submit';
      setStage('submit', 'active', { note: mode === 'relay' ? 'Sending to the gate relayer…' : 'Confirm in your wallet…' });
      setSent(true);
      let outcome;
      if (mode === 'relay') {
        outcome = await api.relay({ route, gateId: gate.id, proof, publicSignals });
      } else {
        outcome = await submitFromWallet({ config, gate, route, publicSignals, proof, wallet, onNote: (note) => setStage('submit', 'active', { note }) });
      }
      setStage('submit', 'done');

      const explanation =
        route === 'clearance'
          ? `You proved that you hold Level ${gate.minLevel} or above. The gate doesn’t know your name, your exact level or which member you are.`
          : `You proved that you belong to ${groupName(config.groups, gate.groupId)}. The gate doesn’t know which member you are or your clearance level.`;
      const entry = record({ result: 'granted', proofStatus: 'verified', explanation, txHash: outcome.txHash, nullifierHash: nullifier, validUntil: outcome.validUntil, via: mode, proveMs: ms });
      setResult(entry);
      setStep(3);
    } catch (err) {
      const message = err instanceof StageError ? err.message : err?.message ?? 'Something went wrong.';
      setStage(stage, 'failed');
      setFailure({ stage, message, code: err?.code });
      if (stage === 'submit') {
        record({ result: 'rejected', proofStatus: 'rejected', explanation: message, nullifierHash: sentNullifier, via: mode });
      }
    } finally {
      running.current = false;
    }
  }

  async function showLog() {
    try {
      setLogEntry({ loading: true });
      const data = await api.logEntry(result.nullifierHash);
      setLogEntry({ data });
    } catch (err) {
      setLogEntry({ error: err.message });
    }
  }

  const restart = () => {
    setStep(1);
    setStages({});
    setFailure(null);
    setResult(null);
    setRefusal(null);
    setSent(false);
    setPublicData({});
    setLogEntry(null);
  };

  const offline = serviceStatus !== 'ready' && serviceStatus !== 'refreshing';

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow={gate?.name ?? 'Verify access'} title={STEP_TITLES[step](result, refusal)}>
        {STEP_SUBTITLES[step](gate, result, refusal)}
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <div className="mb-8">
            <Stepper steps={STEPS} current={step} />
          </div>

          {offline ? (
            <div className="panel">
              <EmptyState icon={Radio} title="The gate service is offline">
                Verification needs the gate’s configuration, member list and relayer. Start the backend and this page will connect automatically.
              </EmptyState>
            </div>
          ) : !gate ? (
            <div className="panel">
              <EmptyState icon={CircleAlert} title="No gates are configured">
                An administrator needs to configure a gate on the contract first.
              </EmptyState>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.25 }}>
                {step === 0 && (
                  <ClaimStep gates={gates} gate={gate} setGateId={setGateId} route={route} setRoute={setRoute} groups={config.groups} onNext={() => setStep(1)} onBack={() => navigate('/app')} />
                )}
                {step === 1 && (
                  <CredentialStep
                    gate={gate}
                    route={route}
                    groups={config.groups}
                    credId={credId}
                    setCredId={setCredId}
                    mode={mode}
                    setMode={setMode}
                    wallet={wallet}
                    onNext={run}
                    onBack={() => setStep(0)}
                  />
                )}
                {step === 2 && <ProofStep stages={stages} failure={failure} onRetry={run} onBack={restart} />}
                {step === 3 && refusal && <RefusedPanel credential={credential} gate={gate} route={route} groups={config.groups} text={refusal.text} onRetry={restart} />}
                {step === 3 && result && (
                  <div className="space-y-6">
                    <ResultPanel entry={result} onRetry={restart} onShowLog={showLog} explorerUrl={config.network?.explorerUrl} />
                    {logEntry && <LogPreview state={logEntry} onClose={() => setLogEntry(null)} />}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </div>

        <PrivacyLedger privateItems={ledgerPrivate} publicItems={refusal ? [] : ledgerPublic} sent={sent} emptyText={refusal ? 'Nothing was sent.' : undefined} />
      </div>
    </div>
  );
}

class StageError extends Error {}

const STEP_TITLES = [
  () => 'What do you want to prove?',
  () => 'Choose a credential',
  () => 'Checking your proof',
  (result, refusal) => (refusal ? 'This credential won’t open the gate' : result?.result === 'granted' ? 'Verification complete' : 'Verification result'),
];

const STEP_SUBTITLES = [
  (gate) => (gate ? `Either proof opens ${gate.name}. Pick the one you want to use.` : ''),
  () => 'Credentials are stored in this browser and unlocked by you.',
  () => 'The proof is built here and then checked by the gate contract. Your credential never leaves this device.',
  () => '',
];

// ---------------------------------------------------------------------------

function RadioCard({ selected, onSelect, disabled, children }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cx(
        'flex w-full items-start gap-4 rounded-xl border p-5 text-left transition-all duration-200',
        selected
          ? 'border-violet-500/60 bg-violet-500/[0.07] shadow-[0_0_0_3px_rgb(139_108_255/0.12)]'
          : 'border-white/[0.08] bg-white/[0.015] hover:border-white/[0.16] hover:bg-white/[0.03]',
        disabled && 'cursor-not-allowed opacity-50 hover:border-white/[0.08] hover:bg-white/[0.015]',
      )}
    >
      <span className={cx('mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-2 transition-colors', selected ? 'border-violet-400' : 'border-white/20')}>
        {selected && <span className="size-2 rounded-full bg-violet-400" />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

function ClaimStep({ gates, gate, setGateId, route, setRoute, groups, onNext, onBack }) {
  const options = [
    { route: 'clearance', icon: Layers, enabled: !!gate.minLevel, title: `I hold Level ${gate.minLevel || '–'} clearance or above`, body: 'The gate learns that you meet the minimum. It doesn’t learn your exact level.' },
    { route: 'membership', icon: Users, enabled: !!gate.groupId, title: `I belong to ${groupName(groups, gate.groupId)}`, body: 'The gate learns that you’re one of the group’s members. It doesn’t learn which one.' },
  ];
  const chosen = options.find((o) => o.route === route);
  return (
    <div className="space-y-6">
      {gates.length > 1 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Gate">
          {gates.map((g) => (
            <button
              key={g.id}
              onClick={() => setGateId(g.id)}
              className={cx('rounded-lg border px-3 py-1.5 text-[13px]', g.id === gate.id ? 'border-violet-500/50 bg-violet-500/10 text-fg' : 'border-white/10 text-fg-muted hover:text-fg')}
            >
              {g.name}
            </button>
          ))}
        </div>
      )}
      <div className="space-y-3" role="radiogroup" aria-label="What to prove">
        {options.map(({ route: r, icon: Icon, enabled, title, body }) => (
          <RadioCard key={r} selected={route === r} disabled={!enabled} onSelect={() => setRoute(r)}>
            <span className="flex items-center gap-2 text-[15px] font-semibold text-fg">
              <Icon className="size-4 text-violet-400" /> {enabled ? title : `${r === 'clearance' ? 'Clearance' : 'Membership'} proofs are not accepted here`}
            </span>
            <span className="mt-1.5 block text-[13.5px] leading-relaxed text-fg-muted">{body}</span>
          </RadioCard>
        ))}
      </div>
      <Actions>
        <Button onClick={onNext} disabled={!chosen?.enabled || !gate.active} iconRight={ArrowRight}>
          Choose credential
        </Button>
        <Button variant="ghost" onClick={onBack}>Back</Button>
        {!gate.active && <span className="text-[13px] text-warn-400">This gate is currently closed.</span>}
      </Actions>
    </div>
  );
}

function CredentialStep({ gate, route, groups, credId, setCredId, mode, setMode, wallet, onNext, onBack }) {
  const vault = useVault();
  const creds = vault.credentials;
  const selected = creds.find((c) => c.id === credId);
  const walletReady = wallet.address && (mode === 'relay' || !wallet.wrongNetwork);

  return (
    <VaultGate compact>
      <div className="space-y-6">
        {creds.length === 0 ? (
          <div className="panel">
            <EmptyState icon={Wallet} title="No credentials in this browser" action={<Button to="/app/credentials" size="sm">Create a credential</Button>}>
              Create a credential, send its commitment to your issuer, and come back once it has been issued.
            </EmptyState>
          </div>
        ) : (
          <div className="space-y-3" role="radiogroup" aria-label="Credential">
            {creds.map((c) => {
              const st = credentialStatus(c);
              const usable = st.key === 'active';
              const meets = usable && (route === 'clearance' ? c.issued.level >= gate.minLevel : c.issued.groupId === gate.groupId);
              return (
                <RadioCard key={c.id} selected={credId === c.id} disabled={!usable} onSelect={() => setCredId(c.id)}>
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-fg">{c.issued ? `Level ${c.issued.level}, ${groupName(groups, c.issued.groupId)}` : c.label}</span>
                    {usable ? (
                      <span className={cx('text-[12px]', meets ? 'text-fg-subtle' : 'text-warn-400')}>{meets ? 'Meets requirement' : 'Below requirement'}</span>
                    ) : (
                      <Badge tone={st.tone}>{st.label}</Badge>
                    )}
                  </span>
                  <span className="mt-1 block text-[13.5px] text-fg-muted">{c.issued ? `Expires ${formatDate(c.issued.expiry)}` : 'Send the commitment to your issuer, then check its status.'}</span>
                  <span className="mt-3 flex items-center gap-2 text-[12px] text-fg-subtle">
                    Commitment <Hash value={c.commitment} copy={false} className="!text-[12px]" />
                  </span>
                </RadioCard>
              );
            })}
          </div>
        )}

        <div className="panel p-5">
          <p className="text-[13.5px] font-medium">Submit the proof through</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Submission">
            {[
              ['relay', Send, 'Gate relayer', 'Recommended. The relayer pays the fee; you only need a wallet address.'],
              ['wallet', Wallet, 'My wallet', 'You sign and pay for the transaction in MetaMask.'],
            ].map(([key, Icon, title, body]) => (
              <button
                key={key}
                role="radio"
                aria-checked={mode === key}
                onClick={() => setMode(key)}
                className={cx('rounded-lg border p-3.5 text-left transition-colors', mode === key ? 'border-violet-500/50 bg-violet-500/[0.06]' : 'border-white/[0.08] hover:border-white/[0.15]')}
              >
                <span className="flex items-center gap-2 text-[13.5px] font-medium">
                  <Icon className="size-3.5 text-violet-400" /> {title}
                </span>
                <span className="mt-1 block text-[12.5px] leading-relaxed text-fg-muted">{body}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4 text-[13px]">
            <span className="text-fg-muted">
              Pass holder: {wallet.address ? <span className="font-mono text-fg">{shortAddress(wallet.address)}</span> : <span className="text-warn-400">no wallet connected</span>}
            </span>
            {!wallet.address ? (
              <Button size="sm" variant="secondary" icon={Wallet} onClick={wallet.connect} loading={wallet.status === 'connecting'}>
                Connect wallet
              </Button>
            ) : mode === 'wallet' && wallet.wrongNetwork ? (
              <Button size="sm" variant="secondary" onClick={wallet.fixNetwork}>Switch network</Button>
            ) : null}
          </div>
          {wallet.error && <Notice tone="bad" className="mt-3">{wallet.error.message}</Notice>}
        </div>

        <Actions>
          <Button onClick={onNext} disabled={!selected || !walletReady} icon={Cpu}>
            Build proof
          </Button>
          <Button variant="ghost" onClick={onBack}>Back</Button>
        </Actions>
      </div>
    </VaultGate>
  );
}

function ProofStep({ stages, failure, onRetry, onBack }) {
  const doneCount = STAGES.filter(([k]) => stages[k]?.state === 'done').length;
  const pct = failure ? (doneCount / STAGES.length) * 100 : Math.max(6, ((doneCount + 0.5) / STAGES.length) * 100);
  return (
    <div className="space-y-6">
      <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
        <motion.div
          className={cx('h-full rounded-full', failure ? 'bg-bad-500' : 'bg-[linear-gradient(90deg,var(--color-violet-500),var(--color-azure-500))]')}
          animate={{ width: `${Math.min(pct, 100)}%` }}
          transition={{ duration: 0.5, ease: 'easeOut' }}
        />
      </div>
      <ol className="panel divide-y divide-white/[0.06]">
        {STAGES.map(([key, label]) => {
          const s = stages[key]?.state ?? 'pending';
          return (
            <li key={key} className="flex items-center gap-4 px-5 py-4">
              <span
                className={cx(
                  'grid size-6 shrink-0 place-items-center rounded-full',
                  s === 'done' && 'bg-ok-500/15 text-ok-400',
                  s === 'failed' && 'bg-bad-500/15 text-bad-400',
                  s === 'active' && 'text-violet-400',
                  s === 'pending' && 'ring-1 ring-white/12 text-fg-subtle',
                )}
              >
                {s === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : s === 'failed' ? <X className="size-3.5" strokeWidth={3} /> : s === 'active' ? <Spinner className="size-5" /> : null}
              </span>
              <span className={cx('flex-1 text-[14px]', s === 'pending' ? 'text-fg-subtle' : s === 'active' ? 'font-medium text-fg' : 'text-fg')}>{label}</span>
              {stages[key]?.note && <span className="text-[12.5px] text-fg-subtle">{stages[key].note}</span>}
            </li>
          );
        })}
      </ol>
      {failure && (
        <Notice
          tone="bad"
          title={failure.stage === 'submit' ? 'The gate rejected the proof' : 'Verification stopped'}
        >
          {failure.message}
          {failure.stage !== 'submit' && failure.stage !== 'prove' && ' Nothing was sent to the gate.'}
        </Notice>
      )}
      {failure && (
        <Actions>
          <Button onClick={onRetry}>Try again</Button>
          <Button variant="ghost" icon={ArrowLeft} onClick={onBack}>Choose another credential</Button>
        </Actions>
      )}
    </div>
  );
}

function RefusedPanel({ credential, gate, route, groups, text, onRetry }) {
  const needs = route === 'clearance' ? `Level ${gate.minLevel} or above` : groupName(groups, gate.groupId);
  const has = route === 'clearance' ? `Level ${credential.issued?.level ?? '?'}` : groupName(groups, credential.issued?.groupId);
  return (
    <div className="space-y-6">
      <Badge tone="bad">Requirement not met</Badge>
      <p className="max-w-xl text-[15.5px] leading-relaxed text-fg-muted">
        {text} <span className="text-fg">No proof was sent, so the gate doesn’t know you tried.</span>
      </p>
      <dl className="panel divide-y divide-white/[0.06]">
        <div className="flex justify-between px-5 py-3.5 text-[14px]">
          <dt className="text-fg-muted">The gate needs</dt>
          <dd className="font-medium">{needs}</dd>
        </div>
        <div className="flex justify-between px-5 py-3.5 text-[14px]">
          <dt className="text-fg-muted">This credential has</dt>
          <dd className="font-medium text-bad-400">{has}</dd>
        </div>
      </dl>
      <Actions>
        <Button onClick={onRetry}>Choose another credential</Button>
        <Button variant="ghost" to="/app">Leave</Button>
      </Actions>
    </div>
  );
}

function LogPreview({ state, onClose }) {
  return (
    <div className="panel p-5">
      <div className="flex items-center justify-between">
        <h3 className="text-[15px] font-semibold">What the gate logged</h3>
        <button onClick={onClose} className="rounded p-1 text-fg-subtle hover:text-fg" aria-label="Close">
          <X className="size-4" />
        </button>
      </div>
      {state.loading ? (
        <div className="mt-4 flex items-center gap-2 text-[13px] text-fg-subtle"><Spinner /> Loading…</div>
      ) : state.error ? (
        <Notice tone="bad" className="mt-4">{state.error}</Notice>
      ) : (
        <>
          <dl className="mt-4 grid gap-3 font-mono text-[12.5px] sm:grid-cols-2">
            <LogField k="time" v={formatWhen(state.data.createdAt)} />
            <LogField k="claim" v={state.data.claim} />
            <LogField k="one-time code" v={<Hash value={state.data.nullifierHash} />} />
            <LogField k="result" v={state.data.result} />
            <LogField k="transaction" v={state.data.txHash ? <Hash value={state.data.txHash} /> : 'not submitted'} />
            <LogField k="submitted via" v={state.data.via} />
          </dl>
          <p className="mt-4 text-[13px] text-fg-muted">That is the whole record. There is no name, staff number, level, IP address or member-list position in it.</p>
        </>
      )}
    </div>
  );
}

function LogField({ k, v }) {
  return (
    <div className="rounded-lg border border-white/[0.06] bg-ink-950/50 px-3 py-2.5">
      <dt className="text-[11px] uppercase tracking-[0.08em] text-fg-subtle">{k}</dt>
      <dd className="mt-1 text-fg">{v}</dd>
    </div>
  );
}

function Actions({ children }) {
  return <div className="flex flex-wrap items-center gap-3 pt-2">{children}</div>;
}

// ---------------------------------------------------------------------------

async function submitFromWallet({ config, gate, route, publicSignals, proof, wallet, onNote }) {
  if (wallet.wrongNetwork) throw new StageError(`Switch your wallet to ${config.network?.name ?? 'the gate network'} first.`);
  const { pA, pB, pC } = toSolidityProof(proof);
  const p = publicSignals;
  try {
    const contract = await gateContract(config.contractAddress);
    const tx = await contract.verifyAccess(
      ROUTES[route],
      gate.id,
      p[PUBLIC_SIGNALS.root],
      p[PUBLIC_SIGNALS.epoch],
      p[PUBLIC_SIGNALS.nullifierHash],
      wallet.address,
      pA,
      pB,
      pC,
    );
    onNote('Waiting for confirmation…');
    const receipt = await tx.wait();
    const granted = receipt.logs.map((l) => { try { return gateIface.parseLog(l); } catch { return null; } }).find((e) => e?.name === 'AccessGranted');
    return { txHash: receipt.hash, validUntil: granted ? Number(granted.args.validUntil) : null };
  } catch (err) {
    const data = err?.data ?? err?.info?.error?.data ?? err?.error?.data;
    if (data) {
      try {
        const parsed = gateIface.parseError(data);
        if (parsed) throw new StageError(CONTRACT_ERRORS[parsed.name] ?? `The contract reverted with ${parsed.name}.`);
      } catch (inner) {
        if (inner instanceof StageError) throw inner;
      }
    }
    throw new StageError(explainWalletError(err).message);
  }
}
