import { useState } from 'react';
import { Fingerprint, ShieldCheck, Wallet } from 'lucide-react';
import { useAdmin, useServiceConfig, useWallet } from '../../context/AppProviders.jsx';
import { Button, Notice } from '../../components/ui/index.js';
import { api } from '../../lib/api.js';
import { signMessage } from '../../lib/wallet.js';
import { shortAddress } from '../../lib/format.js';

export function AdminLogin() {
  const wallet = useWallet();
  const { setSession } = useAdmin();
  const { status } = useServiceConfig();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const { nonce, message } = await api.nonce(wallet.address, 'admin');
      const signature = await signMessage(message);
      const res = await api.verifySignature({ address: wallet.address, nonce, signature });
      setSession({ token: res.token, address: wallet.address, role: res.role, expiresAt: res.expiresAt });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto grid max-w-4xl gap-8 pt-6 lg:grid-cols-[1fr_1fr] lg:pt-12">
      <div>
        <p className="eyebrow">Issuer console</p>
        <h1 className="mt-3 text-[32px] font-semibold leading-tight">Sign in with an issuer wallet</h1>
        <p className="mt-4 text-[15px] leading-relaxed text-fg-muted">
          The console manages the member list, access policies and the gate contract. Only wallets that hold the
          <code className="mx-1 rounded bg-white/[0.05] px-1.5 py-0.5 text-[12.5px] text-violet-400">ISSUER_ROLE</code>
          or admin role <em>on the contract</em> can sign in; the server checks the chain, not a password list.
        </p>
        <ul className="mt-6 space-y-3 text-[14px] text-fg-muted">
          <li className="flex gap-3"><Fingerprint className="mt-0.5 size-4 shrink-0 text-violet-400" />You sign a one-time challenge. No transaction, no fee.</li>
          <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-violet-400" />Sessions last one hour and are kept only in this tab’s memory.</li>
        </ul>
      </div>
      <div className="panel-focus self-start p-7">
        {!wallet.address ? (
          <>
            <h2 className="text-[17px] font-semibold">Connect your wallet</h2>
            <p className="mt-1 text-[14px] text-fg-muted">Use the wallet that was granted the issuer role.</p>
            <Button className="mt-6 w-full" icon={Wallet} onClick={wallet.connect} loading={wallet.status === 'connecting'}>
              {wallet.available ? 'Connect MetaMask' : 'MetaMask not detected'}
            </Button>
          </>
        ) : (
          <>
            <h2 className="text-[17px] font-semibold">Sign in as {shortAddress(wallet.address)}</h2>
            <p className="mt-1 text-[14px] text-fg-muted">Your wallet will ask you to sign a message from Clearance Gate.</p>
            <Button className="mt-6 w-full" icon={Fingerprint} onClick={signIn} loading={busy} disabled={status !== 'ready'}>
              Sign in
            </Button>
          </>
        )}
        {status !== 'ready' && <Notice tone="warn" className="mt-4">The gate service is offline, so sign-in is unavailable.</Notice>}
        {error && (
          <Notice tone="bad" className="mt-4" title={error.code === 'not_issuer' ? 'Not an issuer' : 'Sign-in failed'}>
            {error.message}
          </Notice>
        )}
        {wallet.error && <Notice tone="bad" className="mt-4">{wallet.error.message}</Notice>}
      </div>
    </div>
  );
}
