import {
  CREATION_FEE_UGNOT,
  EARLY_BUY_MAX_UNITS,
  EARLY_BUY_TRADE_LIMIT,
  POOL_RESERVE_UNITS,
  CURVE_TARGET_UGNOT,
  parseDecimalToUnits,
} from './format';

// Chain and Realm Configuration Constants
export const CHAIN_ID = 'onyx-1';
export const RPC_URL = 'https://rpc.onyx.testnets.gno.land:443';
export const LAUNCHPAD_REALM = 'gno.land/r/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/launchpad';
export const CURVE_PKG = 'gno.land/p/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/curve';
export const REALM_PATH = LAUNCHPAD_REALM;
export const DENOM = 'ugnot';

export const ONYX_FAUCET_URL = 'https://onyx.testnets.gno.land/faucet';
export const ONYX_GNOWEB_URL = 'https://onyx.testnets.gno.land';
export const ADENA_INSTALL_URL = 'https://adena.app/';

export type TokenPhase = 'CURVE' | 'GRADUATED';

export interface RecentTrade {
  buy: boolean;
  who: string;
  tokens: number;
  ugnot: number;
  at: number;
}

export interface TokenSummary {
  symbol: string;
  name: string;
  description: string;
  creator: string;
  phase: TokenPhase;
  progressBps: number;
  priceUgnotPerMillion: number;
  reserveUgnot: number;
  volumeUgnot: number;
  trades: number;
  createdAt: number;
  creatorFeesUgnot: number;
  poolTokenReserveUnits?: number;
  registryKey?: string;
  recent: RecentTrade[];
}

export interface WalletAccount {
  address: string;
  ugnotBalance: bigint;
  chainId: string;
}

export interface TxResult {
  hash: string;
}

interface AdenaResponse<T = unknown> {
  code: number;
  status: 'success' | 'failure';
  type: string;
  message: string;
  data: T;
}

interface AdenaAccountData {
  address: string;
  coins: string;
  chainId: string;
  status?: string;
}

interface AdenaContractData {
  hash?: string;
  raw_log?: string;
}

interface AdenaProvider {
  AddNetwork: (params: {
    chainId: string;
    chainName: string;
    rpcUrl: string;
  }) => Promise<AdenaResponse>;
  AddEstablish: (name: string) => Promise<AdenaResponse>;
  GetAccount: () => Promise<AdenaResponse<AdenaAccountData>>;
  SwitchNetwork?: (chainId: string) => Promise<AdenaResponse>;
  DoContract: (params: {
    messages: Array<{
      type: string;
      value: {
        caller: string;
        send: string;
        pkg_path: string;
        func: string;
        args: string[];
      };
    }>;
    gasFee: number;
    gasWanted: number;
    memo?: string;
  }) => Promise<AdenaResponse<AdenaContractData>>;
}

declare global {
  interface Window {
    adena?: AdenaProvider;
  }
}

// ---------------------------------------------------------------------------
// Adena Wallet Helpers
// ---------------------------------------------------------------------------

export function isAdenaInstalled(): boolean {
  return typeof window !== 'undefined' && Boolean(window.adena);
}

export async function waitForAdena(timeoutMs = 1500): Promise<boolean> {
  if (isAdenaInstalled()) return true;
  if (typeof window === 'undefined') return false;

  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (isAdenaInstalled()) return true;
  }
  return false;
}

function parseCoinsUgnot(coins: string | undefined): bigint {
  if (!coins) return 0n;
  const unwrapped = coins.trim().replace(/^"|"$/g, '');
  if (!unwrapped) return 0n;
  for (const part of unwrapped.split(',')) {
    const trimmed = part.trim();
    if (trimmed.endsWith(DENOM)) {
      const numeric = trimmed.slice(0, -DENOM.length);
      if (/^\d+$/.test(numeric)) {
        return BigInt(numeric);
      }
    }
  }
  return 0n;
}

async function resolveAccountWithBalance(
  adena: AdenaProvider,
  fallbackAccount: AdenaAccountData
): Promise<WalletAccount> {
  let ugnotBalance = parseCoinsUgnot(fallbackAccount.coins);
  try {
    const queried = await fetchAccountBalanceUgnot(fallbackAccount.address);
    if (queried !== null) {
      ugnotBalance = queried;
    }
  } catch {
    // Keep balance reported by Adena if bank query fails
  }

  // Re-check GetAccount in case SwitchNetwork updated active chainId
  let chainId = fallbackAccount.chainId || CHAIN_ID;
  try {
    const latest = await adena.GetAccount();
    if (latest.status !== 'failure' && latest.data?.chainId) {
      chainId = latest.data.chainId;
    }
  } catch {
    // Keep initial chainId
  }

  return {
    address: fallbackAccount.address,
    ugnotBalance,
    chainId,
  };
}

