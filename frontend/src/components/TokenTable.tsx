import { Link, useNavigate } from 'react-router-dom';
import {
  formatProgressBps,
  formatRelativeTime,
  formatUgnot,
  formatUtcTimestamp,
  shortenAddress,
} from '../lib/format';
import type { TokenSummary } from '../lib/gno';

interface TokenTableProps {
  tokens: TokenSummary[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  emptyMessage: string;
  emptyActionLabel?: string;
  emptyActionTo?: string;
  caption?: string;
}

export function TokenTable({
  tokens,
  loading,
  error,
  onRetry,
  emptyMessage,
  emptyActionLabel,
  emptyActionTo,
  caption,
}: TokenTableProps) {
  const navigate = useNavigate();
  if (loading) {
    return (
      <div className="table-wrap" aria-busy="true" aria-label="Loading tokens">
        {Array.from({ length: 5 }, (_, idx) => (
          <div className="skeleton-row" key={idx}>
            <div className="skeleton-block" style={{ width: '160px' }} />
            <div className="skeleton-block" style={{ width: '110px' }} />
            <div className="skeleton-block" style={{ width: '80px', marginLeft: 'auto' }} />
            <div className="skeleton-block" style={{ width: '80px' }} />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="error-state" role="alert">
        <p className="state-message">{error}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Retry
        </button>
      </div>
    );
  }

  if (tokens.length === 0) {
    return (
      <div className="empty-state">
        <p className="state-message">{emptyMessage}</p>
        {emptyActionTo && (
          <Link to={emptyActionTo} className="btn btn-primary btn-sm">
            {emptyActionLabel ?? 'Create the first token ✷'}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            <th scope="col">Token</th>
            <th scope="col">Progress</th>
            <th scope="col" className="is-right">
              Price / 1M
            </th>
            <th scope="col" className="is-right">
              Raised
            </th>
            <th scope="col">Creator</th>
            <th scope="col" className="is-right">
              Age
            </th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((token) => {
            const pct = Math.max(0, Math.min(100, token.progressBps / 100));
            const url = `/token/${encodeURIComponent(token.symbol)}`;
            return (
              <tr
                key={token.symbol}
                className="is-clickable"
                onClick={() => navigate(url)}
              >
                <td className="col-primary">
                  <Link
                    to={url}
                    className="token-cell-link"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="token-symbol">{token.symbol}</span>
                    <span className="token-name">{token.name}</span>
                  </Link>
                </td>
                <td className="col-secondary">
                  <div className="inline-progress">
                    <div className="progress-track-sm" aria-hidden="true">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="progress-pct">
                      {token.phase === 'GRADUATED' ? 'Graduated' : formatProgressBps(token.progressBps)}
                    </span>
                  </div>
                </td>
                <td className="is-right mono col-hide-mobile">
                  {formatUgnot(token.priceUgnotPerMillion, false)} GNOT
                </td>
                <td className="is-right mono col-metric">
                  {formatUgnot(token.reserveUgnot, false)} GNOT
                </td>
                <td className="mono muted-cell col-hide-mobile" title={token.creator}>
                  {shortenAddress(token.creator)}
                </td>
                <td
                  className="is-right muted-cell col-age"
                  title={formatUtcTimestamp(token.createdAt)}
                >
                  {formatRelativeTime(token.createdAt)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
