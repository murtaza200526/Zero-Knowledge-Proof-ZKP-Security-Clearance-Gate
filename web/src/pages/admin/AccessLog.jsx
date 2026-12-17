import { FileClock, RefreshCw } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Badge, Button, EmptyState, Hash, Notice } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { Loading } from './AdminOverview.jsx';
import { api } from '../../lib/api.js';
import { formatWhen } from '../../lib/format.js';

export function AccessLog() {
  const q = useAdminQuery((t) => api.admin.log(t));
  if (q.status === 'loading') return <Loading />;
  if (q.error) return <Notice tone="bad">{q.error.message}</Notice>;
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Issuer console" title="Access log" actions={<Button variant="secondary" icon={RefreshCw} onClick={q.reload} loading={q.status === 'refreshing'}>Refresh</Button>}>
        Each entry shows what was proved, never who proved it. Grants made directly from a wallet are picked up from contract events.
      </PageHeader>
      {q.data.entries.length === 0 ? (
        <div className="panel"><EmptyState icon={FileClock} title="No access attempts yet" /></div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13.5px]">
            <thead className="text-[12px] text-fg-subtle">
              <tr className="border-b border-white/[0.06]">
                {['Time', 'Claim', 'One-time code', 'Result', 'Transaction', 'Via'].map((h) => <th key={h} className="px-5 py-3 font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {q.data.entries.map((e) => (
                <tr key={e.id} className="transition-colors hover:bg-white/[0.015]">
                  <td className="whitespace-nowrap px-5 py-3.5 text-fg-muted">{formatWhen(e.createdAt)}</td>
                  <td className="px-5 py-3.5 font-mono text-[12.5px]">{e.claim}</td>
                  <td className="px-5 py-3.5">{e.nullifierHash ? <Hash value={e.nullifierHash} /> : <span className="text-fg-subtle">—</span>}</td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Badge tone={e.result === 'granted' ? 'ok' : 'bad'}>{e.result === 'granted' ? 'Granted' : 'Rejected'}</Badge>
                      {e.reason && <span className="text-[12.5px] text-fg-muted">{e.reason}</span>}
                    </div>
                  </td>
                  <td className="px-5 py-3.5">{e.txHash ? <Hash value={e.txHash} /> : <span className="font-mono text-[12px] text-fg-subtle">Not submitted</span>}</td>
                  <td className="px-5 py-3.5 text-fg-muted">{e.via}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
