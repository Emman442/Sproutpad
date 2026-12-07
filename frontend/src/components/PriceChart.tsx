import { UNITS_PER_TOKEN, formatUgnot } from '../lib/format';
import type { TokenSummary } from '../lib/gno';

interface PriceChartProps {
  token: TokenSummary;
}

interface ChartPoint {
  index: number;
  priceUgnotPerMillion: number;
}

export function PriceChart({ token }: PriceChartProps) {
  const chronological = [...token.recent].reverse();

  const points: ChartPoint[] = chronological
    .filter((t) => t.tokens > 0 && t.ugnot > 0)
    .map((t, idx) => {
      const priceBig = (BigInt(t.ugnot) * 1_000_000n * UNITS_PER_TOKEN) / BigInt(t.tokens);
      return {
        index: idx + 1,
        priceUgnotPerMillion: Number(priceBig),
      };
    });

  if (points.length === 0) {
    return (
      <section className="token-chart-area" aria-label="Price chart">
        <div className="chart-header">
          <div>
            <p className="eyebrow" style={{ marginBottom: '4px' }}>
              PRICE PER 1M TOKENS
            </p>
            <span className="mono">{formatUgnot(token.priceUgnotPerMillion)}</span>
          </div>
        </div>
        <p className="state-message">
          No trades recorded yet. Initial curve price is {formatUgnot(token.priceUgnotPerMillion)} per
          1,000,000 {token.symbol}.
        </p>
      </section>
    );
  }

  // If only 1 trade exists, anchor start and trade point so a line segment renders cleanly
  const plotPoints =
    points.length === 1
      ? [
          { index: 0, priceUgnotPerMillion: points[0].priceUgnotPerMillion },
          points[0],
        ]
      : points;

  const width = 640;
  const height = 220;
  const padLeft = 86;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = plotPoints.map((p) => p.priceUgnotPerMillion);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = rawMax - rawMin;
  const minVal = span === 0 ? Math.max(0, Math.floor(rawMin * 0.85)) : Math.max(0, rawMin - span * 0.1);
  const maxVal = span === 0 ? Math.ceil(rawMax * 1.15) || 1000 : rawMax + span * 0.1;
  const range = Math.max(1, maxVal - minVal);

  const coords = plotPoints.map((pt, i) => {
    const x = padLeft + (plotPoints.length > 1 ? (i / (plotPoints.length - 1)) * plotW : plotW / 2);
    const y = padTop + plotH - ((pt.priceUgnotPerMillion - minVal) / range) * plotH;
    return { x, y, pt };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  const gridSteps = [0, 0.25, 0.5, 0.75, 1];

  return (
    <section className="token-chart-area" aria-label="Price per 1M tokens chart">
      <div className="chart-header">
        <div>
          <p className="eyebrow" style={{ marginBottom: '4px' }}>
            PRICE PER 1M TOKENS
          </p>
          <span className="mono">{formatUgnot(token.priceUgnotPerMillion)}</span>
        </div>
        <span className="muted-cell mono">
          {points.length} {points.length === 1 ? 'trade' : 'trades'}
        </span>
      </div>

      <svg
        className="chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Price history of ${token.symbol} across ${points.length} trades`}
      >
        {gridSteps.map((step) => {
          const y = padTop + plotH - step * plotH;
          const labelVal = Math.round(minVal + step * range);
          return (
            <g key={step}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="var(--border-hairline)"
                strokeWidth="1"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {formatUgnot(labelVal, false)}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.75"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polylinePoints}
        />

        {coords.length <= 40 &&
          coords.map((c, idx) => (
            <circle key={idx} cx={c.x} cy={c.y} r="2.25" fill="var(--accent)">
              <title>
                Trade {c.pt.index}: {formatUgnot(c.pt.priceUgnotPerMillion)} / 1M
              </title>
            </circle>
          ))}

        <text
          x={padLeft}
          y={height - 6}
          textAnchor="start"
          fill="var(--text-muted)"
          fontSize="11"
          fontFamily="var(--font-mono)"
        >
          Trade {plotPoints[0].index}
        </text>
        <text
          x={width - padRight}
          y={height - 6}
          textAnchor="end"
          fill="var(--text-muted)"
          fontSize="11"
          fontFamily="var(--font-mono)"
        >
          Trade {plotPoints[plotPoints.length - 1].index}
        </text>
      </svg>
    </section>
  );
}
