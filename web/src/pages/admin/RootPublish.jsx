import { useState } from 'react';
import { ArrowDown, GitBranch, Send, UserMinus, UserPlus } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, EmptyState, Hash, Notice } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { Loading } from './AdminOverview.jsx';
import { api } from '../../lib/api.js';
import { gateContract } from '../../lib/wallet.js';
import { useAdmin, useServiceConfig, useWallet } from '../../context/AppProviders.jsx';
import { formatWhen } from '../../lib/format.js';

export function RootPublish() {
  const q = useAdminQuery((t) => api.admin.root(t));
  const { session } = useAdmin();
  const wallet = useWallet();
  const { config } = useServiceConfig();
  const [expirePrevious, setExpirePrevious] = useState(null);
  const [phase, setPhase] = useState(null); // preparing | signing | mining
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);

  if (q.status === 'loading') return <Loading />;
  if (q.error) return <Notice tone="bad">{q.error.message}</Notice>;
  const d = q.data;
  const hasRevocations = d.pending.revoked > 0;
  const expire = expirePrevious ?? hasRevocations;

  const publish = async () => {
    setError(null);
    setDone(null);
    try {
      setPhase('preparing');
      const prepared = await api.admin.prepareRoot(session.token);
      setPhase('signing');
      const contract = await gateContract(config.contractAddress);
      const tx = await contract.updateRoot(prepared.root, prepared.leafCount, expire);
      setPhase('mining');
      const receipt = await tx.wait();
      setDone(receipt.hash);
      await q.reload();
    } catch (err) {
      setError(err.shortMessage ?? err.message);
    } finally {
      setPhase(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Issuer console" title="Member list root">
        Members prove they are on the list whose Merkle root is stored on the contract. Publishing a new root makes your latest changes take effect.
      </PageHeader>

      <div className="panel p-6">
        <RootRow label="On-chain root" root={d.onChain.root} meta={`${d.onChain.leafCount} leaves · ${d.onChain.updatedAt ? `updated ${formatWhen(d.onChain.updatedAt * 1000)}` : 'never updated'}`} badge={<Badge tone="ok" dot>Live</Badge>} />
        <div className="my-4 flex justify-center text-fg-subtle"><ArrowDown className="size-4" /></div>
        <RootRow
          label="Pending root"
          root={d.pending.root}
          meta={`${d.pending.leafCount} leaves`}
          badge={d.inSync ? <Badge>No changes</Badge> : <Badge tone="warn" dot>Unpublished</Badge>}
        />
      </div>

      {d.inSync ? (
        <div className="panel mt-6">
          <EmptyState icon={GitBranch} title="The published list is up to date">Add or revoke members to prepare a new root.</EmptyState>
        </div>
      ) : (
        <div className="panel mt-6 p-6">
          <h2 className="text-[16px] font-semibold">Changes since the last publish</h2>
          <div className="mt-4 flex flex-wrap gap-3 text-[13.5px]">
            <span className="inline-flex items-center gap-2 rounded-lg border border-white/[0.07] px-3 py-2"><UserPlus className="size-4 text-ok-400" /> {d.pending.added} added</span>
            <span className="inline-flex items-center gap-2 rounded-lg border border-white/[0.07] px-3 py-2"><UserMinus className="size-4 text-bad-400" /> {d.pending.revoked} revoked</span>
          </div>
          <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-white/[0.07] p-4">
            <input type="checkbox" className="mt-1 size-4 accent-violet-500" checked={expire} onChange={(e) => setExpirePrevious(e.target.checked)} />
            <span>
              <span className="text-[14px] font-medium">Close the grace window immediately</span>
              <span className="mt-1 block text-[13px] leading-relaxed text-fg-muted">
                Normally proofs against the old root keep working for 10 minutes. After revoking someone, close the window so the revoked credential stops working now.
                {hasRevocations && <span className="text-warn-400"> Recommended: this publish includes revocations.</span>}
              </span>
            </span>
          </label>
          {!wallet.address && <Notice tone="warn" className="mt-4">Connect the issuer wallet to sign the transaction.</Notice>}
          {error && <Notice tone="bad" className="mt-4">{error}</Notice>}
          <Button className="mt-6" icon={Send} onClick={publish} loading={!!phase} disabled={!wallet.address}>
            {phase === 'preparing' ? 'Preparing…' : phase === 'signing' ? 'Confirm in wallet…' : phase === 'mining' ? 'Waiting for block…' : 'Publish root'}
          </Button>
        </div>
      )}
      {done && <Notice tone="ok" className="mt-6" title="Root published">Transaction <Hash value={done} /></Notice>}
    </div>
  );
}

function RootRow({ label, root, meta, badge }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-[12.5px] text-fg-muted">{label}</p>
        <Hash value={root} head={12} tail={10} className="mt-1 !text-[14px]" />
        <p className="mt-1 text-[12.5px] text-fg-subtle">{meta}</p>
      </div>
      {badge}
    </div>
  );
}
