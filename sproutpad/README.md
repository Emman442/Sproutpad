# Sproutpad

A token launchpad for Gno.land, built for the Gnome Tavern Hackathon and
deployed on the Onyx testnet (`onyx-1`).

Anyone can launch a GRC20 token. It trades on a bonding curve. When the curve
sells out, the GNOT it raised and the reserved tokens become a constant-product
pool inside the same realm, and nobody can ever withdraw that liquidity.

Everything is readable in a browser through `Render()`, so there is no separate
frontend to trust.

## Layout

```
p/curve/        pure math: bonding curve, pool, 128-bit safe helpers, tests
r/launchpad/    the realm: launches, funds, fees, GRC20 wrappers, Render, tests
scripts/        gotest.sh and sim.sh, plain-Go checks that need no gno toolchain
```

`p/curve` never touches funds, never reads a clock and never imports a realm.
The realm authenticates callers, moves coins and tokens, and asks the package
for the numbers.

## What a launch looks like

| Item | Value |
| --- | --- |
| Supply | 1,000,000,000 tokens, 6 decimals, minted once to the realm, never again |
| Sold on the curve | 800,000,000 |
| Reserved for the pool | 200,000,000 |
| Raise to graduate | 30.007327 GNOT |
| Price rise across the curve | about 15 times (0.009543 to 0.147426 GNOT per 1M tokens) |
| Pool opens at | 0.150036 GNOT per 1M tokens, about 1.8% above the final curve price |
| Curve fee | 1%, paid to the token's creator |
| Pool fee | 0.3%, kept in the pool |
| Creation fee | 1 GNOT, paid to the treasury |
| Minimum buy | 0.01 GNOT |

There is no creator allocation. Everything the creator earns comes from fees.

## Using it

Replace `YOURKEY` and check `gnokey maketx call --help` for the flag spellings
in your installed version.

```sh
# Launch. Attach 1 GNOT, the creation fee. Anything above it buys on the new
# curve, up to about 0.157 GNOT because of the early buy limit.
gnokey maketx call --pkgpath gno.land/r/emman442/launchpad --func CreateToken \
  --args "My Token" --args MYTOK --args "What this token is" \
  --send 1000000ugnot \
  --gas-fee 1000000ugnot --gas-wanted 50000000 --broadcast \
  --chainid onyx-1 --remote https://rpc.onyx.testnets.gno.land:443 YOURKEY

# Buy with 1 GNOT. The second argument is the least tokens you will accept.
gnokey maketx call --pkgpath gno.land/r/emman442/launchpad --func Buy \
  --args MYTOK --args 0 --send 1000000ugnot ... YOURKEY

# Sell. No approval needed, the call moves your tokens itself.
gnokey maketx call --pkgpath gno.land/r/emman442/launchpad --func Sell \
  --args MYTOK --args 5000000000 --args 0 ... YOURKEY

# Creator collects curve fees.
gnokey maketx call --pkgpath gno.land/r/emman442/launchpad --func ClaimCreatorFees \
  --args MYTOK ... YOURKEY
```

Amounts of tokens are in units, so `5000000000` is 5,000 tokens. Quote before
you trade with the read-only `QuoteBuy(symbol, ugnot)` and
`QuoteSell(symbol, tokenUnits)`.

Open the realm's path, `/r/emman442/launchpad`, on the Onyx gnoweb to see the
home page, and add `:new`, `:graduated` or `:token/SYMBOL` for the other pages.

### Entry points

| Function | Who | What |
| --- | --- | --- |
| `CreateToken(name, symbol, description)` | user, attach 1+ GNOT | launch a token |
| `Buy(symbol, minTokensOut)` | user, attach GNOT | buy on the curve or in the pool |
| `Sell(symbol, tokensIn, minQuoteOut)` | anyone holding tokens | sell to the curve or the pool |
| `ClaimCreatorFees(symbol)` | the creator | collect curve fees |
| `ClaimProtocolFees()` | the treasury | collect creation fees |
| `Transfer`, `Approve`, `TransferFrom`, `BalanceOf`, `Allowance`, `TotalSupply` | anyone | the GRC20 calls, keyed by symbol |
| `QuoteBuy`, `QuoteSell`, `Phase`, `ProgressBps`, `TokenCount`, `Liabilities`, `Treasury` | read-only | views |

Launched tokens are registered in `grc20reg`, so tools that read the registry
can find them.

## Trust model

- No one can mint. The supply is minted once at launch.
- No function withdraws user funds or pool liquidity.
- The creator can only claim the curve fees their token earned.
- The treasury is the address that deployed the realm. It can only claim the
  1 GNOT creation fees.
- Native GNOT is accepted only from a direct user call, never from a realm or a
  script, because the amount comes from the transaction's attached coins and
  those can be spent elsewhere in the same transaction. Realms can still sell
  tokens and hold them.

## How it stays correct

- Reserve products reach about 1.1e22, which does not fit in 64 bits. Every
  multiply-then-divide goes through `math/bits` `Mul64` and `Div64`, and an
  overflow is an error, never a silent wrap.
- Every rounding goes to the curve or pool. A buy followed by a sell never
  returns more than was paid, and the pool's `k` never decreases.
- When a buy reaches the end of the curve it fills exactly what is left,
  charges exactly that, refunds the rest and graduates in the same
  transaction.
- State is updated before coins and tokens move.
- The realm's GNOT balance always equals the sum of every token's reserves,
  unclaimed creator fees and unclaimed creation fees. `Liabilities()` exposes
  the right-hand side so anyone can check it.
- Names and descriptions are restricted to a safe character set and escaped
  before `Render` prints them.

## Known limits

- The early buy limit (2% of the curve per address during a token's first 20
  trades) is friction, not a wall. Anyone can use many addresses.
- Symbols are first come, first served. A small reserved list blocks the
  obvious ones such as `GNOT` and `USDC`, but impersonating a project is
  possible, so check the creator address on the token page.
- The `volume` figure counts every trade, including a creator trading with
  themselves.
- Pool trades pay no creator fee. The 0.3% pool fee deepens the locked
  liquidity instead.
- There is no price oracle and no external DEX adapter. Graduation goes to the
  built-in pool only.

## Tests

```sh
# The real check. Needs the gno toolchain.
cd p/curve && gno test . -v
cd ../../r/launchpad && gno test . -v

# Plain Go checks, no gno toolchain.
./scripts/gotest.sh       # p/curve, 22 tests including random walks
./scripts/sim.sh          # the realm against fakes of the chain
```

`scripts/sim.sh` follows the Onyx signatures but is not the real VM. It does not
cover interrealm rules, storage ownership, gas or transaction rollback. Run
`gno test` before you trust a number.

Launched tokens stay registered in `grc20reg` for the life of a test run, so the
realm tests use a different symbol in every test.

## Deploy

```sh
gnokey maketx addpkg --pkgdir ./p/curve --pkgpath gno.land/p/emman442/curve \
  --gas-fee 1000000ugnot --gas-wanted 50000000 --broadcast --chainid onyx-1 \
  --remote https://rpc.onyx.testnets.gno.land:443 YOURKEY
gnokey maketx addpkg --pkgdir ./r/launchpad --pkgpath gno.land/r/emman442/launchpad ... YOURKEY
```

Deploy the package first. The account that deploys the realm becomes the
treasury. Get testnet GNOT from https://faucet.gno.land. Raise `--gas-wanted` if
a deploy runs out of gas.

If your GitHub or key name is not `emman442`, change the module paths in both
`gnomod.toml` files, the imports in `r/launchpad`, and `basePath` in
`r/launchpad/state.gno`.
