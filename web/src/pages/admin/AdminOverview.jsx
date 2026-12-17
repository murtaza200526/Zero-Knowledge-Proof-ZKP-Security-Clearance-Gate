import { useState } from 'react';
import { Link } from 'react-router';
import { Activity, Blocks, CirclePause, CirclePlay, GitBranch, ShieldCheck, ShieldX, Users } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, Hash, Notice, Spinner } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { api } from '../../lib/api.js';
import { gateContract } from '../../lib/wallet.js';
import { useServiceConfig } from '../../context/AppProviders.jsx';
import { formatDuration, formatWhen, shortAddress } from '../../lib/format.js';

export function AdminOverview() {
  const q = useAdminQuery((t) => api.admin.overview(t));
  const { reload: reloadConfig } = useServiceConfig();
  const [pausing, setPausing] = useState(false);
  const [txError, setTxError] = useState(null);

  if (q.status === 'loading') return <Loading />;
  if (q.error) return <Notice tone="bad">{q.error.message}</Notice>;
  const d = q.data;

  const togglePause = async () => {
    setPausing(true);
    setTxError(null);
    try {
      const c = await gateContract(d.contract.address);
      const tx = d.contract.paused ? await c.unpause() : await c.pause();
      await tx.wait();
      await Promise.all([q.reload(), reloadConfig()]);
    } catch (err) {
      setTxError(err.shortMessage ?? err.message);
    } finally {
      setPausing(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        eyebrow="Issuer console"
        title="Overview"
        actions={
          <Button variant={d.contract.paused ? 'primary' : 'secondary'} icon={d.contract.paused ? CirclePlay : CirclePause} onClick={togglePause} loading={pausing}>
            {d.contract.paused ? 'Resume gate' : 'Pause gate'}
          </Button>
        }
      >
        Contract state is read live from the chain; counts come from the issuer registry.
      </PageHeader>
      {txError && <Notice tone="bad" className="mb-6">{txError}</Notice>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} label="Active members" value={d.members.active} sub={`${d.members.revoked} revoked`} />
        <Stat icon={GitBranch} label="Unpublished changes" value={d.root.pendingChanges} sub={d.root.pendingChanges ? <Link to="/admin/root" className="text-violet-400 hover:underline">Publish root</Link> : 'List is up to date'} tone={d.root.pendingChanges ? 'warn' : 'ok'} />
        <Stat icon={ShieldCheck} label="Granted (24 h)" value={d.log.granted24h} sub="Passes issued" />
        <Stat icon={ShieldX} label="Rejected (24 h)" value={d.log.rejected24h} sub="Refused by relay or contract" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="panel">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold"><Blocks className="size-4 text-violet-400" /> Smart contract</h2>
            <Badge tone={d.contract.paused ? 'warn' : 'ok'} dot>{d.contract.paused ? 'Paused' : 'Live'}</Badge>
          </div>
          <dl className="mt-3 divide-y divide-white/[0.06] border-t border-white/[0.06] text-[13.5px]">
            <Row k="Address"><Hash value={d.contract.address} /></Row>
            <Row k="Network">{d.contract.network} · chain {d.contract.chainId}</Row>
            <Row k="Current root"><Hash value={d.contract.currentRoot} /></Row>
            <Row k="Root updated">{d.contract.rootUpdatedAt ? formatWhen(d.contract.rootUpdatedAt * 1000) : '—'}</Row>
            <Row k="Published leaves">{d.contract.leafCount}</Row>
            <Row k="Relayer">{shortAddress(d.relayer.address)} · {Number(d.relayer.balanceEth).toFixed(3)} ETH</Row>
            <Row k="Your roles">{d.session.roles.join(', ')}</Row>
          </dl>
        </section>

        <section className="panel">
          <div className="flex items-center justify-between px-5 pt-5">
            <h2 className="flex items-center gap-2 text-[16px] font-semibold"><Activity className="size-4 text-violet-400" /> Gates</h2>
            <Link to="/admin/policies" className="text-[12.5px] text-violet-400 hover:underline">Edit policies</Link>
          </div>
          <ul className="mt-3 divide-y divide-white/[0.06] border-t border-white/[0.06]">
            {d.gates.map((g) => (
              <li key={g.id} className="px-5 py-4">
                <div className="flex items-center justify-between">
                  <p className="font-medium">{g.name}</p>
                  <Badge tone={g.active ? 'ok' : 'neutral'}>{g.active ? 'Open' : 'Closed'}</Badge>
                </div>
                <p className="mt-1.5 font-mono text-[12px] text-fg-muted">
                  {[g.minLevel ? `level ≥ ${g.minLevel}` : null, g.groupId ? `in group ${g.groupId}` : null].filter(Boolean).join('  or  ') || 'no routes enabled'} · pass {formatDuration(g.passDuration)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, tone }) {
  return (
    <div className="panel p-5">
      <p className="flex items-center gap-2 text-[12.5px] text-fg-muted"><Icon className="size-3.5" /> {label}</p>
      <p className={`mt-3 font-display text-[28px] font-semibold ${tone === 'warn' && value ? 'text-warn-400' : ''}`}>{value}</p>
      <p className="mt-1 text-[12.5px] text-fg-subtle">{sub}</p>
    </div>
  );
}

function Row({ k, children }) {
  return (
    <div className="flex items-center justify-between gap-4 px-5 py-3">
      <dt className="text-fg-muted">{k}</dt>
      <dd className="text-right text-fg">{children}</dd>
    </div>
  );
}

export function Loading() {
  return (
    <div className="flex items-center gap-2 py-20 text-[14px] text-fg-subtle justify-center">
      <Spinner /> Loading…
    </div>
  );
}
