import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWallet } from '../context/WalletContext';
import {
  CREATION_FEE_UGNOT,
  formatUgnot,
  parseDecimalToUnits,
  shortenAddress,
} from '../lib/format';
import { ADENA_INSTALL_URL, createToken, listTokens } from '../lib/gno';

type TxPhase = 'IDLE' | 'CONFIRM' | 'PENDING' | 'SUCCESS' | 'ERROR';

export function LaunchPage() {
  const { installed, account, connecting, connect, refresh: refreshWallet } = useWallet();

  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [firstBuy, setFirstBuy] = useState('');

  const [touched, setTouched] = useState({
    name: false,
    symbol: false,
    description: false,
    firstBuy: false,
  });

  const [existingSymbols, setExistingSymbols] = useState<Set<string>>(new Set());
  const [txPhase, setTxPhase] = useState<TxPhase>('IDLE');
  const [txHash, setTxHash] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);
  const [launchedSymbol, setLaunchedSymbol] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Launch a token — Sproutpad';
    listTokens(0, 200)
      .then((list) => {
        setExistingSymbols(new Set(list.map((t) => t.symbol.toUpperCase())));
      })
      .catch(() => {
        // Non-blocking; realm will still enforce uniqueness
      });
  }, []);

  const trimmedName = name.trim();
  const normalizedSymbol = symbol.trim().toUpperCase();
  const trimmedDesc = description.trim();
  const firstBuyTrimmed = firstBuy.trim();
  const firstBuyUnits = firstBuyTrimmed === '' ? 0n : parseDecimalToUnits(firstBuyTrimmed);

  const RESERVED_SYMBOLS = new Set([
    'GNOT', 'UGNOT', 'GNO', 'USDC', 'USDT', 'DAI', 'ETH', 'WETH', 'BTC', 'WBTC', 'ATOM', 'SOL',
  ]);

  const nameError = (() => {
    if (!trimmedName) return 'Name is required.';
    if (trimmedName.length > 32) return 'Name must be 32 characters or fewer.';
    if (!/^[a-zA-Z0-9 ._ -]+$/.test(trimmedName)) {
      return 'Name can only use letters, digits, spaces, and . _ -';
    }
    return null;
  })();

  const symbolError = (() => {
    if (!normalizedSymbol) return 'Symbol is required.';
    if (!/^[A-Z0-9]{2,10}$/.test(normalizedSymbol)) {
      return 'Symbol must be 2 to 10 uppercase letters or digits.';
    }
    if (RESERVED_SYMBOLS.has(normalizedSymbol)) {
      return `Symbol ${normalizedSymbol} is reserved.`;
    }
    if (existingSymbols.has(normalizedSymbol)) {
      return `Symbol ${normalizedSymbol} is already registered.`;
    }
    return null;
  })();

  const descriptionError = (() => {
    if (description.length > 280) return 'Description must be 280 characters or fewer.';
    for (let i = 0; i < trimmedDesc.length; i += 1) {
      const code = trimmedDesc.charCodeAt(i);
      if (code < 0x20 || code > 0x7e || trimmedDesc[i] === '<' || trimmedDesc[i] === '>') {
        return 'Description must be printable ASCII without < or >.';
      }
    }
    return null;
  })();

  const firstBuyError = (() => {
    if (firstBuyTrimmed === '') return null;
    if (firstBuyUnits === null) {
      return 'Enter a valid GNOT amount with up to 6 decimals.';
    }
    if (firstBuyUnits > 160_000n) {
      return 'First buy exceeds the ~0.15 GNOT early-buy limit (2% of the curve).';
    }
    return null;
  })();

  const totalUgnot = CREATION_FEE_UGNOT + (firstBuyUnits ?? 0n);

  const balanceError =
    account && totalUgnot > account.ugnotBalance
      ? 'Total cost exceeds your wallet GNOT balance.'
      : null;

  const isFormValid =
    !nameError && !symbolError && !descriptionError && !firstBuyError && !balanceError;

  const disabledReason = (() => {
    if (!installed) return 'Install the Adena browser extension to launch a token.';
    if (!account) return 'Connect your Adena wallet to launch a token.';
    if (txPhase === 'CONFIRM' || txPhase === 'PENDING') return 'Transaction in progress.';
    if (nameError) return nameError;
    if (symbolError) return symbolError;
    if (descriptionError) return descriptionError;
    if (firstBuyError) return firstBuyError;
    if (balanceError) return balanceError;
    return null;
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ name: true, symbol: true, description: true, firstBuy: true });
    if (!account || !isFormValid || firstBuyUnits === null) return;

    setTxPhase('CONFIRM');
    setTxError(null);
    setTxHash(null);

    try {
      setTxPhase('PENDING');
      const res = await createToken({
        caller: account.address,
        name: trimmedName,
        symbol: normalizedSymbol,
        description: trimmedDesc,
        firstBuyUgnot: firstBuyUnits,
      });
      setTxPhase('SUCCESS');
      setTxHash(res.hash);
      setLaunchedSymbol(normalizedSymbol);
      setExistingSymbols((prev) => new Set([...prev, normalizedSymbol]));
      await refreshWallet();
    } catch (err) {
      setTxPhase('ERROR');
      setTxError(err instanceof Error ? err.message : 'Transaction failed.');
    }
  };

  return (
    <div>
      <header className="page-header">
        <p className="eyebrow">NEW TOKEN</p>
        <h1 className="display-title page-title">
          Launch a <em>token</em>
        </h1>
        <p className="page-subtitle">
          Fixed supply of 1,000,000,000 tokens with 6 decimals. No admin keys.
        </p>
      </header>

      <div className="launch-layout">
        <form className="launch-form" onSubmit={handleSubmit} noValidate>
          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="launch-name" className="field-label">
                Name
              </label>
              <span className="field-meta">Up to 32 characters</span>
            </div>
            <input
              id="launch-name"
              type="text"
              maxLength={32}
              placeholder="Cedar Commons"
              className={`input-box ${touched.name && nameError ? 'is-error' : ''}`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setTouched((prev) => ({ ...prev, name: true }));
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
            />
            {touched.name && nameError && <p className="field-error">{nameError}</p>}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="launch-symbol" className="field-label">
                Symbol
              </label>
              <span className="field-meta mono">2–10 A–Z / 0–9</span>
            </div>
            <input
              id="launch-symbol"
              type="text"
              maxLength={10}
              placeholder="CEDAR"
              className={`input-box mono ${touched.symbol && symbolError ? 'is-error' : ''}`}
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value.toUpperCase());
                setTouched((prev) => ({ ...prev, symbol: true }));
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, symbol: true }))}
            />
            {touched.symbol && symbolError && <p className="field-error">{symbolError}</p>}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="launch-description" className="field-label">
                Description
              </label>
              <span className="field-meta mono">{description.length} / 280</span>
            </div>
            <textarea
              id="launch-description"
              maxLength={280}
              placeholder="Plain description of what the token represents."
              className={`input-box textarea-box ${
                touched.description && descriptionError ? 'is-error' : ''
              }`}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setTouched((prev) => ({ ...prev, description: true }));
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, description: true }))}
            />
            {touched.description && descriptionError && (
              <p className="field-error">{descriptionError}</p>
            )}
          </div>

          <div className="field-group">
            <div className="field-label-row">
              <label htmlFor="launch-first-buy" className="field-label">
                First buy (optional)
              </label>
              <span className="field-meta">Limit ~0.15 GNOT</span>
            </div>
            <div className="input-with-unit">
              <input
                id="launch-first-buy"
                type="text"
                inputMode="decimal"
                placeholder="0.0"
                className={`input-box mono ${touched.firstBuy && firstBuyError ? 'is-error' : ''}`}
                value={firstBuy}
                onChange={(e) => {
                  setFirstBuy(e.target.value);
                  setTouched((prev) => ({ ...prev, firstBuy: true }));
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, firstBuy: true }))}
              />
              <span className="input-unit-tag">GNOT</span>
            </div>
            {touched.firstBuy && firstBuyError ? (
              <p className="field-error">{firstBuyError}</p>
            ) : (
              <p className="field-meta" style={{ marginTop: '6px' }}>
                During the first 20 trades, a single address can buy at most 2% of the curve
                (about 0.15 GNOT at launch).
              </p>
            )}
          </div>

          {balanceError && <p className="field-error" style={{ marginBottom: '12px' }}>{balanceError}</p>}

          {!installed ? (
            <div className="inline-note">
              Adena wallet is required to sign the launch transaction.{' '}
              <a
                href={ADENA_INSTALL_URL}
                target="_blank"
                rel="noreferrer"
                style={{ color: 'var(--accent)', textDecoration: 'underline' }}
              >
                Install Adena
              </a>
            </div>
          ) : !account ? (
            <div className="inline-note" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
              <span>Connect your Adena wallet to launch.</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={connect}
                disabled={connecting}
              >
                {connecting ? 'Connecting...' : 'Connect wallet'}
              </button>
            </div>
          ) : null}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={Boolean(disabledReason)}
            title={disabledReason || undefined}
          >
            {txPhase === 'CONFIRM'
              ? 'Confirm in Adena...'
              : txPhase === 'PENDING'
                ? 'Pending...'
                : 'Launch token ✷'}
          </button>

          {txPhase !== 'IDLE' && (
            <div
              className={`tx-status-box ${
                txPhase === 'ERROR' ? 'is-error' : txPhase === 'SUCCESS' ? 'is-success' : ''
              }`}
              role="status"
            >
              {txPhase === 'CONFIRM' && <span>Confirm in Adena.</span>}
              {txPhase === 'PENDING' && <span>Pending confirmation on Onyx.</span>}
              {txPhase === 'ERROR' && <span>{txError}</span>}
              {txPhase === 'SUCCESS' && launchedSymbol && (
                <div>
                  <p style={{ margin: '0 0 8px 0' }}>
                    {launchedSymbol} launched.
                    {txHash ? ` Hash: ${shortenAddress(txHash)}` : ''}
                  </p>
                  <Link
                    to={`/token/${encodeURIComponent(launchedSymbol)}`}
                    className="btn btn-secondary btn-sm"
                  >
                    Open {launchedSymbol} page ✧
                  </Link>
                </div>
              )}
            </div>
          )}
        </form>

        <aside className="summary-box" aria-label="Launch cost summary">
          <p className="eyebrow" style={{ marginBottom: 'var(--space-3)' }}>
            COST SUMMARY
          </p>
          <dl className="kv-list">
            <div className="kv-row">
              <dt className="kv-term">Creation fee</dt>
              <dd className="kv-val mono">{formatUgnot(CREATION_FEE_UGNOT)}</dd>
            </div>
            <div className="kv-row">
              <dt className="kv-term">First buy</dt>
              <dd className="kv-val mono">
                {firstBuyUnits !== null && firstBuyUnits > 0n
                  ? formatUgnot(firstBuyUnits)
                  : '0 GNOT'}
              </dd>
            </div>
            <div className="kv-row">
              <dt className="kv-term">Total</dt>
              <dd className="kv-val mono" style={{ color: 'var(--accent)' }}>
                {formatUgnot(totalUgnot)}
              </dd>
            </div>
          </dl>

          <p className="eyebrow" style={{ marginTop: 'var(--space-5)', marginBottom: 'var(--space-3)' }}>
            PARAMETERS
          </p>
          <dl className="kv-list">
            <div className="kv-row">
              <dt className="kv-term">Total supply</dt>
              <dd className="kv-val mono">1,000,000,000</dd>
            </div>
            <div className="kv-row">
              <dt className="kv-term">Curve allocation</dt>
              <dd className="kv-val mono">800,000,000</dd>
            </div>
            <div className="kv-row">
              <dt className="kv-term">Pool reserve</dt>
              <dd className="kv-val mono">200,000,000</dd>
            </div>
            <div className="kv-row">
              <dt className="kv-term">Creator curve fee</dt>
              <dd className="kv-val mono">1%</dd>
            </div>
            <div className="kv-row">
              <dt className="kv-term">Pool fee</dt>
              <dd className="kv-val mono">0.3% (locked)</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
