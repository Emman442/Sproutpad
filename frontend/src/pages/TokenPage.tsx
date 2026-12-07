import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AddressDisplay } from '../components/AddressDisplay';
import { PriceChart } from '../components/PriceChart';
import { useWallet } from '../context/WalletContext';
import {
  CURVE_SUPPLY_UNITS,
  EARLY_BUY_MAX_UNITS,
  EARLY_BUY_TRADE_LIMIT,
  TOTAL_SUPPLY_UNITS,
  UNITS_PER_TOKEN,
  applySlippageBps,
  formatProgressBps,
  formatRelativeTime,
  formatTokenUnits,
  formatUgnot,
  formatUtcTimestamp,
  parseDecimalToUnits,
  shortenAddress,
} from '../lib/format';
import {
  ADENA_INSTALL_URL,
  buyToken,
  claimCreatorFees,
  getBalanceOf,
  getToken,
  quoteBuy,
  quoteSell,
  sellToken,
  type TokenSummary,
} from '../lib/gno';

interface TokenPageProps {
  symbol: string;
}

type TradeTab = 'BUY' | 'SELL';
type TxPhase = 'IDLE' | 'CONFIRM' | 'PENDING' | 'SUCCESS' | 'ERROR';

interface TxState {
  phase: TxPhase;
  hash?: string;
  error?: string;
}

