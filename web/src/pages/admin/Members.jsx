import { useMemo, useState } from 'react';
import { Search, UserPlus, UserX, Users } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, EmptyState, Hash, Notice } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { Loading } from './AdminOverview.jsx';
import { api } from '../../lib/api.js';
import { useAdmin } from '../../context/AppProviders.jsx';
import { formatDate } from '../../lib/format.js';

export function Members() {
  const q = useAdminQuery((t) => api.admin.members(t));
  const { session } = useAdmin();
  const [filter, setFilter] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const rows = useMemo(() => {
    const list = q.data?.members ?? [];
    const f = filter.trim().toLowerCase();
    if (!f) return list;
    return list.filter((m) => m.commitment.includes(f) || m.groupName.toLowerCase().includes(f) || `level ${m.level}`.includes(f));
  }, [q.data, filter]);

  const revoke = async (m) => {
    setBusy(true);
    setError(null);
    try {
      await api.admin.revokeMember(session.token, m.id);
      setConfirm(null);
      await q.reload();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (q.status === 'loading') return <Loading />;
  if (q.error) return <Notice tone="bad">{q.error.message}</Notice>;
  const active = q.data.members.filter((m) => m.status === 'active').length;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Issuer console" title="Members" actions={<Button to="/admin/members/new" icon={UserPlus}>Add member</Button>}>
        {active} active members. The list holds commitments instead of names; keep your own record of who each one was issued to.
      </PageHeader>
      {error && <Notice tone="bad" className="mb-4">{error}</Notice>}
      {q.data.members.length === 0 ? (
        <div className="panel">
          <EmptyState icon={Users} title="No members yet" action={<Button to="/admin/members/new" size="sm" icon={UserPlus}>Add the first member</Button>}>
            Ask a member to create a credential and send you its commitment.
          </EmptyState>
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="flex items-center gap-2 border-b border-white/[0.06] px-4 py-3">
            <Search className="size-4 text-fg-subtle" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by commitment, level or group" className="w-full bg-transparent text-[13.5px] placeholder:text-fg-subtle focus:outline-none" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13.5px]">
              <thead className="text-[12px] text-fg-subtle">
                <tr className="border-b border-white/[0.06]">
                  {['Commitment', 'Level', 'Group', 'Expires', 'Status', ''].map((h) => (
                    <th key={h} className="px-5 py-3 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {rows.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-white/[0.015]">
                    <td className="px-5 py-3.5"><Hash value={m.commitment} /></td>
                    <td className="px-5 py-3.5">Level {m.level}</td>
                    <td className="px-5 py-3.5">{m.groupName}</td>
                    <td className="px-5 py-3.5 text-fg-muted">{formatDate(m.expiry)}</td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2">
                        <Badge tone={m.status === 'active' ? 'ok' : 'bad'}>{m.status === 'active' ? 'Active' : 'Revoked'}</Badge>
                        {!m.published && <Badge tone="azure">Unpublished</Badge>}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {m.status === 'active' &&
                        (confirm === m.id ? (
                          <span className="inline-flex items-center gap-2">
                            <Button size="sm" variant="danger" loading={busy} onClick={() => revoke(m)}>Revoke</Button>
                            <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>Cancel</Button>
                          </span>
                        ) : (
                          <Button size="sm" variant="ghost" icon={UserX} onClick={() => setConfirm(m.id)}>Revoke</Button>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <p className="mt-4 text-[13px] text-fg-subtle">Changes take effect for members once you publish a new root from “Member list root”.</p>
    </div>
  );
}
