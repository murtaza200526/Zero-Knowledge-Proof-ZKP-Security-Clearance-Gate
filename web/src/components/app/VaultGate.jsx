import { useState } from 'react';
import { FileUp, KeyRound, LockKeyhole, ShieldPlus } from 'lucide-react';
import { useVault } from '../../context/AppProviders.jsx';
import { MAX_BACKUP_BYTES, MIN_PASSPHRASE_LENGTH } from '../../lib/vault.js';
import { Button, Field, Notice } from '../ui/index.js';

/** Renders children only once the credential vault is unlocked. */
export function VaultGate({ children, compact = false }) {
  const vault = useVault();
  if (vault.state === 'unlocked') return children;
  return vault.state === 'none' ? <NewVault compact={compact} /> : <UnlockVault compact={compact} />;
}

function Shell({ icon: Icon, title, body, children, compact }) {
  return (
    <div className={compact ? '' : 'panel mx-auto max-w-lg p-7'}>
      <div className="flex items-start gap-4">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-violet-500/25 bg-violet-500/10 text-violet-400">
          <Icon className="size-[18px]" />
        </div>
        <div>
          <h2 className="text-[18px] font-semibold">{title}</h2>
          <p className="mt-1 text-[14px] leading-relaxed text-fg-muted">{body}</p>
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function NewVault({ compact }) {
  const [restoring, setRestoring] = useState(false);
  return restoring ? (
    <RestoreVault compact={compact} onCancel={() => setRestoring(false)} />
  ) : (
    <CreateVault compact={compact} onRestore={() => setRestoring(true)} />
  );
}

function RestoreVault({ compact, onCancel }) {
  const vault = useVault();
  const [file, setFile] = useState(null);
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('That file is too large to be a backup.');
      await vault.restore(await file.text(), pass);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell compact={compact} icon={FileUp} title="Restore from a backup" body="Choose your backup file and enter the passphrase the vault had when you saved it. The file is opened in this browser and never uploaded.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Backup file">
          {(id) => (
            <input
              id={id}
              type="file"
              accept="application/json,.json"
              className="block w-full text-[14px] text-fg-muted file:mr-3 file:h-10 file:cursor-pointer file:rounded-[6px] file:border file:border-solid file:border-line-strong file:bg-white file:px-4 file:font-semibold file:text-violet-600"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          )}
        </Field>
        <Field label="Passphrase">
          {(id) => <input id={id} type="password" autoComplete="current-password" className="input" value={pass} onChange={(e) => setPass(e.target.value)} />}
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" disabled={!file || !pass} loading={busy} className="flex-1">Restore vault</Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Shell>
  );
}

function CreateVault({ compact, onRestore }) {
  const vault = useVault();
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const tooShort = pass.length > 0 && pass.length < MIN_PASSPHRASE_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== pass;
  const valid = pass.length >= MIN_PASSPHRASE_LENGTH && confirm === pass;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await vault.create(pass);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      compact={compact}
      icon={ShieldPlus}
      title="Set up your credential vault"
      body="Credentials are stored in this browser, encrypted with a passphrase only you know. Nobody, including the issuer, can recover it."
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Passphrase" hint={`At least ${MIN_PASSPHRASE_LENGTH} characters. A short sentence works well.`} error={tooShort ? `Use at least ${MIN_PASSPHRASE_LENGTH} characters.` : null}>
          {(id) => <input id={id} type="password" autoComplete="new-password" className="input" value={pass} onChange={(e) => setPass(e.target.value)} />}
        </Field>
        <Field label="Confirm passphrase" error={mismatch ? 'The passphrases don’t match.' : null}>
          {(id) => <input id={id} type="password" autoComplete="new-password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" disabled={!valid} loading={busy} icon={KeyRound} className="w-full">
          Create vault
        </Button>
      </form>
      <div className="mt-5 border-t border-line pt-4 text-[13px] text-fg-muted">
        <button type="button" className="font-semibold text-violet-600 underline-offset-4 hover:underline" onClick={onRestore}>
          Restore from a backup file
        </button>
      </div>
    </Shell>
  );
}

function UnlockVault({ compact }) {
  const vault = useVault();
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await vault.unlock(pass);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell compact={compact} icon={LockKeyhole} title="Unlock your credentials" body="Your credentials are encrypted in this browser. Enter your passphrase to use them. It locks again after 15 minutes.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Passphrase">
          {(id) => <input id={id} type="password" autoComplete="current-password" autoFocus className="input" value={pass} onChange={(e) => setPass(e.target.value)} />}
        </Field>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button type="submit" disabled={!pass} loading={busy} className="w-full">
          Unlock
        </Button>
      </form>
      <div className="mt-5 border-t border-line pt-4 text-[13px] text-fg-subtle">
        {confirmReset ? (
          <div className="space-y-3">
            <p className="text-fg-muted">This deletes every credential in this browser. Without a backup file and its passphrase, you will need new credentials issued.</p>
            <div className="flex gap-2">
              <Button variant="danger" size="sm" onClick={vault.reset}>Delete vault</Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmReset(false)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <button className="underline-offset-4 hover:text-fg-muted hover:underline" onClick={() => setConfirmReset(true)}>
            Forgot your passphrase?
          </button>
        )}
      </div>
    </Shell>
  );
}