export function TokenPage({ symbol }: TokenPageProps) {
  const { installed, account, connecting, connect, refresh: refreshWallet } = useWallet();

  const [token, setToken] = useState<TokenSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [userTokenBalance, setUserTokenBalance] = useState<bigint>(0n);

  const [tradeTab, setTradeTab] = useState<TradeTab>('BUY');
  const [amountInput, setAmountInput] = useState('');
  const [amountTouched, setAmountTouched] = useState(false);
  const [slippagePct, setSlippagePct] = useState('1');
  const [quoteOut, setQuoteOut] = useState<bigint>(0n);
  const [quoting, setQuoting] = useState(false);

  const [tradeTx, setTradeTx] = useState<TxState>({ phase: 'IDLE' });
  const [claimTx, setClaimTx] = useState<TxState>({ phase: 'IDLE' });
  const [copiedHash, setCopiedHash] = useState(false);

  const loadToken = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getToken(symbol);
      setToken(data);
      if (data) {
        document.title = `${data.symbol} (${data.name}) — Sproutpad`;
      } else {
        document.title = `Not found — Sproutpad`;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load token.');
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  const loadBalance = useCallback(async () => {
    if (!account?.address) {
      setUserTokenBalance(0n);
      return;
    }
    try {
      const bal = await getBalanceOf(symbol, account.address);
      setUserTokenBalance(bal);
    } catch {
      setUserTokenBalance(0n);
    }
  }, [symbol, account?.address]);

  useEffect(() => {
    document.title = `${symbol.toUpperCase()} — Sproutpad`;
    setTradeTx({ phase: 'IDLE' });
    setClaimTx({ phase: 'IDLE' });
    setAmountInput('');
    setAmountTouched(false);
    loadToken();
  }, [symbol, loadToken]);

  useEffect(() => {
    loadBalance();
  }, [loadBalance]);

  const parsedInputUnits = parseDecimalToUnits(amountInput);

  // Fetch live quote whenever tab, input, or token state changes
  useEffect(() => {
    let cancelled = false;
    async function runQuote() {
      if (!token || !parsedInputUnits || parsedInputUnits <= 0n) {
        setQuoteOut(0n);
        return;
      }
      setQuoting(true);
      try {
        const out =
          tradeTab === 'BUY'
            ? await quoteBuy(token.symbol, parsedInputUnits)
            : await quoteSell(token.symbol, parsedInputUnits);
        if (!cancelled) {
          setQuoteOut(out);
        }
      } catch {
        if (!cancelled) setQuoteOut(0n);
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }
    runQuote();
    return () => {
      cancelled = true;
    };
  }, [token, tradeTab, parsedInputUnits]);

  const slippageBps = (() => {
    const val = Number(slippagePct);
    if (!Number.isFinite(val) || val < 0.1 || val > 50) return 100n;
    return BigInt(Math.round(val * 100));
  })();

  const inputError = (() => {
    if (!amountInput.trim()) {
      return amountTouched ? 'Enter an amount.' : null;
    }
    if (parsedInputUnits === null || parsedInputUnits <= 0n) {
      return 'Enter a valid positive amount with up to 6 decimals.';
    }
    if (tradeTab === 'BUY' && account && parsedInputUnits > account.ugnotBalance) {
      return 'Amount exceeds your GNOT balance.';
    }
    if (tradeTab === 'SELL' && account && parsedInputUnits > userTokenBalance) {
      return `Amount exceeds your ${token?.symbol ?? ''} balance.`;
    }
    return null;
  })();

  const exceedsEarlyBuyLimit = Boolean(
    token &&
      tradeTab === 'BUY' &&
      token.phase === 'CURVE' &&
      token.trades < EARLY_BUY_TRADE_LIMIT &&
      quoteOut > 0n &&
      userTokenBalance + quoteOut > EARLY_BUY_MAX_UNITS
  );

  const tradeDisabledReason = (() => {
    if (!installed) return 'Install the Adena browser extension to trade.';
    if (!account) return 'Connect your Adena wallet to trade.';
    if (tradeTx.phase === 'CONFIRM' || tradeTx.phase === 'PENDING') return 'Transaction in progress.';
    if (!amountInput.trim()) return 'Enter an amount to trade.';
    if (inputError) return inputError;
    if (exceedsEarlyBuyLimit) return 'Exceeds the 2% early-buy limit.';
    if (quoteOut <= 0n) return 'Waiting for quote.';
    return null;
  })();

  const handleSwitchTab = (next: TradeTab) => {
    setTradeTab(next);
    setAmountInput('');
    setAmountTouched(false);
    setQuoteOut(0n);
    setTradeTx({ phase: 'IDLE' });
  };

  const handleMaxSell = () => {
    setAmountTouched(true);
    if (userTokenBalance <= 0n) {
      setAmountInput('0');
      return;
    }
    const whole = userTokenBalance / UNITS_PER_TOKEN;
    const frac = userTokenBalance % UNITS_PER_TOKEN;
    if (frac === 0n) {
      setAmountInput(whole.toString());
    } else {
      setAmountInput(`${whole.toString()}.${frac.toString().padStart(6, '0').replace(/0+$/, '')}`);
    }
  };

  const handleTradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAmountTouched(true);
    if (!token || !account || tradeDisabledReason || !parsedInputUnits) return;

    setTradeTx({ phase: 'CONFIRM' });
    try {
      const minOut = applySlippageBps(quoteOut, slippageBps);
      setTradeTx({ phase: 'PENDING' });
      const res =
        tradeTab === 'BUY'
          ? await buyToken({
              caller: account.address,
              symbol: token.symbol,
              ugnotIn: parsedInputUnits,
              minTokensOut: minOut,
            })
          : await sellToken({
              caller: account.address,
              symbol: token.symbol,
              tokensIn: parsedInputUnits,
              minQuoteOut: minOut,
            });

      setTradeTx({ phase: 'SUCCESS', hash: res.hash });
      setAmountInput('');
      setAmountTouched(false);
      await Promise.all([loadToken(), loadBalance(), refreshWallet()]);
    } catch (err) {
      setTradeTx({
        phase: 'ERROR',
        error: err instanceof Error ? err.message : 'Transaction failed.',
      });
    }
  };

  const handleClaimFees = async () => {
    if (!token || !account) return;
    setClaimTx({ phase: 'CONFIRM' });
    try {
      setClaimTx({ phase: 'PENDING' });
      const res = await claimCreatorFees({
        caller: account.address,
        symbol: token.symbol,
      });
      setClaimTx({ phase: 'SUCCESS', hash: res.hash });
      await Promise.all([loadToken(), refreshWallet()]);
    } catch (err) {
      setClaimTx({
        phase: 'ERROR',
        error: err instanceof Error ? err.message : 'Could not claim fees.',
      });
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

  if (loading) {
    return (
      <div>
        <div className="breadcrumb">
          <Link to="/tokens">Tokens</Link> / <span className="mono">{symbol.toUpperCase()}</span>
        </div>
        <div className="token-layout" aria-busy="true">
          <div className="token-header-area">
            <div className="skeleton-block" style={{ width: '240px', height: '34px', marginBottom: '12px' }} />
            <div className="skeleton-block" style={{ width: '80%', height: '18px' }} />
          </div>
          <div className="token-progress-area">
            <div className="skeleton-block" style={{ width: '100%', height: '64px' }} />
          </div>
          <div className="token-chart-area">
            <div className="skeleton-block" style={{ width: '100%', height: '200px' }} />
          </div>
          <aside className="token-sidebar">
            <div className="panel-box">
              <div className="skeleton-block" style={{ width: '100%', height: '240px' }} />
            </div>
          </aside>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <div className="breadcrumb">
          <Link to="/tokens">Tokens</Link> / <span className="mono">{symbol.toUpperCase()}</span>
        </div>
        <div className="error-state" role="alert">
          <p className="state-message">{error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadToken}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <div>
        <div className="breadcrumb">
          <Link to="/tokens">Tokens</Link> / <span className="mono">{symbol.toUpperCase()}</span>
        </div>
        <div className="empty-state">
          <p className="state-message">
            No token with symbol {symbol.toUpperCase()} exists in the registry.
          </p>
          <Link to="/tokens" className="btn btn-secondary btn-sm">
            Back to tokens
          </Link>
        </div>
      </div>
    );
  }

  const pct = Math.max(0, Math.min(100, token.progressBps / 100));
  const soldCurveUnits = (CURVE_SUPPLY_UNITS * BigInt(token.progressBps)) / 10_000n;
  const leftOnCurveUnits =
    CURVE_SUPPLY_UNITS > soldCurveUnits ? CURVE_SUPPLY_UNITS - soldCurveUnits : 0n;
  const poolTokenReserveUnits =
    token.phase === 'GRADUATED'
      ? token.poolTokenReserveUnits !== undefined
        ? BigInt(Math.trunc(token.poolTokenReserveUnits))
        : token.priceUgnotPerMillion > 0
          ? (BigInt(Math.trunc(token.reserveUgnot)) * 1_000_000n * UNITS_PER_TOKEN) /
            BigInt(Math.trunc(token.priceUgnotPerMillion))
          : 0n
      : 0n;
  const isCreator = Boolean(account && account.address === token.creator);
  const feeLabel = token.phase === 'CURVE' ? '1% (to creator)' : '0.3% (kept in pool)';

  return (
    <div>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link to="/tokens">Tokens</Link> / <span className="mono">{token.symbol}</span>
      </nav>

      <div className="token-layout">
        <section className="token-header-area">
          <div className="token-title-row">
            <h1 className="display-title page-title">{token.name}</h1>
            <span className="token-detail-symbol">{token.symbol}</span>
            <span
              className={`status-tag ${token.phase === 'GRADUATED' ? 'is-graduated' : ''}`}
            >
              {token.phase}
            </span>
          </div>
          {token.description && <p className="token-description">{token.description}</p>}
        </section>

        <section className="token-progress-area" aria-label="Bonding curve and reserve status">
          {token.phase === 'CURVE' ? (
            <>
              <p className="eyebrow" style={{ marginBottom: 'var(--space-2)' }}>
                BONDING CURVE PROGRESS
              </p>
              <div className="progress-header">
                <span className="progress-raised">{formatUgnot(token.reserveUgnot)}</span>
                <span className="progress-target">
                  {formatProgressBps(token.progressBps)} of ~30 GNOT target
                </span>
              </div>
              <div
                className="progress-track-lg"
                role="progressbar"
                aria-valuenow={Math.round(pct)}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="progress-ticks" aria-hidden="true">
                <span>0</span>
                <span>25</span>
                <span>50</span>
                <span>75</span>
                <span>100</span>
              </div>
            </>
          ) : (
            <>
              <p className="eyebrow" style={{ marginBottom: 'var(--space-2)' }}>
                CONSTANT-PRODUCT POOL
              </p>
              <div className="progress-header">
                <span className="progress-raised">Graduated to permanent pool</span>
                <span className="progress-target">100%</span>
              </div>
              <div
                className="progress-track-lg"
                role="progressbar"
                aria-valuenow={100}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div className="progress-fill" style={{ width: '100%' }} />
              </div>
              <div className="progress-ticks" aria-hidden="true">
                <span>0</span>
                <span>25</span>
                <span>50</span>
                <span>75</span>
                <span>100</span>
              </div>
              <div className="pool-reserves-grid">
                <div>
                  <span className="pool-stat-label">— GNOT in pool</span>
                  <span className="pool-stat-val">{formatUgnot(token.reserveUgnot)}</span>
                </div>
                <div>
                  <span className="pool-stat-label">— Tokens in pool</span>
                  <span className="pool-stat-val">
                    {formatTokenUnits(poolTokenReserveUnits)} {token.symbol}
                  </span>
                </div>
                <div>
                  <span className="pool-stat-label">— Pool fee</span>
                  <span className="pool-stat-val">0.3% (permanent)</span>
                </div>
              </div>
            </>
          )}
        </section>

        <PriceChart token={token} />

        <section className="token-trades-area" aria-labelledby="recent-trades-heading">
          <div className="section-heading-row">
            <p className="eyebrow" id="recent-trades-heading" style={{ marginBottom: 0 }}>
              RECENT TRADES
            </p>
            <span className="muted-cell mono">
              {token.trades} total
            </span>
          </div>

          {token.recent.length === 0 ? (
            <div className="empty-state">
              <p className="state-message">No trades have been executed for this token yet.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <caption className="sr-only">Recent trades for {token.symbol}</caption>
                <thead>
                  <tr>
                    <th scope="col">Time</th>
                    <th scope="col">Side</th>
                    <th scope="col">Account</th>
                    <th scope="col" className="is-right">
                      {token.symbol}
                    </th>
                    <th scope="col" className="is-right">
                      GNOT
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {token.recent.map((t, i) => (
                    <tr key={`${t.at}-${t.who}-${i}`}>
                      <td className="muted-cell col-age" title={formatUtcTimestamp(t.at)}>
                        {formatRelativeTime(t.at)}
                      </td>
                      <td className="col-primary">
                        <span className={t.buy ? 'side-buy' : 'side-sell'}>
                          {t.buy ? 'Buy' : 'Sell'}
                        </span>
                        {' · '}
                        <span className="mono">{formatTokenUnits(t.tokens)}</span>
                      </td>
                      <td className="mono muted-cell col-secondary" title={t.who}>
                        {shortenAddress(t.who)}
                      </td>
                      <td className="is-right mono col-hide-mobile">
                        {formatTokenUnits(t.tokens)}
                      </td>
                      <td className="is-right mono col-metric">
                        {formatUgnot(t.ugnot, false)} GNOT
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="token-sidebar" aria-label="Trade and token details">
          <div className="panel-box token-trade-box">
            <div className="trade-tabs" role="tablist" aria-label="Trade direction">
              <button
                type="button"
                role="tab"
                aria-selected={tradeTab === 'BUY'}
                className={`trade-tab ${tradeTab === 'BUY' ? 'is-active' : ''}`}
                onClick={() => handleSwitchTab('BUY')}
              >
                Buy
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tradeTab === 'SELL'}
                className={`trade-tab ${tradeTab === 'SELL' ? 'is-active' : ''}`}
                onClick={() => handleSwitchTab('SELL')}
              >
                Sell
              </button>
            </div>

            <form onSubmit={handleTradeSubmit} noValidate>
              <div className="field-group">
                <div className="field-label-row">
                  <label htmlFor="trade-amount-input" className="field-label">
                    {tradeTab === 'BUY' ? 'Pay' : 'Sell'}
                  </label>
                  {account && (
                    <span className="field-meta mono">
                      Bal:{' '}
                      {tradeTab === 'BUY'
                        ? formatUgnot(account.ugnotBalance)
                        : `${formatTokenUnits(userTokenBalance)} ${token.symbol}`}
                    </span>
                  )}
                </div>

                <div className="input-with-unit">
                  <input
                    id="trade-amount-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.0"
                    className={`input-box mono ${inputError ? 'is-error' : ''}`}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    onBlur={() => setAmountTouched(true)}
                  />
                  {tradeTab === 'BUY' ? (
                    <span className="input-unit-tag">GNOT</span>
                  ) : (
                    <button
                      type="button"
                      className="input-action-btn"
                      onClick={handleMaxSell}
                      disabled={!account || userTokenBalance <= 0n}
                    >
                      Max
                    </button>
                  )}
                </div>

                {inputError && <p className="field-error">{inputError}</p>}

                {tradeTab === 'BUY' && (
                  <div className="quick-amounts" aria-label="Quick GNOT amounts">
                    {['0.1', '1', '5'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="quick-btn"
                        onClick={() => {
                          setAmountInput(preset);
                          setAmountTouched(true);
                        }}
                      >
                        {preset} GNOT
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <dl className="kv-list">
                <div className="kv-row">
                  <dt className="kv-term">Estimated received</dt>
                  <dd className="kv-val mono">
                    {quoting
                      ? '...'
                      : tradeTab === 'BUY'
                        ? `${formatTokenUnits(quoteOut)} ${token.symbol}`
                        : formatUgnot(quoteOut)}
                  </dd>
                </div>
                <div className="kv-row">
                  <dt className="kv-term">Price per 1M</dt>
                  <dd className="kv-val mono">{formatUgnot(token.priceUgnotPerMillion)}</dd>
                </div>
                <div className="kv-row">
                  <dt className="kv-term">Fee</dt>
                  <dd className="kv-val">{feeLabel}</dd>
                </div>
              </dl>

              <div className="slippage-row">
                <span>Max slippage</span>
                <div className="slippage-options">
                  {['0.5', '1', '2'].map((pctOpt) => (
                    <button
                      key={pctOpt}
                      type="button"
                      className={`slippage-btn ${slippagePct === pctOpt ? 'is-active' : ''}`}
                      onClick={() => setSlippagePct(pctOpt)}
                    >
                      {pctOpt}%
                    </button>
                  ))}
                  <input
                    type="text"
                    aria-label="Custom slippage percentage"
                    className="slippage-custom"
                    value={slippagePct}
                    onChange={(e) => setSlippagePct(e.target.value)}
                  />
                </div>
              </div>

              {exceedsEarlyBuyLimit && (
                <div className="inline-note is-error" role="status">
                  Exceeds the early-buy limit. During a token&apos;s first 20 trades, one address
                  can hold at most 2% of the curve (16,000,000 {token.symbol}).
                </div>
              )}

              {!installed ? (
                <a
                  href={ADENA_INSTALL_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-full"
                >
                  Install Adena
                </a>
              ) : !account ? (
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  onClick={connect}
                  disabled={connecting}
                >
                  {connecting ? 'Connecting...' : 'Connect wallet'}
                </button>
              ) : (
                <button
                  type="submit"
                  className="btn btn-primary btn-full"
                  disabled={Boolean(tradeDisabledReason)}
                  title={tradeDisabledReason || undefined}
                >
                  {tradeTx.phase === 'CONFIRM'
                    ? 'Confirm in Adena...'
                    : tradeTx.phase === 'PENDING'
                      ? 'Pending...'
                      : `${tradeTab === 'BUY' ? 'Buy' : 'Sell'} ${token.symbol}`}
                </button>
              )}

              {tradeTx.phase !== 'IDLE' && (
                <div
                  className={`tx-status-box ${
                    tradeTx.phase === 'ERROR'
                      ? 'is-error'
                      : tradeTx.phase === 'SUCCESS'
                        ? 'is-success'
                        : ''
                  }`}
                  role="status"
                >
                  {tradeTx.phase === 'CONFIRM' && <span>Confirm in Adena.</span>}
                  {tradeTx.phase === 'PENDING' && <span>Pending confirmation on {token.symbol}.</span>}
                  {tradeTx.phase === 'ERROR' && <span>{tradeTx.error}</span>}
                  {tradeTx.phase === 'SUCCESS' && tradeTx.hash && (
                    <div>
                      <span>Transaction confirmed.</span>
                      <div className="tx-hash-line">
                        <span className="mono" title={tradeTx.hash}>
                          {shortenAddress(tradeTx.hash)}
                        </span>
                        <button
                          type="button"
                          className={`copy-btn ${copiedHash ? 'is-copied' : ''}`}
                          onClick={() => handleCopyHash(tradeTx.hash!)}
                        >
                          {copiedHash ? 'Copied' : 'Copy hash'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </form>
          </div>

          <div className="token-meta-stack">
            <div className="panel-box">
              <p className="eyebrow" style={{ marginBottom: 'var(--space-3)' }}>
                SPECIFICATIONS
              </p>
              <dl className="kv-list">
                <div className="kv-row">
                  <dt className="kv-term">Supply</dt>
                  <dd className="kv-val mono">
                    {formatTokenUnits(TOTAL_SUPPLY_UNITS)} {token.symbol}
                  </dd>
                </div>
                {token.phase === 'CURVE' ? (
                  <div className="kv-row">
                    <dt className="kv-term">Left on the curve</dt>
                    <dd className="kv-val mono">
                      {formatTokenUnits(leftOnCurveUnits)} {token.symbol}
                    </dd>
                  </div>
                ) : (
                  <>
                    <div className="kv-row">
                      <dt className="kv-term">Pool reserves</dt>
                      <dd className="kv-val mono">{formatUgnot(token.reserveUgnot)}</dd>
                    </div>
                    <div className="kv-row">
                      <dt className="kv-term">Pool fee</dt>
                      <dd className="kv-val mono">0.3%</dd>
                    </div>
                  </>
                )}
                <div className="kv-row">
                  <dt className="kv-term">Creator</dt>
                  <dd className="kv-val creator-val">
                    {isCreator && <span className="status-tag">Creator</span>}
                    <AddressDisplay address={token.creator} showCopy />
                  </dd>
                </div>
                <div className="kv-row">
                  <dt className="kv-term">Registry key</dt>
                  {/* <dd className="kv-val mono">{token.registryKey || token.symbol}</dd> */}
                  <AddressDisplay address={token.registryKey || token.symbol} showCopy />
                </div>
                <div className="kv-row">
                  <dt className="kv-term">Launched</dt>
                  <dd className="kv-val" title={formatUtcTimestamp(token.createdAt)}>
                    {formatRelativeTime(token.createdAt)}
                  </dd>
                </div>
              </dl>
            </div>

            {isCreator && (
              <div className="panel-box">
                <p className="eyebrow" style={{ marginBottom: 'var(--space-2)' }}>
                  CREATOR FEES
                </p>
                <div className="kv-list" style={{ marginBottom: 'var(--space-4)' }}>
                  <div className="kv-row">
                    <dt className="kv-term">Unclaimed</dt>
                    <dd className="kv-val mono">{formatUgnot(token.creatorFeesUgnot)}</dd>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-full"
                  disabled={
                    token.creatorFeesUgnot <= 0 ||
                    claimTx.phase === 'CONFIRM' ||
                    claimTx.phase === 'PENDING'
                  }
                  title={token.creatorFeesUgnot <= 0 ? 'No unclaimed fees available.' : undefined}
                  onClick={handleClaimFees}
                >
                  {claimTx.phase === 'CONFIRM'
                    ? 'Confirm in Adena...'
                    : claimTx.phase === 'PENDING'
                      ? 'Pending...'
                      : 'Claim fees'}
                </button>
                {token.creatorFeesUgnot <= 0 && claimTx.phase === 'IDLE' && (
                  <p className="field-meta" style={{ marginTop: 'var(--space-2)' }}>
                    No unclaimed fees available to claim.
                  </p>
                )}

                {claimTx.phase !== 'IDLE' && (
                  <div
                    className={`tx-status-box ${
                      claimTx.phase === 'ERROR'
                        ? 'is-error'
                        : claimTx.phase === 'SUCCESS'
                          ? 'is-success'
                          : ''
                    }`}
                    role="status"
                  >
                    {claimTx.phase === 'CONFIRM' && <span>Confirm in Adena.</span>}
                    {claimTx.phase === 'PENDING' && <span>Pending confirmation.</span>}
                    {claimTx.phase === 'ERROR' && <span>{claimTx.error}</span>}
                    {claimTx.phase === 'SUCCESS' && claimTx.hash && (
                      <span>Fees claimed ({shortenAddress(claimTx.hash)}).</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
