import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TokenTable } from '../components/TokenTable';
import { formatUgnot } from '../lib/format';
import { listTokens, type TokenSummary } from '../lib/gno';

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Launch for 1 GNOT',
    desc: 'Set a name, a 2 to 10 character symbol, and a short description. Total supply is fixed at 1,000,000,000 tokens with 6 decimals.',
  },
  {
    num: '02',
    title: 'Trade on the curve',
    desc: '800,000,000 tokens trade along a bonding curve raising roughly 30 GNOT. During the first 20 trades, an address can hold at most 2% of the curve.',
  },
  {
    num: '03',
    title: 'Creator fee on curve trades',
    desc: 'Each buy or sell on the curve pays a 1% fee to the creator, claimable at any time. No admin can mint, pause, or withdraw user funds.',
  },
  {
    num: '04',
    title: 'Graduate to permanent pool',
    desc: 'When the curve sells out, the remaining 200,000,000 tokens and raised GNOT pair into a constant-product pool with a 0.3% fee and locked liquidity.',
  },
];

export function HomePage() {
  const [tokens, setTokens] = useState<TokenSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listTokens(0, 100);
      setTokens(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load tokens from chain.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Sproutpad — Bonding-curve launchpad on Gno.land';
    load();
  }, [load]);

  const stats = useMemo(() => {
    const nowSec = Math.floor(Date.now() / 1000);
    const dayAgo = nowSec - 86400;

    let graduatedCount = 0;
    let totalReserveUgnot = 0n;
    let tradesToday = 0;

    for (const token of tokens) {
      if (token.phase === 'GRADUATED') graduatedCount += 1;
      totalReserveUgnot += BigInt(Math.trunc(token.reserveUgnot));
      for (const trade of token.recent) {
        if (trade.at >= dayAgo) {
          tradesToday += 1;
        }
      }
    }

    return {
      launched: tokens.length,
      graduated: graduatedCount,
      reserves: formatUgnot(totalReserveUgnot, false),
      tradesToday,
    };
  }, [tokens]);

  const newestFive = useMemo(
    () => [...tokens].sort((a, b) => b.createdAt - a.createdAt).slice(0, 5),
    [tokens]
  );

  const graduatedFive = useMemo(
    () =>
      tokens
        .filter((t) => t.phase === 'GRADUATED')
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 5),
    [tokens]
  );

  return (
    <div>
      <section className="hero-section">
        <p className="eyebrow">A BONDING CURVE LAUNCHPAD</p>
        <h1 className="display-title hero-title">
          Launch tokens on Gno, <em>from curve to pool</em>
        </h1>
        <p className="hero-subtitle">
          Deploy a fixed-supply token for 1 GNOT, trade along an automated bonding curve, and
          graduate directly into permanent liquidity on the Onyx testnet.
        </p>
        <div className="hero-actions">
          <Link to="/launch" className="btn btn-primary">
            <span>Launch a token</span>
            <span aria-hidden="true">✷</span>
          </Link>
          <Link to="/tokens" className="btn btn-secondary">
            <span>Browse tokens</span>
          </Link>
        </div>
      </section>

      <section aria-label="Launchpad statistics">
        {loading ? (
          <div className="stats-strip" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <div className="stat-cell" key={i}>
                <div className="skeleton-block" style={{ width: '96px', marginBottom: '12px' }} />
                <div className="skeleton-block" style={{ width: '64px', height: '30px' }} />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="error-state" role="alert" style={{ marginTop: 'var(--space-5)' }}>
            <p className="state-message">Unable to reach Onyx RPC: {error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
              Retry
            </button>
          </div>
        ) : (
          <div className="stats-strip">
            <div className="stat-cell">
              <span className="stat-label">— Tokens launched</span>
              <span className="stat-value">{stats.launched}</span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">— Graduated</span>
              <span className="stat-value is-accent">{stats.graduated}</span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">— GNOT in reserves</span>
              <span className="stat-value">{stats.reserves}</span>
            </div>
            <div className="stat-cell">
              <span className="stat-label">— Trades today</span>
              <span className="stat-value">{stats.tradesToday}</span>
            </div>
          </div>
        )}
      </section>

      <section className="home-section" aria-labelledby="how-it-works-heading">
        <p className="eyebrow" id="how-it-works-heading">
          01 · HOW IT WORKS
        </p>
        <ol className="steps-list">
          {HOW_IT_WORKS_STEPS.map((step) => (
            <li className="step-row" key={step.num}>
              <span className="step-num">{step.num}</span>
              <h2 className="step-title">{step.title}</h2>
              <p className="step-desc">{step.desc}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="home-tables-stack">
        <section aria-labelledby="new-launches-heading">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow" id="new-launches-heading">
                02 · NEW LAUNCHES
              </p>
            </div>
            <Link to="/tokens" className="section-link">
              All tokens ✧
            </Link>
          </div>
          <TokenTable
            tokens={newestFive}
            loading={loading}
            error={error}
            onRetry={load}
            emptyMessage="No tokens launched yet — create the first token"
            emptyActionLabel="Create the first token ✷"
            emptyActionTo="/launch"
            caption="Five newest token launches"
          />
        </section>

        <section aria-labelledby="graduated-heading">
          <div className="section-heading-row">
            <div>
              <p className="eyebrow" id="graduated-heading">
                03 · GRADUATED
              </p>
            </div>
            <Link to="/tokens" className="section-link">
              Browse directory ✧
            </Link>
          </div>
          <TokenTable
            tokens={graduatedFive}
            loading={loading}
            error={error}
            onRetry={load}
            emptyMessage="No tokens have completed their bonding curve yet."
            caption="Five newest graduated tokens"
          />
        </section>
      </div>
    </div>
  );
}
