import { useParams } from 'react-router';
import { History } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader.jsx';
import { ResultPanel } from '../../components/app/ResultPanel.jsx';
import { Button, EmptyState } from '../../components/ui/index.js';
import { loadHistory } from '../../lib/history.js';
import { useServiceConfig } from '../../context/AppProviders.jsx';

export function ActivityDetail() {
  const { id } = useParams();
  const { config } = useServiceConfig();
  const entry = loadHistory().find((h) => h.id === id);
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Activity" title="Verification record">
        This record is stored only in this browser.
      </PageHeader>
      {entry ? (
        <ResultPanel entry={entry} explorerUrl={config?.network?.explorerUrl} />
      ) : (
        <div className="panel">
          <EmptyState icon={History} title="Record not found" action={<Button to="/app" size="sm" variant="secondary">Back to overview</Button>}>
            It may have been cleared from this browser.
          </EmptyState>
        </div>
      )}
    </div>
  );
}