export async function connectAdena(): Promise<WalletAccount> {
  const ready = await waitForAdena(1500);
  const adena = window.adena;
  if (!ready || !adena) {
    throw new Error('Adena extension not found. Install Adena and refresh.');
  }

  try {
    await adena.AddNetwork({
      chainId: CHAIN_ID,
      chainName: 'Onyx Testnet',
      rpcUrl: RPC_URL,
    });
  } catch {
    // Already added
  }

  try {
    if (adena.SwitchNetwork) {
      await adena.SwitchNetwork(CHAIN_ID);
    }
  } catch {
    // Older Adena versions may require manual network switch
  }

  const establish = await adena.AddEstablish('Sproutpad');
  if (establish && establish.status === 'failure') {
    const msg = String(establish.message || '');
    if (!/already connected/i.test(msg) && establish.code !== 4001) {
      throw new Error(msg || 'Connection rejected');
    }
  }

  const accountRes = await adena.GetAccount();
  if (accountRes.status === 'failure' || !accountRes.data?.address) {
    throw new Error(accountRes.message || 'Could not read Adena account');
  }

  return resolveAccountWithBalance(adena, accountRes.data);
}

export async function refreshAdenaAccount(): Promise<WalletAccount | null> {
  const adena = window.adena;
  if (!adena) return null;

  const accountRes = await adena.GetAccount();
  if (accountRes.status === 'failure' || !accountRes.data?.address) {
    return null;
  }

  return resolveAccountWithBalance(adena, accountRes.data);
}

// ---------------------------------------------------------------------------
// JSON-RPC abci_query Helpers
// ---------------------------------------------------------------------------

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64Utf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function quoteGnoArg(arg: string | number | bigint): string {
  if (typeof arg === 'number' || typeof arg === 'bigint') {
    return arg.toString();
  }
  const escaped = arg.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
  return `"${escaped}"`;
}

function extractQevalValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
    const inner = trimmed.slice(1, -1).trim();
    if (inner.startsWith('"')) {
      const lastQuote = inner.lastIndexOf('"');
      if (lastQuote > 0) {
        const quoted = inner.slice(0, lastQuote + 1);
        return JSON.parse(quoted) as string;
      }
    }
    const spaceIdx = inner.indexOf(' ');
    return spaceIdx > 0 ? inner.slice(0, spaceIdx) : inner;
  }
  return trimmed;
}

