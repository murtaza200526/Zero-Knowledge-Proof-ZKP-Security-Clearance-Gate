import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { connectWallet, hasInjectedWallet, readWalletState, switchNetwork } from '../lib/wallet.js';
import { destroyVault, newCredential, openVault, restoreBackup, sealVault, vaultExists } from '../lib/vault.js';

// ---------------------------------------------------------------------------
// Service config (/api/config)
// ---------------------------------------------------------------------------

const ConfigContext = createContext(null);

function ConfigProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', config: null, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: s.config ? 'refreshing' : 'loading' }));
    try {
      const config = await api.config();
      setState({ status: 'ready', config, error: null });
    } catch (error) {
      setState({ status: error.code === 'offline' || error.code === 'timeout' ? 'offline' : 'error', config: null, error });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // While offline, check again every 20 s so the app recovers on its own once the backend starts.
  useEffect(() => {
    if (state.status !== 'offline' && state.status !== 'error') return;
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [state.status, load]);

  const value = useMemo(() => ({ ...state, reload: load }), [state, load]);
  return <ConfigContext.Provider value={value}>{children}</ConfigContext.Provider>;
}

export const useServiceConfig = () => useContext(ConfigContext);

// ---------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------

const WalletContext = createContext(null);

function WalletProvider({ children }) {
  const { config } = useServiceConfig();
  const [wallet, setWallet] = useState({ address: null, chainId: null });
  const [status, setStatus] = useState('idle'); // idle | connecting | error
  const [error, setError] = useState(null);

  useEffect(() => {
    readWalletState()
      .then((w) => w && setWallet(w))
      .catch(() => {});
    if (!hasInjectedWallet()) return;
    const onAccounts = (accounts) => setWallet((w) => ({ ...w, address: accounts?.[0] ?? null }));
    const onChain = (hex) => setWallet((w) => ({ ...w, chainId: Number(hex) }));
    window.ethereum.on?.('accountsChanged', onAccounts);
    window.ethereum.on?.('chainChanged', onChain);
    return () => {
      window.ethereum.removeListener?.('accountsChanged', onAccounts);
      window.ethereum.removeListener?.('chainChanged', onChain);
    };
  }, []);

  const connect = useCallback(async () => {
    setStatus('connecting');
    setError(null);
    try {
      setWallet(await connectWallet());
      setStatus('idle');
    } catch (err) {
      setError(err);
      setStatus('error');
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setStatus('idle');
  }, []);

  const expectedChainId = config?.chainId ?? null;
  const wrongNetwork = !!wallet.address && expectedChainId !== null && wallet.chainId !== expectedChainId;

  const fixNetwork = useCallback(async () => {
    if (!config) return;
    setError(null);
    try {
      await switchNetwork({ chainId: config.chainId, rpcUrl: config.network?.rpcUrl, name: config.network?.name });
    } catch (err) {
      setError(err);
    }
  }, [config]);

  const value = useMemo(
    () => ({
      ...wallet,
      status,
      error,
      connect,
      clearError,
      wrongNetwork,
      fixNetwork,
      available: hasInjectedWallet(),
    }),
    [wallet, status, error, connect, clearError, wrongNetwork, fixNetwork],
  );
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export const useWallet = () => useContext(WalletContext);

// ---------------------------------------------------------------------------
// Credential vault
// ---------------------------------------------------------------------------

const VaultContext = createContext(null);
const AUTO_LOCK_MS = 15 * 60_000;

function VaultProvider({ children }) {
  const [state, setState] = useState(() => (vaultExists() ? 'locked' : 'none'));
  const [credentials, setCredentials] = useState([]);
  // The passphrase is held only in memory while unlocked, to re-encrypt on change.
  const passRef = useRef(null);
  const lockTimer = useRef(null);

  const lock = useCallback(() => {
    passRef.current = null;
    setCredentials([]);
    setState(vaultExists() ? 'locked' : 'none');
  }, []);

  const touch = useCallback(() => {
    clearTimeout(lockTimer.current);
    lockTimer.current = setTimeout(lock, AUTO_LOCK_MS);
  }, [lock]);

  useEffect(() => () => clearTimeout(lockTimer.current), []);

  const persist = useCallback(
    async (next) => {
      await sealVault({ credentials: next }, passRef.current);
      setCredentials(next);
      touch();
    },
    [touch],
  );

  const create = useCallback(
    async (passphrase) => {
      passRef.current = passphrase;
      await sealVault({ credentials: [] }, passphrase);
      setCredentials([]);
      setState('unlocked');
      touch();
    },
    [touch],
  );

  const unlock = useCallback(
    async (passphrase) => {
      const data = await openVault(passphrase);
      passRef.current = passphrase;
      setCredentials(data.credentials ?? []);
      setState('unlocked');
      touch();
    },
    [touch],
  );

  const restore = useCallback(
    async (text, passphrase) => {
      const data = await restoreBackup(text, passphrase);
      passRef.current = passphrase;
      setCredentials(data.credentials);
      setState('unlocked');
      touch();
    },
    [touch],
  );

  const addCredential = useCallback(
    async (label) => {
      const cred = await newCredential(label);
      await persist([cred, ...credentials]);
      return cred;
    },
    [credentials, persist],
  );

  const updateCredential = useCallback(
    async (id, patch) => persist(credentials.map((c) => (c.id === id ? { ...c, ...patch } : c))),
    [credentials, persist],
  );

  const removeCredential = useCallback(async (id) => persist(credentials.filter((c) => c.id !== id)), [credentials, persist]);

  const reset = useCallback(() => {
    destroyVault();
    passRef.current = null;
    setCredentials([]);
    setState('none');
  }, []);

  const value = useMemo(
    () => ({ state, credentials, create, restore, unlock, lock, reset, addCredential, updateCredential, removeCredential }),
    [state, credentials, create, restore, unlock, lock, reset, addCredential, updateCredential, removeCredential],
  );
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export const useVault = () => useContext(VaultContext);

// ---------------------------------------------------------------------------
// Admin session (JWT kept in memory only)
// ---------------------------------------------------------------------------

const AdminContext = createContext(null);

function AdminProvider({ children }) {
  const [session, setSession] = useState(null); // { token, address, role, expiresAt }
  useEffect(() => {
    if (!session) return;
    const ms = session.expiresAt * 1000 - Date.now();
    const t = setTimeout(() => setSession(null), Math.max(ms, 0));
    return () => clearTimeout(t);
  }, [session]);
  const value = useMemo(() => ({ session, setSession, signOut: () => setSession(null) }), [session]);
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export const useAdmin = () => useContext(AdminContext);

export function AppProviders({ children }) {
  return (
    <ConfigProvider>
      <WalletProvider>
        <VaultProvider>
          <AdminProvider>{children}</AdminProvider>
        </VaultProvider>
      </WalletProvider>
    </ConfigProvider>
  );
}
