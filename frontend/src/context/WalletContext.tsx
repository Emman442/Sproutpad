import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  connectAdena,
  getTreasuryAddress,
  isAdenaInstalled,
  refreshAdenaAccount,
  type WalletAccount,
} from '../lib/gno';

interface WalletContextValue {
  installed: boolean;
  account: WalletAccount | null;
  connecting: boolean;
  error: string | null;
  treasuryAddress: string | null;
  treasuryLoaded: boolean;
  treasuryError: string | null;
  isTreasury: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  refresh: () => Promise<void>;
  refreshTreasury: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [installed, setInstalled] = useState<boolean>(() => isAdenaInstalled());
  const [account, setAccount] = useState<WalletAccount | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [treasuryAddress, setTreasuryAddress] = useState<string | null>(null);
  const [treasuryLoaded, setTreasuryLoaded] = useState(false);
  const [treasuryError, setTreasuryError] = useState<string | null>(null);

  const refreshTreasury = useCallback(async () => {
    setTreasuryError(null);
    try {
      const addr = await getTreasuryAddress();
      setTreasuryAddress(addr || null);
    } catch (err) {
      setTreasuryAddress(null);
      setTreasuryError(err instanceof Error ? err.message : 'Failed to query treasury address.');
    } finally {
      setTreasuryLoaded(true);
    }
  }, []);

  useEffect(() => {
    setInstalled(isAdenaInstalled());
    const timer = window.setTimeout(() => {
      setInstalled(isAdenaInstalled());
    }, 300);
    refreshTreasury();
    return () => window.clearTimeout(timer);
  }, [refreshTreasury]);

  const connect = useCallback(async () => {
    setError(null);
    setConnecting(true);
    try {
      const acct = await connectAdena();
      setAccount(acct);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect Adena');
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAccount(null);
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    if (!account) return;
    try {
      const updated = await refreshAdenaAccount();
      if (updated) {
        setAccount(updated);
      }
    } catch {
      // Keep current snapshot if refresh fails silently
    }
  }, [account]);

  const isTreasury = Boolean(
    account && treasuryAddress && account.address === treasuryAddress
  );

  return (
    <WalletContext.Provider
      value={{
        installed,
        account,
        connecting,
        error,
        treasuryAddress,
        treasuryLoaded,
        treasuryError,
        isTreasury,
        connect,
        disconnect,
        refresh,
        refreshTreasury,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error('useWallet must be used inside WalletProvider');
  }
  return ctx;
}
