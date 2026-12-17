import { AlertTriangle, Wallet } from 'lucide-react';
import { useWallet } from '../context/AppProviders.jsx';
import { shortAddress } from '../lib/format.js';
import { Button, cx } from './ui/index.js';

export function WalletButton({ size = 'sm', className }) {
  const wallet = useWallet();
  if (!wallet.address) {
    return (
      <Button variant="secondary" size={size} icon={Wallet} loading={wallet.status === 'connecting'} onClick={wallet.connect} className={className}>
        Connect wallet
      </Button>
    );
  }
  if (wallet.wrongNetwork) {
    return (
      <Button variant="secondary" size={size} icon={AlertTriangle} onClick={wallet.fixNetwork} className={cx('!text-warn-400', className)}>
        Switch network
      </Button>
    );
  }
  return (
    <span className={cx('inline-flex h-8 items-center gap-2 rounded-[9px] border border-white/[0.09] bg-white/[0.03] px-3 font-mono text-[12px] text-fg', className)}>
      <span className="size-1.5 rounded-full bg-ok-400 shadow-[0_0_8px_rgb(74_222_128/0.8)]" />
      {shortAddress(wallet.address)}
    </span>
  );
}
