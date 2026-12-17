import { useState } from 'react';
import { useNavigate } from 'react-router';
import { UserPlus } from 'lucide-react';
import { isFieldElement, MAX_LEVEL, MIN_LEVEL } from '@zkgate/core';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { Button, Field, Hash, Notice, cx } from '../../components/ui/index.js';
import { useAdminQuery } from './useAdminQuery.js';
import { Loading } from './AdminOverview.jsx';
import { api } from '../../lib/api.js';
import { useAdmin } from '../../context/AppProviders.jsx';

const COMMITMENT_RE = /^0x[0-9a-fA-F]{64}$/;

function defaultExpiry() {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function AddMember() {
  const navigate = useNavigate();
  const { session } = useAdmin();
  const groups = useAdminQuery((t) => api.admin.groups(t));
  const root = useAdminQuery((t) => api.admin.root(t));
  const [commitment, setCommitment] = useState('');
  const [level, setLevel] = useState(3);
  const [groupId, setGroupId] = useState('');
  const [expiry, setExpiry] = useState(defaultExpiry);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const c = commitment.trim();
  const commitmentError = c && (!COMMITMENT_RE.test(c) || !isFieldElement(c)) ? 'Paste the full 0x commitment (64 hex characters) from the member.' : null;
  const expiryTs = expiry ? Math.floor(Date.parse(`${expiry}T23:59:59Z`) / 1000) : 0;
  const expiryError = expiry && expiryTs * 1000 <= Date.now() ? 'The expiry must be in the future.' : null;
  const gid = Number(groupId || groups.data?.groups?.[0]?.id);
  const valid = c && !commitmentError && expiryTs && !expiryError && gid;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await api.admin.addMember(session.token, { commitment: c.toLowerCase(), level, groupId: gid, expiry: expiryTs });
      navigate('/admin/root');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (groups.status === 'loading') return <Loading />;

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Issuer console" title="Add a member">
        Check the person’s clearance before you add them. You are vouching for the level and group you set here.
      </PageHeader>
      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <form onSubmit={submit} className="panel space-y-6 p-6">
          <Field label="Commitment" error={commitmentError} hint="The member creates this in their browser and sends it to you.">
            {(id) => <input id={id} className="input font-mono" placeholder="0x…" value={commitment} onChange={(e) => setCommitment(e.target.value)} spellCheck={false} autoComplete="off" />}
          </Field>
          <div className="space-y-1.5">
            <p className="text-[13px] font-medium">Clearance level</p>
            <div className="flex gap-2" role="radiogroup" aria-label="Clearance level">
              {Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, i) => i + MIN_LEVEL).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={level === n}
                  onClick={() => setLevel(n)}
                  className={cx(
                    'h-11 w-14 rounded-[10px] border font-display text-[15px] font-semibold transition-all',
                    level === n ? 'border-transparent bg-[linear-gradient(135deg,var(--color-violet-500),var(--color-azure-500))] text-white shadow-glow' : 'border-white/[0.1] text-fg-muted hover:border-white/[0.2] hover:text-fg',
                  )}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <Field label="Group">
            {(id) => (
              <select id={id} className="input" value={groupId || gid || ''} onChange={(e) => setGroupId(e.target.value)}>
                {groups.data?.groups?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            )}
          </Field>
          <Field label="Expires" error={expiryError}>
            {(id) => <input id={id} type="date" className="input [color-scheme:dark]" value={expiry} onChange={(e) => setExpiry(e.target.value)} />}
          </Field>
          {error && <Notice tone="bad">{error}</Notice>}
          <div className="flex gap-3 pt-2">
            <Button type="submit" icon={UserPlus} disabled={!valid} loading={busy}>Add member</Button>
            <Button variant="ghost" to="/admin/members">Cancel</Button>
          </div>
        </form>

        <aside className="panel self-start p-5">
          <h3 className="text-[14px] font-semibold">What gets published</h3>
          <dl className="mt-3 divide-y divide-white/[0.06] text-[13px]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-fg-muted">Current list root</dt>
              <dd>{root.data ? <Hash value={root.data.onChain.root} copy={false} /> : '—'}</dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-fg-muted">Members on list</dt>
              <dd>{root.data?.onChain.leafCount ?? '—'}</dd>
            </div>
          </dl>
          <p className="mt-4 text-[13px] leading-relaxed text-fg-muted">Only the new root goes on-chain. The level, group and commitment stay on this server.</p>
          <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">Proofs built on the current root keep working for 10 minutes after you publish.</p>
        </aside>
      </div>
    </div>
  );
}
