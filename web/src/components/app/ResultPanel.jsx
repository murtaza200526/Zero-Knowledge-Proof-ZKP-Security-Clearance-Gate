import { motion } from 'motion/react';
import { Archive, FileSearch, RotateCcw, ShieldCheck, ShieldX } from 'lucide-react';
import { Badge, Button, Hash, cx } from '../ui/index.js';
import { formatDuration, formatWhen } from '../../lib/format.js';

/**
 * Verification result. Shows only public facts: never the secret, level,
 * group or Merkle path, even though the browser knows them.
 */
export function ResultPanel({ entry, onRetry, onShowLog, explorerUrl }) {
  const granted = entry.result === 'granted';
  const Icon = granted ? ShieldCheck : ShieldX;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="space-y-6">
      <div
        className={cx(
          'relative overflow-hidden rounded-2xl border p-7',
          granted ? 'border-ok-500/25 bg-[linear-gradient(160deg,rgb(34_197_94/0.13),rgb(14_21_41/0.6)_60%)]' : 'border-bad-500/25 bg-[linear-gradient(160deg,rgb(239_68_68/0.12),rgb(14_21_41/0.6)_60%)]',
        )}
      >
        <div className="flex items-start gap-4">
          <div className={cx('grid size-12 shrink-0 place-items-center rounded-2xl', granted ? 'bg-ok-500/15 text-ok-400' : 'bg-bad-500/15 text-bad-400')}>
            <Icon className="size-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={granted ? 'ok' : 'bad'} dot>{granted ? 'Verification successful' : entry.result === 'refused' ? 'Requirement not met' : 'Verification unsuccessful'}</Badge>
              <span className="text-[12.5px] text-fg-subtle">{entry.gateName}</span>
            </div>
            <h2 className="mt-3 text-[28px] font-semibold leading-tight">{granted ? 'Access granted' : 'Access denied'}</h2>
            <p className="mt-2 max-w-xl text-[14.5px] leading-relaxed text-fg-muted">{entry.explanation}</p>
          </div>
        </div>
      </div>

      <dl className="panel divide-y divide-white/[0.06]">
        <Row label="Verification time">{formatWhen(entry.at)}</Row>
        <Row label="Method">
          {entry.route === 'clearance' ? 'Security clearance' : 'Group membership'} · <span className="font-mono text-[12.5px]">{entry.claim}</span>
        </Row>
        <Row label="Proof">
          <Badge tone={entry.proofStatus === 'verified' ? 'ok' : entry.proofStatus === 'not-built' ? 'neutral' : 'bad'}>
            {entry.proofStatus === 'verified' ? 'Verified on-chain' : entry.proofStatus === 'not-built' ? 'Not built, nothing sent' : entry.proofStatus === 'rejected' ? 'Rejected' : 'Not verified'}
          </Badge>
          {entry.proveMs ? <span className="ml-2 text-[12.5px] text-fg-subtle">built in {(entry.proveMs / 1000).toFixed(1)} s</span> : null}
        </Row>
        {entry.nullifierHash && (
          <Row label="One-time code">
            <Hash value={entry.nullifierHash} />
          </Row>
        )}
        <Row label="Transaction">
          {entry.txHash ? (
            explorerUrl ? (
              <a href={`${explorerUrl}/tx/${entry.txHash}`} target="_blank" rel="noreferrer" className="hover:underline">
                <Hash value={entry.txHash} copy={false} />
              </a>
            ) : (
              <Hash value={entry.txHash} />
            )
          ) : (
            <span className="text-fg-subtle">Not submitted</span>
          )}
        </Row>
        {granted && entry.validUntil && (
          <Row label="Pass valid for">
            {formatDuration(entry.validUntil - Math.floor(entry.at / 1000))} <span className="text-fg-subtle">· until {formatWhen(entry.validUntil * 1000)}</span>
          </Row>
        )}
        {entry.via && <Row label="Submitted by">{entry.via === 'relay' ? 'Gate relayer (your wallet paid nothing)' : 'Your wallet'}</Row>}
      </dl>

      <div className="flex flex-wrap gap-3">
        {granted && (
          <Button to="/app/archive" icon={Archive}>
            Open Operations Archive
          </Button>
        )}
        {granted && onShowLog && (
          <Button variant="secondary" icon={FileSearch} onClick={onShowLog}>
            See what was logged
          </Button>
        )}
        {onRetry && (
          <Button variant={granted ? 'ghost' : 'primary'} icon={RotateCcw} onClick={onRetry}>
            {granted ? 'Verify again' : 'Try another credential'}
          </Button>
        )}
      </div>
    </motion.div>
  );
}

function Row({ label, children }) {
  return (
    <div className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <dt className="text-[13px] text-fg-muted">{label}</dt>
      <dd className="text-[13.5px] text-fg">{children}</dd>
    </div>
  );
}
