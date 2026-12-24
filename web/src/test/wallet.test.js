import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { signMessage } from '../lib/wallet.js';

const ACCOUNT = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const rpcError = (code, message) => Object.assign(new Error(message), { code });

/** Connected, but like MetaMask it may not have shared the account on this network yet. */
function wallet({ granted = false, onAsk = () => {} } = {}) {
  const calls = [];
  window.ethereum = {
    async request({ method, params }) {
      calls.push(method);
      if (method === 'eth_chainId') return '0x7a69';
      if (method === 'eth_accounts') return [ACCOUNT];
      if (method === 'wallet_requestPermissions') {
        onAsk(params[0]);
        granted = true;
        return [];
      }
      if (method === 'personal_sign' && granted) return '0xsigned';
      throw rpcError(4100, 'The requested account and/or method has not been authorized by the user.');
    },
  };
  return calls;
}

// signMessage loads ethers on first use, which can take seconds on a busy machine.
beforeAll(() => import('ethers'), 60_000);

afterEach(() => {
  delete window.ethereum;
});

describe('signMessage', () => {
  it('asks for the account on this network when the wallet refuses, then signs', async () => {
    let asked;
    const calls = wallet({ onAsk: (p) => (asked = p) });
    expect(await signMessage('hello')).toBe('0xsigned');
    expect(asked['endowment:permitted-chains'].caveats[0].value).toEqual(['0x7a69']);
    expect(calls.filter((m) => m === 'personal_sign')).toHaveLength(2);
  });

  it('does not ask when access is already there', async () => {
    const calls = wallet({ granted: true });
    expect(await signMessage('hello')).toBe('0xsigned');
    expect(calls).not.toContain('wallet_requestPermissions');
  });

  it('reports a declined request', async () => {
    wallet({ onAsk: () => { throw rpcError(4001, 'User rejected the request.'); } });
    await expect(signMessage('hello')).rejects.toMatchObject({ code: 'rejected' });
  });
});
