import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, Download, KeyRound, Lock, Plus, RefreshCw, Send, Trash2, Check } from 'lucide-react';
import { useServiceConfig, useVault } from '../../context/AppProviders.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { PrivacyLedger } from '../../components/PrivacyLedger.jsx';
import { VaultGate } from '../../components/app/VaultGate.jsx';
import { credentialStatus, groupName } from '../../components/app/credentialStatus.js';
import { Badge, Button, EmptyState, Field, Hash, Notice } from '../../components/ui/index.js';
import { api } from '../../lib/api.js';
import { formatDate, formatWhen } from '../../lib/format.js';
import { exportBackup } from '../../lib/vault.js';

export function Credentials() {
  const vault = useVault();
  const [fresh, setFresh] = useState(null); // credential just created, shown as "send this to your issuer"

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Credential vault"
        title={fresh ? 'Send this to your issuer' : 'Your credentials'}
        actions={
          vault.state === 'unlocked' && !fresh ? (
            <>
              <Button variant="ghost" icon={Lock} onClick={vault.lock}>Lock</Button>
              {vault.credentials.length > 0 && <Button variant="secondary" icon={Download} onClick={downloadBackup}>Back up</Button>}
              <NewCredentialButton onCreated={setFresh} />
            </>
          ) : null
        }
      >
        {fresh
          ? 'This commitment is safe to share. It can’t be turned back into your key.'
          : 'Each credential is a secret key kept in this browser. Your issuer only ever sees its commitment.'}
      </PageHeader>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          <VaultGate>
            <AnimatePresence mode="wait">
              {fresh ? (
                <motion.div key="fresh" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  <FreshCredential credential={fresh} onDone={() => setFresh(null)} />
                </motion.div>
              ) : (
                <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <CredentialList onCreate={setFresh} />
                </motion.div>
              )}
            </AnimatePresence>
          </VaultGate>
        </div>
        <PrivacyLedger
          privateItems={['Secret key', 'Which gates you open', 'When you prove']}
          publicTitle="What your issuer receives"
          sent={!!fresh}
          publicItems={[
            { label: 'Your name', value: 'Already known to them' },
            ...(fresh ? [{ label: 'Commitment', value: fresh.commitment, hash: true }] : [{ label: 'Commitment', value: 'Poseidon(secret)' }]),
          ]}
        />
      </div>
    </div>
  );
}

/** Saves the encrypted vault as a file. The passphrase is still needed to open it. */
function downloadBackup() {
  const url = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `clearance-gate-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function NewCredentialButton({ onCreated, size = 'md' }) {
  const vault = useVault();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      onCreated(await vault.addCredential(`Credential ${vault.credentials.length + 1}`));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button icon={Plus} onClick={create} loading={busy} size={size}>
        New credential
      </Button>
      {error && <Notice tone="bad">{error}</Notice>}
    </>
  );
}

function FreshCredential({ credential, onDone }) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(credential.commitment);
    } catch {
      setCopyFailed(true); // clipboard blocked: the full value is on screen to select by hand
      return;
    }
    setCopyFailed(false);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };
  return (
    <div className="space-y-6">
      <div className="panel-focus p-6">
        <p className="text-[13px] font-medium text-fg-muted">Commitment</p>
        <p className="mt-3 break-all font-mono text-[15px] leading-relaxed text-fg">{credential.commitment}</p>
      </div>
      <ol className="space-y-3 text-[14px] text-fg-muted">
        {[
          'Copy the commitment and give it to your issuer through your usual secure channel.',
          'The issuer checks your clearance, then adds the commitment with your level, group and expiry.',
          'Once they publish the new member list, open this page and press “Check status”.',
        ].map((t, i) => (
          <li key={t} className="flex gap-3">
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-tint-strong font-mono text-[11px] text-fg">{i + 1}</span>
            {t}
          </li>
        ))}
      </ol>
      <Notice tone="warn" action={<Button size="sm" variant="secondary" icon={Download} onClick={downloadBackup}>Back up</Button>}>
        The secret key exists only in this browser. Save a backup file so that clearing your browser data doesn’t lose it. The file is encrypted with your passphrase.
      </Notice>
      {copyFailed && <Notice tone="bad">Your browser blocked copying. Select the commitment above and copy it yourself.</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy commitment'}</Button>
        <Button variant="ghost" onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}

function CredentialList({ onCreate }) {
  const vault = useVault();
  const { config, status } = useServiceConfig();
  if (vault.credentials.length === 0) {
    return (
      <div className="panel">
        <EmptyState icon={KeyRound} title="No credentials yet" action={<NewCredentialButton onCreated={onCreate} size="sm" />}>
          A credential starts as a random secret key generated in this browser. You send its commitment to your issuer, who attaches your
          clearance level and group.
        </EmptyState>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {vault.credentials.map((c) => (
        <CredentialCard key={c.id} credential={c} groups={config?.groups} online={status === 'ready'} />
      ))}
    </div>
  );
}

function CredentialCard({ credential: c, groups, online }) {
  const vault = useVault();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const st = credentialStatus(c);

  const check = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const info = await api.credential(c.commitment);
      if (info.status === 'unknown') {
        setMessage({ tone: 'info', text: 'Your issuer hasn’t added this commitment yet.' });
        return;
      }
      await vault.updateCredential(c.id, {
        status: info.status,
        issued: { level: info.level, groupId: info.groupId, expiry: info.expiry },
        checkedAt: Date.now(),
      });
      setMessage({
        tone: info.status === 'active' ? 'ok' : info.status === 'revoked' ? 'bad' : 'info',
        text:
          info.status === 'active'
            ? 'Issued and on the published member list.'
            : info.status === 'pending'
              ? 'Issued, but the issuer hasn’t published the new member list yet.'
              : 'This credential has been revoked by the issuer.',
      });
    } catch (err) {
      setMessage({ tone: 'bad', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[16px] font-semibold">{c.issued ? `Level ${c.issued.level}, ${groupName(groups, c.issued.groupId)}` : c.label}</p>
          <p className="mt-1 text-[13px] text-fg-muted">
            {c.issued ? `Expires ${formatDate(c.issued.expiry)}` : `Created ${formatWhen(c.createdAt)}`}
            {c.checkedAt && <span className="text-fg-subtle"> · checked {formatWhen(c.checkedAt)}</span>}
          </p>
        </div>
        <Badge tone={st.tone} dot>{st.label}</Badge>
      </div>
      <div className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-ink-950/50 px-3 py-2.5 text-[12.5px] text-fg-muted">
        Commitment <Hash value={c.commitment} head={10} tail={8} />
      </div>
      {message && <Notice tone={message.tone} className="mt-4">{message.text}</Notice>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="secondary" icon={RefreshCw} onClick={check} loading={busy} disabled={!online} title={online ? undefined : 'The gate service is offline'}>
          Check status
        </Button>
        {st.key === 'active' && <Button size="sm" variant="ghost" icon={Send} to="/app/verify">Use to verify</Button>}
        <div className="ml-auto">
          {confirmDelete ? (
            <span className="flex items-center gap-2 text-[12.5px] text-fg-muted">
              Delete this secret key for good?
              <Button size="sm" variant="danger" onClick={() => vault.removeCredential(c.id)}>Delete</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            </span>
          ) : (
            <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirmDelete(true)} aria-label="Delete credential" />
          )}
        </div>
      </div>
    </div>
  );
}
