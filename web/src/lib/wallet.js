// MetaMask / EIP-1193 helpers built on ethers v6.
// ethers is loaded on first wallet use so it stays out of the initial bundle.
const loadEthers = () => import('ethers');
import { GATE_ABI } from './contract.js';

export class WalletError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const hasInjectedWallet = () => typeof window !== 'undefined' && !!window.ethereum;

function explain(err) {
  // ethers hides what the wallet said ("could not coalesce error"); its own code and text are one level down.
  const inner = err?.error ?? err?.info?.error;
  const code = inner?.code ?? err?.code;
  if (code === 4001 || err?.code === 'ACTION_REJECTED') return new WalletError('rejected', 'You declined the request in your wallet.');
  if (code === -32002) return new WalletError('pending', 'Your wallet already has a request open. Check the MetaMask window.');
  if (code === 4902) return new WalletError('unknown-chain', 'Your wallet does not know this network yet.');
  if (err?.code === 'UNKNOWN_ERROR' && inner?.message) return new WalletError('wallet', `MetaMask reported: ${inner.message}`);
  return new WalletError('wallet', err?.shortMessage ?? err?.message ?? 'The wallet reported an error.');
}

export async function getProvider() {
  if (!hasInjectedWallet()) throw new WalletError('no-wallet', 'No browser wallet found. Install MetaMask to continue.');
  const { BrowserProvider } = await loadEthers();
  return new BrowserProvider(window.ethereum, 'any');
}

export async function connectWallet() {
  const provider = await getProvider();
  const { getAddress } = await loadEthers();
  try {
    const accounts = await provider.send('eth_requestAccounts', []);
    if (!accounts?.length) throw new WalletError('no-account', 'The wallet did not share an account.');
    const network = await provider.getNetwork();
    return { address: getAddress(accounts[0]), chainId: Number(network.chainId) };
  } catch (err) {
    throw err instanceof WalletError ? err : explain(err);
  }
}

export async function readWalletState() {
  if (!hasInjectedWallet()) return null;
  const provider = await getProvider();
  const { getAddress } = await loadEthers();
  const accounts = await provider.send('eth_accounts', []);
  if (!accounts?.length) return null;
  const network = await provider.getNetwork();
  return { address: getAddress(accounts[0]), chainId: Number(network.chainId) };
}

export async function switchNetwork({ chainId, rpcUrl, name }) {
  const hex = '0x' + chainId.toString(16);
  try {
    await window.ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hex }] });
  } catch (err) {
    const e = explain(err);
    if (e.code !== 'unknown-chain' || !rpcUrl) throw e;
    try {
      await window.ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId: hex, chainName: name, rpcUrls: [rpcUrl], nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 } }],
      });
    } catch (addErr) {
      throw explain(addErr);
    }
  }
}

export async function signMessage(message) {
  try {
    const signer = await (await getProvider()).getSigner();
    return await signer.signMessage(message);
  } catch (err) {
    throw explain(err);
  }
}

export async function gateContract(address) {
  const [{ Contract }, provider] = await Promise.all([loadEthers(), getProvider()]);
  return new Contract(address, GATE_ABI, await provider.getSigner());
}

export { explain as explainWalletError };
