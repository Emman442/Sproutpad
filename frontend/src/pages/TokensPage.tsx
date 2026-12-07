import { useCallback, useEffect, useMemo, useState } from 'react';
import { TokenTable } from '../components/TokenTable';
import { listTokens, type TokenSummary } from '../lib/gno';

type FilterTab = 'ALL' | 'CURVE' | 'GRADUATED';
type SortOption = 'NEWEST' | 'CLOSEST' | 'VOLUME';

export function TokensPage() {
  const [tokens, setTokens] = useState<TokenSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>('ALL');
  const [sort, setSort] = useState<SortOption>('NEWEST');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listTokens(0, 200);
      setTokens(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tokens.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'Tokens — Sproutpad';
    load();
  }, [load]);

  const filteredAndSorted = useMemo(() => {
    const filtered = tokens.filter((token) => {
      if (filter === 'CURVE') return token.phase === 'CURVE';
      if (filter === 'GRADUATED') return token.phase === 'GRADUATED';
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sort === 'NEWEST') {
        return b.createdAt - a.createdAt;
      }
      if (sort === 'CLOSEST') {
        // Put active curve tokens closest to 100% first, then graduated
        if (a.phase !== b.phase) {
          return a.phase === 'CURVE' ? -1 : 1;
        }
        if (b.progressBps !== a.progressBps) {
          return b.progressBps - a.progressBps;
        }
        return b.createdAt - a.createdAt;
      }
      // VOLUME
      return b.volumeUgnot - a.volumeUgnot;
    });
  }, [tokens, filter, sort]);

  const emptyMessage =
    tokens.length === 0
      ? 'No tokens launched yet — create the first token'
      : filter === 'CURVE'
        ? 'No tokens are currently trading on the bonding curve.'
        : 'No tokens have graduated into a pool yet.';

  return (
    <div>
      <header className="page-header">
        <p className="eyebrow">TOKEN DIRECTORY</p>
        <h1 className="display-title page-title">
          Launched <em>tokens</em>
        </h1>
        <p className="page-subtitle">
          Every token registered on the Sproutpad realm, ordered by your selection.
        </p>
      </header>

      <div className="controls-bar">
        <div className="segmented-tabs" role="tablist" aria-label="Filter by phase">
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'ALL'}
            className={`tab-btn ${filter === 'ALL' ? 'is-active' : ''}`}
            onClick={() => setFilter('ALL')}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'CURVE'}
            className={`tab-btn ${filter === 'CURVE' ? 'is-active' : ''}`}
            onClick={() => setFilter('CURVE')}
          >
            On the curve
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'GRADUATED'}
            className={`tab-btn ${filter === 'GRADUATED' ? 'is-active' : ''}`}
            onClick={() => setFilter('GRADUATED')}
          >
            Graduated
          </button>
        </div>

        <label className="sort-control">
          <span>Sort by</span>
          <select
            className="select-input"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOption)}
          >
            <option value="NEWEST">Newest</option>
            <option value="CLOSEST">Closest to graduating</option>
            <option value="VOLUME">Most volume</option>
          </select>
        </label>
      </div>

      <TokenTable
        tokens={filteredAndSorted}
        loading={loading}
        error={error}
        onRetry={load}
        emptyMessage={emptyMessage}
        emptyActionLabel={tokens.length === 0 ? 'Create the first token ✷' : undefined}
        emptyActionTo={tokens.length === 0 ? '/launch' : undefined}
        caption="Directory of launched tokens"
      />
    </div>
  );
}
