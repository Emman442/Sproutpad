export const UGNOT_PER_GNOT = 1_000_000n;
export const TOKEN_DECIMALS = 6n;
export const UNITS_PER_TOKEN = 1_000_000n; // 1e6

export const TOTAL_SUPPLY_UNITS = 1_000_000_000n * UNITS_PER_TOKEN;
export const CURVE_SUPPLY_UNITS = 800_000_000n * UNITS_PER_TOKEN;
export const POOL_RESERVE_UNITS = 200_000_000n * UNITS_PER_TOKEN;

// 2% of the 800,000,000 curve supply = 16,000,000 tokens
export const EARLY_BUY_MAX_UNITS = (CURVE_SUPPLY_UNITS * 2n) / 100n;
export const EARLY_BUY_TRADE_LIMIT = 20;

export const CREATION_FEE_UGNOT = 1_000_000n; // 1 GNOT
export const CURVE_TARGET_UGNOT = 30_000_000n; // ~30 GNOT

/**
 * Formats an integer amount with 6 decimals (ugnot or micro-tokens),
 * trimming trailing fractional zeros. Never uses floating point.
 */
export function formatFixed6(amount: bigint | number): string {
  const value = typeof amount === 'number' ? BigInt(Math.trunc(amount)) : amount;
  const negative = value < 0n;
  const abs = negative ? -value : value;

  const whole = abs / UGNOT_PER_GNOT;
  const frac = abs % UGNOT_PER_GNOT;

  const wholeStr = formatWithCommas(whole);
  if (frac === 0n) {
    return `${negative ? '-' : ''}${wholeStr}`;
  }

  const fracPadded = frac.toString().padStart(6, '0').replace(/0+$/, '');
  return `${negative ? '-' : ''}${wholeStr}.${fracPadded}`;
}

export function formatUgnot(ugnot: bigint | number, withUnit = true): string {
  const formatted = formatFixed6(ugnot);
  return withUnit ? `${formatted} GNOT` : formatted;
}

export function formatTokenUnits(units: bigint | number): string {
  return formatFixed6(units);
}

export function formatWithCommas(n: bigint | number): string {
  const s = (typeof n === 'number' ? Math.trunc(n) : n).toString();
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * Parses a decimal string with up to 6 decimal places into BigInt base units.
 * Returns null if invalid or negative.
 */
export function parseDecimalToUnits(input: string): bigint | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d{0,6})?$/.test(trimmed)) return null;

  const [wholePart, fracPart = ''] = trimmed.split('.');
  const paddedFrac = fracPart.padEnd(6, '0');
  try {
    return BigInt(wholePart) * UGNOT_PER_GNOT + BigInt(paddedFrac);
  } catch {
    return null;
  }
}

/**
 * Formats basis points (0..10000) consistently as e.g. "46.2%" or "100%".
 */
export function formatProgressBps(bps: number): string {
  const clamped = Math.max(0, Math.min(10000, Math.round(bps)));
  const whole = Math.floor(clamped / 100);
  const tenths = Math.floor((clamped % 100) / 10);
  if (tenths === 0) {
    return `${whole}%`;
  }
  return `${whole}.${tenths}%`;
}

/**
 * Shortens a Gno bech32 address as g1abcd...wxyz.
 */
export function shortenAddress(address: string): string {
  if (!address) return '';
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

/**
 * Formats a unix timestamp (seconds) as a calm relative string ("3m ago").
 */
export function formatRelativeTime(timestampSec: number, nowSec = Math.floor(Date.now() / 1000)): string {
  const diff = Math.max(0, nowSec - timestampSec);
  if (diff < 60) return `${diff}s ago`;
  const mins = Math.floor(diff / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatUtcTimestamp(timestampSec: number): string {
  const d = new Date(timestampSec * 1000);
  return d.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC');
}

/**
 * Applies slippage in basis points (1% = 100 bps) using BigInt math.
 */
export function applySlippageBps(amount: bigint, slippageBps: bigint): bigint {
  if (amount <= 0n) return 0n;
  const clamped = slippageBps < 0n ? 0n : slippageBps > 5000n ? 5000n : slippageBps;
  return (amount * (10_000n - clamped)) / 10_000n;
}
