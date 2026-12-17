// MetaMask / EIP-1193 helpers built on ethers v6.
import { BrowserProvider, Contract, getAddress } from 'ethers';
import { GATE_ABI } from './contract.js';

export class WalletError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const hasInjectedWallet = () => typeof window !== 'undefined' && !!window.ethereum;

function explain(err) {
  const code = err?.code ?? err?.info?.error?.code;
  if (code === 4001 || code === 'ACTION_REJECTED') return new WalletError('rejected', 'You declined the request in your wallet.');
  if (code === -32002) return new WalletError('pending', 'Your wallet already has a request open. Check the MetaMask window.');
  if (code === 4902) return new WalletError('unknown-chain', 'Your wallet does not know this network yet.');
  return new WalletError('wallet', err?.shortMessage ?? err?.message ?? 'The wallet reported an error.');
}

export function getProvider() {
  if (!hasInjectedWallet()) throw new WalletError('no-wallet', 'No browser wallet found. Install MetaMask to continue.');
  return new BrowserProvider(window.ethereum, 'any');
}

export async function connectWallet() {
  const provider = getProvider();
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
  const provider = getProvider();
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
    const signer = await getProvider().getSigner();
    return await signer.signMessage(message);
  } catch (err) {
    throw explain(err);
  }
}

export async function gateContract(address) {
  const signer = await getProvider().getSigner();
  return new Contract(address, GATE_ABI, signer);
}

export { explain as explainWalletError };
