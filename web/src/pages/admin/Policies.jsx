import { useState } from 'react';
import { Save } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, Field, Notice } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { Loading } from './AdminOverview.jsx';
import { api } from '../../lib/api.js';
import { gateContract } from '../../lib/wallet.js';
import { useServiceConfig } from '../../context/AppProviders.jsx';

export function Policies() {
  const overview = useAdminQuery((t) => api.admin.overview(t));
  const groups = useAdminQuery((t) => api.admin.groups(t));
  if (overview.status === 'loading' || groups.status === 'loading') return <Loading />;
  if (overview.error) return <Notice tone="bad">{overview.error.message}</Notice>;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Issuer console" title="Access policies">
        Each gate accepts a minimum clearance level, membership of one group, or both. Policies live on the contract, so changes are signed by an admin wallet.
      </PageHeader>
      <div className="space-y-6">
        {overview.data.gates.map((g) => (
          <GateForm key={g.id} gate={g} groups={groups.data?.groups ?? []} contractAddress={overview.data.contract.address} onSaved={overview.reload} />
        ))}
      </div>
    </div>
  );
}

function GateForm({ gate, groups, contractAddress, onSaved }) {
  const { reload } = useServiceConfig();
  const [form, setForm] = useState({ name: gate.name, minLevel: gate.minLevel, groupId: gate.groupId, passMinutes: Math.round(gate.passDuration / 60), active: gate.active });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const invalid = !form.name.trim() || form.passMinutes < 1 || form.passMinutes > 1440 || (!Number(form.minLevel) && !Number(form.groupId));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const c = await gateContract(contractAddress);
      const tx = await c.setGate(gate.id, form.name.trim(), Number(form.minLevel), Number(form.groupId), Number(form.passMinutes) * 60, form.active);
      await tx.wait();
      setSaved(true);
      await Promise.all([onSaved(), reload()]);
    } catch (err) {
      setError(err.shortMessage ?? err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="panel p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-semibold">{gate.name}</h2>
        <Badge tone="neutral">Gate #{gate.id}</Badge>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Field label="Display name">{(id) => <input id={id} className="input" value={form.name} onChange={set('name')} maxLength={64} />}</Field>
        <Field label="Pass duration (minutes)">{(id) => <input id={id} type="number" min={1} max={1440} className="input" value={form.passMinutes} onChange={set('passMinutes')} />}</Field>
        <Field label="Minimum clearance level" hint="Off disables the clearance route.">
          {(id) => (
            <select id={id} className="input" value={form.minLevel} onChange={set('minLevel')}>
              <option value={0}>Off</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Level {n} or above</option>)}
            </select>
          )}
        </Field>
        <Field label="Required group" hint="Off disables the membership route.">
          {(id) => (
            <select id={id} className="input" value={form.groupId} onChange={set('groupId')}>
              <option value={0}>Off</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          )}
        </Field>
      </div>
      <label className="mt-5 flex items-center gap-3 text-[14px]">
        <input type="checkbox" className="size-4 accent-violet-500" checked={form.active} onChange={set('active')} /> Gate is open
      </label>
      {invalid && <p className="mt-4 text-[13px] text-warn-400">Enable at least one route and use a pass duration between 1 and 1440 minutes.</p>}
      {error && <Notice tone="bad" className="mt-4">{error}</Notice>}
      {saved && <Notice tone="ok" className="mt-4">Policy saved on-chain.</Notice>}
      <Button type="submit" className="mt-5" icon={Save} loading={busy} disabled={invalid}>Save policy</Button>
    </form>
  );
}
