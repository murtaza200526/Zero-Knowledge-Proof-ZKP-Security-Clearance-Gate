import { useState } from 'react';
import { Plus } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Button, Field, Notice } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { Loading } from './AdminOverview.jsx';
import { api } from '../../lib/api.js';
import { useAdmin, useServiceConfig } from '../../context/AppProviders.jsx';

export function Groups() {
  const q = useAdminQuery((t) => api.admin.groups(t));
  const { session } = useAdmin();
  const { reload } = useServiceConfig();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.admin.addGroup(session.token, { name: name.trim() });
      setName('');
      await Promise.all([q.reload(), reload()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (q.status === 'loading') return <Loading />;
  if (q.error) return <Notice tone="bad">{q.error.message}</Notice>;

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader eyebrow="Issuer console" title="Groups">
        Groups are encoded as numbers inside credentials. A group’s number never changes once members hold it.
      </PageHeader>
      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="panel overflow-hidden">
          <table className="w-full text-left text-[13.5px]">
            <thead className="text-[12px] text-fg-subtle">
              <tr className="border-b border-white/[0.06]">
                <th className="px-5 py-3 font-medium">Id</th>
                <th className="px-5 py-3 font-medium">Name</th>
                <th className="px-5 py-3 font-medium">Slug</th>
                <th className="px-5 py-3 text-right font-medium">Active members</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {q.data.groups.map((g) => (
                <tr key={g.id}>
                  <td className="px-5 py-3.5 font-mono text-fg-muted">{g.id}</td>
                  <td className="px-5 py-3.5">{g.name}</td>
                  <td className="px-5 py-3.5 font-mono text-[12.5px] text-fg-muted">{g.slug}</td>
                  <td className="px-5 py-3.5 text-right">{g.activeMembers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form onSubmit={add} className="panel self-start space-y-4 p-5">
          <h2 className="text-[15px] font-semibold">New group</h2>
          <Field label="Name">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={48} placeholder="e.g. Red Team" />}</Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <Button type="submit" icon={Plus} loading={busy} disabled={name.trim().length < 2} className="w-full">Add group</Button>
        </form>
      </div>
    </div>
  );
}
