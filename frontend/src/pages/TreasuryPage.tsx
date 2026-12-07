import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AddressDisplay } from '../components/AddressDisplay';
import { useWallet } from '../context/WalletContext';
import { formatUgnot, shortenAddress } from '../lib/format';
import { claimProtocolFees, getProtocolFees, getTokenCount } from '../lib/gno';

type TxPhase = 'IDLE' | 'CONFIRM' | 'PENDING' | 'SUCCESS' | 'ERROR';

export function TreasuryPage() {
  const {
    account,
    treasuryAddress,
    treasuryLoaded,
    treasuryError,
    isTreasury,
    refresh: refreshWallet,
    refreshTreasury,
  } = useWallet();

  const [protocolFeesUgnot, setProtocolFeesUgnot] = useState<bigint>(0n);
  const [launchesCount, setLaunchesCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [txPhase, setTxPhase] = useState<TxPhase>('IDLE');
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const loadTreasuryData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fees, count] = await Promise.all([getProtocolFees(), getTokenCount()]);
      setProtocolFeesUgnot(fees);
      setLaunchesCount(count);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load treasury data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Treasury — Sproutpad';
  }, []);

  useEffect(() => {
    if (isTreasury) {
      loadTreasuryData();
    }
  }, [isTreasury, loadTreasuryData]);

  const handleClaim = async () => {
    if (!account || !isTreasury || protocolFeesUgnot <= 0n) return;
    setTxPhase('CONFIRM');
    setTxHash(null);
    setTxError(null);
    try {
      setTxPhase('PENDING');
      const res = await claimProtocolFees({ caller: account.address });
      setTxPhase('SUCCESS');
      setTxHash(res.hash);
      await Promise.all([loadTreasuryData(), refreshWallet()]);
    } catch (err) {
      setTxPhase('ERROR');
      setTxError(err instanceof Error ? err.message : 'Failed to claim creation fees.');
    }
  };

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (!treasuryLoaded) {
    return (
      <div className="treasury-layout" aria-busy="true">
        <div className="panel-box">
          <div className="skeleton-block" style={{ width: '180px', height: '24px', marginBottom: '16px' }} />
          <div className="skeleton-block" style={{ width: '100%', height: '96px' }} />
        </div>
      </div>
    );
  }

  if (treasuryError) {
    return (
      <div>
        <header className="page-header">
          <p className="eyebrow">PROTOCOL TREASURY</p>
          <h1 className="display-title page-title">Treasury</h1>
        </header>
        <div className="error-state" role="alert">
          <p className="state-message">{treasuryError}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={refreshTreasury}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!isTreasury || !treasuryAddress) {
    return (
      <div>
        <header className="page-header">
          <p className="eyebrow">PROTOCOL TREASURY</p>
          <h1 className="display-title page-title">Treasury</h1>
        </header>
        <div className="empty-state">
          <p className="state-message">Only the deploying address can use this page.</p>
          <Link to="/" className="btn btn-secondary btn-sm">
            Return home
          </Link>
        </div>
      </div>
    );
  }

  const isBusy = txPhase === 'CONFIRM' || txPhase === 'PENDING';
  const disabledReason = isBusy
    ? 'Transaction in progress.'
    : protocolFeesUgnot <= 0n
      ? 'No unclaimed creation fees available.'
      : null;

  return (
    <div>
      <header className="page-header">
        <p className="eyebrow">PROTOCOL TREASURY</p>
        <h1 className="display-title page-title">
          Creation <em>fees</em>
        </h1>
      </header>

      <div className="treasury-layout">
        {loading ? (
          <div className="panel-box" aria-busy="true">
            <div className="skeleton-block" style={{ width: '100%', height: '120px' }} />
          </div>
        ) : error ? (
          <div className="error-state" role="alert">
            <p className="state-message">{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadTreasuryData}>
              Retry
            </button>
          </div>
        ) : (
          <div className="panel-box">
            <dl className="kv-list" style={{ marginBottom: 'var(--space-5)' }}>
              <div className="kv-row">
                <dt className="kv-term">Unclaimed creation fees</dt>
                <dd className="kv-val mono" style={{ color: 'var(--accent)' }}>
                  {formatUgnot(protocolFeesUgnot)}
                </dd>
              </div>
              <div className="kv-row">
                <dt className="kv-term">Launches so far</dt>
                <dd className="kv-val mono">{launchesCount}</dd>
              </div>
              <div className="kv-row">
                <dt className="kv-term">Treasury address</dt>
                <dd className="kv-val">
                  <AddressDisplay address={treasuryAddress} showCopy />
                </dd>
              </div>
            </dl>

            <button
              type="button"
              className="btn btn-primary btn-full"
              disabled={Boolean(disabledReason)}
              title={disabledReason || undefined}
              onClick={handleClaim}
            >
              {txPhase === 'CONFIRM'
                ? 'Confirm in Adena...'
                : txPhase === 'PENDING'
                  ? 'Pending...'
                  : 'Claim creation fees ✷'}
            </button>

            {protocolFeesUgnot <= 0n && txPhase === 'IDLE' && (
              <p className="field-meta" style={{ marginTop: 'var(--space-2)' }}>
                No unclaimed creation fees to collect.
              </p>
            )}

            {txPhase !== 'IDLE' && (
              <div
                className={`tx-status-box ${
                  txPhase === 'ERROR'
                    ? 'is-error'
                    : txPhase === 'SUCCESS'
                      ? 'is-success'
                      : ''
                }`}
                role="status"
              >
                {txPhase === 'CONFIRM' && <span>Confirm in Adena.</span>}
                {txPhase === 'PENDING' && <span>Pending confirmation on Onyx.</span>}
                {txPhase === 'ERROR' && <span>{txError}</span>}
                {txPhase === 'SUCCESS' && txHash && (
                  <div>
                    <span>Creation fees claimed.</span>
                    <div className="tx-hash-line">
                      <span className="mono" title={txHash}>
                        {shortenAddress(txHash)}
                      </span>
                      <button
                        type="button"
                        className={`copy-btn ${copiedHash ? 'is-copied' : ''}`}
                        onClick={() => handleCopyHash(txHash)}
                      >
                        {copiedHash ? 'Copied' : 'Copy hash'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <p className="treasury-note">
          This address can only collect the 1 GNOT creation fees and cannot touch user funds, token
          supply, or pool liquidity.
        </p>
      </div>
    </div>
  );
}
