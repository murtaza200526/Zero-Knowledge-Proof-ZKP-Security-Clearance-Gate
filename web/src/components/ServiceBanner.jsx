import { RefreshCw, ServerOff } from 'lucide-react';
import { useServiceConfig } from '../context/AppProviders.jsx';
import { Button } from './ui/index.js';

/** Explains, without pretending, that the backend is not running. */
export function ServiceBanner() {
  const { status, error, reload } = useServiceConfig();
  if (status !== 'offline' && status !== 'error') return null;
  return (
    <div className="border-b border-warn-400/15 bg-warn-400/[0.05]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-2.5 text-[13px]">
        <ServerOff className="size-4 text-warn-400" aria-hidden />
        <p className="flex-1 text-fg-muted">
          <span className="font-medium text-fg">Gate service offline.</span>{' '}
          {status === 'offline'
            ? 'Verification, the member list and the admin console need the backend. Start it with '
            : `${error?.message ?? 'The service returned an error.'} `}
          {status === 'offline' && <code className="kbd">npm run server</code>}
        </p>
        <Button variant="ghost" size="sm" icon={RefreshCw} onClick={reload}>
          Retry
        </Button>
      </div>
    </div>
  );
}
