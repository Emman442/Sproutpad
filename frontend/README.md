# Sproutpad

A bonding-curve token launchpad for the Gno.land Onyx testnet (`onyx-1`).

## Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Live Gno.land Configuration

All chain configuration, RPC queries, and Adena wallet calls live in `src/lib/gno.ts`:

- `CHAIN_ID`: Target network chain ID passed to Adena (`onyx-1`)
- `RPC_URL`: Tendermint / Gno JSON-RPC endpoint (`https://rpc.onyx.testnets.gno.land:443`)
- `LAUNCHPAD_REALM`: Deployed Gno realm package path (`gno.land/r/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/launchpad`)
- `CURVE_PKG`: Deployed curve package path (`gno.land/p/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/curve`)
- `DENOM`: Native coin denomination used in `send` strings and balance parsing (`ugnot`)
- `ONYX_FAUCET_URL`: External faucet link (`https://onyx.testnets.gno.land/faucet`)
- `ONYX_GNOWEB_URL`: External gnoweb explorer link (`https://onyx.testnets.gno.land`)
- `ADENA_INSTALL_URL`: Extension install link shown when `window.adena` is absent (`https://adena.app/`)

## Realm Interface

Read queries via `vm/qrender`:
- `${LAUNCHPAD_REALM}:` -> overview markdown
- `${LAUNCHPAD_REALM}:new` / `${LAUNCHPAD_REALM}:new/<page>` -> paged list of launched tokens
- `${LAUNCHPAD_REALM}:graduated` -> paged list of graduated tokens
- `${LAUNCHPAD_REALM}:token/<symbol>` -> token metrics, reserves, creator, fees, and recent trades

Read queries via `vm/qeval`:
- `TokenCount()` -> total launched tokens
- `QuoteBuy(symbol, ugnotIn)` -> `int64` token base units (`1e-6`)
- `QuoteSell(symbol, tokensIn)` -> `int64` `ugnot`
- `Phase(symbol)` -> `"CURVE"` or `"GRADUATED"`
- `ProgressBps(symbol)` -> `int64` basis points (`0`–`10000`)
- `BalanceOf(symbol, who)` -> `int64` token base units
- `Treasury()` -> deploying treasury `address`
- `Liabilities()` -> total owed reserves, creator fees, and unclaimed creation fees in `ugnot`

Write calls via Adena `DoContract` (`/vm.m_call` targeting `pkg_path: LAUNCHPAD_REALM`):
- `CreateToken(name, symbol, description)` with `send >= 1000000ugnot`
- `Buy(symbol, minTokensOut)` with `send > 0ugnot`
- `Sell(symbol, tokensIn, minQuoteOut)`
- `ClaimCreatorFees(symbol)`
- `ClaimProtocolFees()`
