import { useWallet } from '../context/AppProviders.jsx';
import { Button, Notice } from './ui/index.js';

/** One place for wallet problems, so a failed "Connect wallet" is never silent. */
export function WalletErrorBanner() {
  const { error, clearError } = useWallet();
  if (!error) return null;
  return (
    <div className="mx-auto w-full max-w-[1400px] px-5 pt-4 lg:px-10">
      <Notice
        tone="bad"
        title="Wallet problem"
        action={
          <div className="flex gap-2">
            {error.code === 'no-wallet' && (
              <Button size="sm" variant="secondary" href="https://metamask.io/download/" target="_blank" rel="noreferrer">Get MetaMask</Button>
            )}
            <Button size="sm" variant="ghost" onClick={clearError}>Dismiss</Button>
          </div>
        }
      >
        {error.message}
      </Notice>
    </div>
  );
}
