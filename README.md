## Overview

**SproutPad** is a permissionless GRC20 token launchpad and automated market maker (AMM) built natively in Gno for **Gno.land** (`onyx-1`). Anyone can launch a fixed-supply token with zero seed liquidity, trade along an anti-snipe constant-product bonding curve, and atomically graduate into a permanently locked internal AMM pool once the GNOT target is filled.

---

## The Problem

Launching a fair token on a new smart contract ecosystem usually comes with three friction points:
* **Upfront Liquidity Barrier:** Creators must provide significant initial capital and manually configure external DEX pools before price discovery can begin.
* **Sniper Capture:** Uncapped bonding curves allow early buyers to sweep most of the token supply in the opening block.
* **Liquidity Rug Risk:** Even after a bonding curve completes, migrating liquidity manually to an external pool introduces downtime and leaves room for creators to pull LP tokens.

---

## How It Works

SproutPad separates pure deterministic mathematics from stateful realm execution across two on-chain Gno packages:

1. **Permissionless Creation (`CreateToken`):** A creator submits a token name, ticker symbol, description, and creation deposit. The realm mints a fixed-supply GRC20 token with zero team allocation or pre-mine.
2. **Virtual Bonding Curve Phase (`Buy` / `Sell`):** Before graduation, trades execute against a constant-product ($x \cdot y = k$) virtual reserve curve implemented in fixed-point integer math (`p/curve`). Per-transaction anti-snipe caps prevent single-tx supply capture while allowing two-way buying and selling.
3. **Atomic AMM Graduation:** The exact transaction that fills the curve's ~30 GNOT funding target atomically transitions the token from its bonding-curve state into a permanently locked internal constant-product AMM pool. Liquidity cannot be withdrawn by the creator or protocol, and trading continues with zero downtime.

---

## Key Features

* **Zero Pre-Mine Fair Launches:** Every token starts on identical curve parameters with no insider allocations.
* **Anti-Snipe Protection:** Built-in buy caps during the early curve phase protect organic price discovery.
* **Atomic, Unruggable Graduation:** Automatic transition into a locked internal AMM pool inside the same transaction that completes the curve.
* **Dual Interface (Web UI + Native GnoWeb):** Full React + Adena Wallet trading interface backed by on-chain `Render()` Markdown views directly inspectable on GnoWeb.
* **Comprehensive Test Suite:** 26+ unit and invariant tests covering curve math, fee rounding, anti-snipe caps, pool solvency, and graduation edge cases.

---

## Tech Stack

* **Smart Contracts (Gno):** Pure integer-math curve & AMM library (`p/curve`) + stateful launchpad realm (`r/launchpad`)
* **Network:** Gno.land Onyx Testnet (`onyx-1`)
* **Frontend:** React, TypeScript, Vite, Tailwind CSS
* **Wallet & RPC Integration:** Adena Wallet (`window.adena` `AddEstablish` / `DoContract`) + Tendermint ABCI JSON-RPC (`vm/qrender`, `vm/qeval`)

---

## Live Deployment & Verification (Gnome Tavern Hackathon)

* **Network / Chain ID:** Gno.land Testnet (`onyx-1`)
* **Launchpad Realm:** `gno.land/r/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/launchpad`
* **Curve Package:** `gno.land/p/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/curve`
* **Live GnoWeb Explorer:** [View on Onyx GnoWeb](https://onyx.testnets.gno.land/r/g1fkcy9pckkc4txlc85qe0w3zwzsmu0p4h8rtlf8/launchpad)
* **Source Code:** [github.com/Emman442/Sproutpad](https://github.com/Emman442/Sproutpad)

---

## How to Use

1. **Connect Adena Wallet:** Open the SproutPad web interface (or interact directly via GnoWeb / `gnokey`) and connect an Adena wallet switched to **`onyx-1`** with test GNOT.
2. **Launch a Token:** Navigate to **Launch**, enter a token name, symbol, and description, and confirm the `CreateToken` transaction.
3. **Trade on the Bonding Curve:** Open any token page to **Buy** or **Sell** along the live curve and track progress toward the graduation target.
4. **Graduate to AMM:** Once buys fill the GNOT target, the token graduates atomically into its locked AMM pool for ongoing trading.