async function abciQuery(path: string, dataStr: string): Promise<string> {
  const response = await fetch(RPC_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'abci_query',
      params: {
        path,
        data: toBase64Utf8(dataStr),
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Onyx RPC HTTP error (${response.status})`);
  }

  const payload = (await response.json()) as {
    error?: { message?: string };
    result?: {
      response?: {
        ResponseBase?: { Data?: string; Error?: unknown; Log?: string };
        value?: string;
        log?: string;
        code?: number;
      };
    };
  };

  if (payload.error) {
    throw new Error(payload.error.message || 'Onyx RPC request failed');
  }

  const resp = payload.result?.response;
  if (!resp) {
    throw new Error('Malformed response from Onyx RPC');
  }

  if (resp.ResponseBase?.Error) {
    const detail =
      resp.ResponseBase.Log ||
      (typeof resp.ResponseBase.Error === 'string'
        ? resp.ResponseBase.Error
        : JSON.stringify(resp.ResponseBase.Error));
    throw new Error(detail || 'Realm query failed');
  }
  if (typeof resp.code === 'number' && resp.code !== 0) {
    throw new Error(resp.log || 'Realm query failed');
  }

  const b64 = resp.ResponseBase?.Data || resp.value || '';
  if (!b64) {
    throw new Error('Empty response from realm');
  }

  return fromBase64Utf8(b64);
}

async function queryQeval(funcName: string, args: Array<string | number | bigint>): Promise<string> {
  const argList = args.map(quoteGnoArg).join(',');
  const expr = `${LAUNCHPAD_REALM}.${funcName}(${argList})`;
  const decoded = await abciQuery('vm/qeval', expr);
  return extractQevalValue(decoded);
}

async function queryQrender(subPath = ''): Promise<string> {
  const clean = subPath.replace(/^\/+/, '');
  return abciQuery('vm/qrender', `${LAUNCHPAD_REALM}:${clean}`);
}

async function fetchAccountBalanceUgnot(address: string): Promise<bigint | null> {
  const decoded = await abciQuery(`bank/balances/${address}`, '');
  return parseCoinsUgnot(decoded);
}

async function executeAdenaContract(
  caller: string,
  funcName: string,
  args: string[],
  sendUgnot: bigint
): Promise<TxResult> {
  if (!window.adena) {
    throw new Error('Adena wallet extension is not installed.');
  }

  const res = await window.adena.DoContract({
    messages: [
      {
        type: '/vm.m_call',
        value: {
          caller,
          send: sendUgnot > 0n ? `${sendUgnot.toString()}${DENOM}` : '',
          pkg_path: LAUNCHPAD_REALM,
          func: funcName,
          args,
        },
      },
    ],
    gasFee: 1_000_000,
    gasWanted: 25_000_000,
  });

  if (res.status === 'failure' || (res.code !== 0 && res.code !== 200)) {
    const rawMsg = res.data?.raw_log || res.message || 'Transaction failed';
    throw new Error(rawMsg);
  }

  const hash = res.data?.hash;
  if (!hash) {
    throw new Error('Transaction completed without a returned hash');
  }

  return { hash };
}

// ---------------------------------------------------------------------------
// Markdown Parsers for vm/qrender Outputs
// ---------------------------------------------------------------------------

function unescapeMd(str: string): string {
  return str.replace(/\\([\\`*_[\]()#|<>!&~])/g, '$1');
}

function splitMarkdownTableRow(line: string): string[] {
  const trimmed = line.trim();
  const body = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells: string[] = [];
  let current = '';
  let escaped = false;

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (escaped) {
      current += '\\' + ch;
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '|') {
      cells.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (escaped) {
    current += '\\';
  }
  cells.push(current.trim());
  return cells;
}

function parseAmountUnits(raw: string): number {
  const token = raw
    .trim()
    .replace(/,/g, '')
    .split(/\s+/)[0];
  if (!token) return 0;
  const units = parseDecimalToUnits(token);
  return units !== null ? Number(units) : 0;
}

function parsePercentToBps(raw: string): number {
  const match = raw.match(/(\d+(?:\.\d{1,2})?)%/);
  if (!match) return 0;
  const [wholeStr, fracStr = ''] = match[1].split('.');
  const bps = Number(wholeStr) * 100 + Number(fracStr.padEnd(2, '0').slice(0, 2));
  return Math.max(0, Math.min(10000, bps));
}

function parseUtcTimestamp(raw: string): number {
  const cleaned = raw.trim().replace(/\s+UTC$/, 'Z').replace(' ', 'T');
  const ms = Date.parse(cleaned);
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0;
}

function parseListPage(markdown: string): { symbols: string[]; hasOlder: boolean } {
  const symbols: string[] = [];
  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = splitMarkdownTableRow(trimmed);
    if (cells.length < 2) continue;
    const match = cells[0].match(/^\[([A-Z0-9]{2,10})\]\([^)]+:token\/([A-Z0-9]{2,10})\)$/);
    if (match) {
      symbols.push(match[1]);
    }
  }
  const hasOlder = /\[Older\]\([^)]+:new\/\d+\)/.test(markdown);
  return { symbols, hasOlder };
}

