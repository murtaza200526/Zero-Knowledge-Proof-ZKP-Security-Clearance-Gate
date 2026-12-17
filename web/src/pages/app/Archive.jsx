import { useState } from 'react';
import { motion } from 'motion/react';
import { Archive as ArchiveIcon, FileLock2, FileText, LockKeyhole, PenLine, ScanFace, ShieldAlert, Wallet } from 'lucide-react';
import { useServiceConfig, useWallet } from '../../context/AppProviders.jsx';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, EmptyState, Notice } from '../../components/ui/index.js';
import { api } from '../../lib/api.js';
import { signMessage } from '../../lib/wallet.js';
import { formatRemaining, formatWhen, shortAddress } from '../../lib/format.js';

/**
 * The protected resource behind the gate. Access needs two things the server
 * checks itself: a signature from the wallet (so the caller owns it) and an
 * unexpired pass for that wallet on the contract.
 */
export function Archive() {
  const wallet = useWallet();
  const { status } = useServiceConfig();
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      const { nonce, message } = await api.nonce(wallet.address, 'archive');
      const signature = await signMessage(message);
      const auth = await api.verifySignature({ address: wallet.address, nonce, signature });
      const data = await api.archive(auth.token);
      setSession({ ...data, expiresAt: auth.expiresAt });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  if (session) return <ArchiveContents data={session} />;

  const noPass = error?.code === 'no_pass';
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Protected resource" title="Operations Archive">
        Restricted to holders of a current pass. Your wallet signs a one-time challenge to show it is yours; the server then checks your pass on the contract.
      </PageHeader>
      <div className="panel p-7">
        <div className="flex items-start gap-4">
          <div className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-violet-400">
            <LockKeyhole className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-semibold">Sign in with your pass</h2>
            <p className="mt-1 text-[14px] leading-relaxed text-fg-muted">
              Signing is free and doesn’t send a transaction. The signature proves you control{' '}
              {wallet.address ? <span className="font-mono text-fg">{shortAddress(wallet.address)}</span> : 'your wallet'}; it reveals nothing about your credential.
            </p>
          </div>
        </div>

        {noPass && (
          <Notice tone="warn" className="mt-6" title="This wallet doesn’t hold a current pass">
            Prove your clearance or membership first. A successful proof grants a pass for 30 minutes.
          </Notice>
        )}
        {error && !noPass && <Notice tone="bad" className="mt-6">{error.message}</Notice>}

        <div className="mt-6 flex flex-wrap gap-3">
          {!wallet.address ? (
            <Button icon={Wallet} onClick={wallet.connect} loading={wallet.status === 'connecting'}>Connect wallet</Button>
          ) : (
            <Button icon={PenLine} onClick={open} loading={busy} disabled={status !== 'ready'}>
              Sign and open archive
            </Button>
          )}
          {noPass && <Button variant="secondary" icon={ScanFace} to="/app/verify">Verify access</Button>}
        </div>
        {wallet.error && <Notice tone="bad" className="mt-4">{wallet.error.message}</Notice>}
      </div>
    </div>
  );
}

function ArchiveContents({ data }) {
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow={data.gate?.name ?? 'Operations Archive'}
        title="Operations Archive"
        actions={<Badge tone="ok" dot pulse>Pass {formatRemaining(data.validUntil)}</Badge>}
      >
        Opened with a zero-knowledge pass. The archive knows a valid pass holder is reading, not who they are.
      </PageHeader>
      {data.documents?.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {data.documents.map((doc, i) => (
            <motion.article
              key={doc.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="panel p-5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 font-mono text-[11.5px] text-fg-subtle">
                  {doc.classification === 'restricted' ? <FileLock2 className="size-3.5 text-warn-400" /> : <FileText className="size-3.5" />}
                  {doc.reference}
                </span>
                <Badge tone={doc.classification === 'restricted' ? 'warn' : 'neutral'}>{doc.classification}</Badge>
              </div>
              <h3 className="mt-4 text-[16px] font-semibold">{doc.title}</h3>
              <p className="mt-2 text-[13.5px] leading-relaxed text-fg-muted">{doc.summary}</p>
              <p className="mt-4 text-[12px] text-fg-subtle">Updated {formatWhen(doc.updatedAt)}</p>
            </motion.article>
          ))}
        </div>
      ) : (
        <div className="panel">
          <EmptyState icon={ArchiveIcon} title="The archive is empty" />
        </div>
      )}
      <Notice tone="info" className="mt-6">
        <span className="inline-flex items-center gap-2"><ShieldAlert className="size-3.5" /> Session ends when your pass expires at {formatWhen(data.validUntil * 1000)}.</span>
      </Notice>
    </div>
  );
}