function parseTokenRender(markdown: string): TokenSummary | null {
  const trimmedDoc = markdown.trim();
  if (!trimmedDoc || trimmedDoc.startsWith('# Not found')) {
    return null;
  }

  const lines = markdown.split(/\r?\n/);
  let symbol = '';
  let name = '';
  const descLines: string[] = [];
  let inHeaderMeta = false;
  let inRecentTrades = false;

  let phase: TokenPhase = 'CURVE';
  let progressBps = 0;
  let priceUgnotPerMillion = 0;
  let reserveUgnot = 0;
  let volumeUgnot = 0;
  let trades = 0;
  let creator = '';
  let creatorFeesUgnot = 0;
  let createdAt = 0;
  let poolTokenReserveUnits: number | undefined;
  let registryKey: string | undefined;
  const recent: RecentTrade[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (i === 0 || (!symbol && trimmed.startsWith('# '))) {
      const headingMatch = trimmed.match(/^#\s+(.+?)\s+\(([A-Z0-9]{2,10})\)\s*$/);
      if (headingMatch) {
        name = unescapeMd(headingMatch[1].trim());
        symbol = headingMatch[2].trim();
        continue;
      }
    }

    if (trimmed === '## Recent trades') {
      inRecentTrades = true;
      continue;
    }

    if (inRecentTrades) {
      if (trimmed.startsWith('|') && !trimmed.startsWith('| When |') && !trimmed.startsWith('| ---')) {
        const cols = splitMarkdownTableRow(trimmed);
        if (cols.length >= 5) {
          const at = parseUtcTimestamp(cols[0]);
          const buy = cols[1].trim().toLowerCase() === 'buy';
          const who = cols[2].replace(/`/g, '').trim();
          const tokens = parseAmountUnits(cols[3]);
          const ugnot = parseAmountUnits(cols[4]);
          recent.push({ buy, who, tokens, ugnot, at });
        }
      }
      continue;
    }

    if (trimmed.startsWith('- ')) {
      inHeaderMeta = true;
      const body = trimmed.slice(2);
      const colonIdx = body.indexOf(':');
      if (colonIdx < 0) continue;
      const label = body.slice(0, colonIdx).trim();
      const val = body.slice(colonIdx + 1).trim();

      if (label === 'Status') {
        const cleanStatus = val.replace(/\*/g, '').trim().toUpperCase();
        phase = cleanStatus === 'GRADUATED' || cleanStatus === 'AMM' ? 'GRADUATED' : 'CURVE';
      } else if (label === 'Progress') {
        progressBps = parsePercentToBps(val);
      } else if (label === 'Price per 1M tokens') {
        priceUgnotPerMillion = parseAmountUnits(val);
      } else if (label === 'GNOT in reserves') {
        reserveUgnot = parseAmountUnits(val);
      } else if (label === 'Volume') {
        const volMatch = val.match(/^([\d,.]+)\s+GNOT\s+in\s+(\d+)\s+/i);
        if (volMatch) {
          volumeUgnot = parseAmountUnits(volMatch[1]);
          trades = Number(volMatch[2]);
        }
      } else if (label === 'Creator') {
        creator = val.replace(/`/g, '').trim();
      } else if (label === 'Unclaimed creator fees') {
        creatorFeesUgnot = parseAmountUnits(val);
      } else if (label === 'Launched') {
        createdAt = parseUtcTimestamp(val);
      } else if (label === 'Pool') {
        const poolMatch = val.match(/^([\d,.]+)\s+GNOT\s+and\s+([\d,.]+)\s+tokens/i);
        if (poolMatch) {
          poolTokenReserveUnits = parseAmountUnits(poolMatch[2]);
        }
      } else if (label === 'Registry key') {
        registryKey = val.replace(/`/g, '').trim();
      }
      continue;
    }

    if (!inHeaderMeta && symbol && trimmed !== '') {
      descLines.push(unescapeMd(trimmed));
    }
  }

  if (!symbol) {
    throw new Error('Unexpected response format while parsing token details.');
  }

  return {
    symbol,
    name: name || symbol,
    description: descLines.join('\n'),
    creator,
    phase,
    progressBps,
    priceUgnotPerMillion,
    reserveUgnot,
    volumeUgnot,
    trades,
    createdAt,
    creatorFeesUgnot,
    poolTokenReserveUnits,
    registryKey,
    recent,
  };
}

async function mapInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(slice.map(fn));
    results.push(...batchResults);
  }
  return results;
}

// ---------------------------------------------------------------------------
// Public Live Data Layer API
// ---------------------------------------------------------------------------

export async function listTokens(offset = 0, count = 100): Promise<TokenSummary[]> {
  const symbols: string[] = [];
  let page = 1;
  const targetTotal = offset + count;

  while (symbols.length < targetTotal) {
    const subPath = page === 1 ? 'new' : `new/${page}`;
    const md = await queryQrender(subPath);
    const parsed = parseListPage(md);
    if (parsed.symbols.length === 0) {
      break;
    }
    symbols.push(...parsed.symbols);
    if (!parsed.hasOlder) {
      break;
    }
    page += 1;
  }

  const sliced = symbols.slice(offset, offset + count);
  if (sliced.length === 0) {
    return [];
  }

  const details = await mapInBatches(sliced, 8, (sym) => getToken(sym));
  return details.filter((item): item is TokenSummary => item !== null);
}

export async function getToken(symbol: string): Promise<TokenSummary | null> {
  const normalized = symbol.trim().toUpperCase();
  if (!normalized) return null;

  const md = await queryQrender(`token/${normalized}`);
  return parseTokenRender(md);
}

export async function getTokenCount(): Promise<number> {
  const raw = await queryQeval('TokenCount', []);
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export async function quoteBuy(symbol: string, ugnotIn: bigint): Promise<bigint> {
  if (ugnotIn <= 0n) return 0n;
  const normalized = symbol.trim().toUpperCase();
  const raw = await queryQeval('QuoteBuy', [normalized, ugnotIn]);
  return BigInt(raw);
}

export async function quoteSell(symbol: string, tokenUnits: bigint): Promise<bigint> {
  if (tokenUnits <= 0n) return 0n;
  const normalized = symbol.trim().toUpperCase();
  const raw = await queryQeval('QuoteSell', [normalized, tokenUnits]);
  return BigInt(raw);
}

export async function getPhase(symbol: string): Promise<TokenPhase> {
  const normalized = symbol.trim().toUpperCase();
  const raw = await queryQeval('Phase', [normalized]);
  return raw === 'GRADUATED' ? 'GRADUATED' : 'CURVE';
}

export async function getProgressBps(symbol: string): Promise<number> {
  const normalized = symbol.trim().toUpperCase();
  const raw = await queryQeval('ProgressBps', [normalized]);
  return Number(raw);
}

export async function getBalanceOf(symbol: string, address: string): Promise<bigint> {
  if (!address) return 0n;
  const normalized = symbol.trim().toUpperCase();
  const raw = await queryQeval('BalanceOf', [normalized, address]);
  return BigInt(raw);
}

export async function getTreasuryAddress(): Promise<string> {
  const raw = await queryQeval('Treasury', []);
  return raw.trim();
}

export async function getProtocolFees(): Promise<bigint> {
  const [liabilitiesRaw, tokens] = await Promise.all([
    queryQeval('Liabilities', []),
    listTokens(0, 500),
  ]);
  const liabilities = BigInt(liabilitiesRaw);
  let tokensOwed = 0n;
  for (const t of tokens) {
    tokensOwed += BigInt(Math.trunc(t.reserveUgnot)) + BigInt(Math.trunc(t.creatorFeesUgnot));
  }
  return liabilities > tokensOwed ? liabilities - tokensOwed : 0n;
}

export async function createToken(params: {
  caller: string;
  name: string;
  symbol: string;
  description: string;
  firstBuyUgnot: bigint;
}): Promise<TxResult> {
  const symbol = params.symbol.trim().toUpperCase();
  const totalSend = CREATION_FEE_UGNOT + params.firstBuyUgnot;

  return executeAdenaContract(
    params.caller,
    'CreateToken',
    [params.name.trim(), symbol, params.description.trim()],
    totalSend
  );
}

export async function buyToken(params: {
  caller: string;
  symbol: string;
  ugnotIn: bigint;
  minTokensOut: bigint;
}): Promise<TxResult> {
  const symbol = params.symbol.trim().toUpperCase();

  return executeAdenaContract(
    params.caller,
    'Buy',
    [symbol, params.minTokensOut.toString()],
    params.ugnotIn
  );
}

export async function sellToken(params: {
  caller: string;
  symbol: string;
  tokensIn: bigint;
  minQuoteOut: bigint;
}): Promise<TxResult> {
  const symbol = params.symbol.trim().toUpperCase();

  return executeAdenaContract(
    params.caller,
    'Sell',
    [symbol, params.tokensIn.toString(), params.minQuoteOut.toString()],
    0n
  );
}

export async function claimCreatorFees(params: {
  caller: string;
  symbol: string;
}): Promise<TxResult> {
  const symbol = params.symbol.trim().toUpperCase();
  return executeAdenaContract(params.caller, 'ClaimCreatorFees', [symbol], 0n);
}

export async function claimProtocolFees(params: { caller: string }): Promise<TxResult> {
  return executeAdenaContract(params.caller, 'ClaimProtocolFees', [], 0n);
}

export const CURVE_TARGET_DISPLAY_UGNOT = CURVE_TARGET_UGNOT;
export const EARLY_BUY_MAX_TOKENS_UNITS = EARLY_BUY_MAX_UNITS;
export const EARLY_BUY_MAX_TRADES = EARLY_BUY_TRADE_LIMIT;
export const TOKEN_POOL_RESERVE_UNITS = POOL_RESERVE_UNITS;