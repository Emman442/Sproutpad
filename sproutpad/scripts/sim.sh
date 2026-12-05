#!/usr/bin/env bash
# Runs the launchpad realm's logic in plain Go against small fakes of the Gno
# chain: a coin ledger, a GRC20 ledger and registry, and a controllable clock.
# It checks that the realm code type-checks and behaves end to end, including
# the solvency invariants, without the gno toolchain.
#
# It is NOT a substitute for `gno test`. The fakes follow the signatures in the
# Onyx sources but are not the real VM, so interrealm rules, storage and
# transaction rollback are not exercised. A panic in this harness does not
# undo earlier state changes the way a failed transaction does on chain, so
# the tests only assert state after a panic where the code panics before it
# changes anything.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/curve" "$tmp/launchpad"
cp -R "$here/scripts/sim/stubs/." "$tmp/"
printf 'module tc\n\ngo 1.21\n' > "$tmp/go.mod"

mirror() { # src dir, dst dir, with tests when $3 is "tests"
  for f in "$1"/*.gno; do
    b="$(basename "$f" .gno)"
    case "$b" in *_test) [ "${3:-}" = "tests" ] || continue; cp "$f" "$2/$b.go"; continue;; esac
    cp "$f" "$2/$b.go"
  done
}
mirror "$here/p/curve" "$tmp/curve"
mirror "$here/r/launchpad" "$tmp/launchpad"

printf 'package launchpad\n\nimport "tc/types"\n\ntype address = types.Address\ntype realm = types.Realm\n' > "$tmp/launchpad/shim.go"

sed -i \
  -e 's#"chain/runtime/unsafe"#"tc/chain/runtime/unsafe"#' \
  -e 's#"chain/banker"#"tc/chain/banker"#' \
  -e 's#^\t"chain"$#\t"tc/chain"#' \
  -e 's#"gno.land/p/emman442/curve"#"tc/curve"#' \
  -e 's#"gno.land/p/nt/avl/v0"#"tc/avl"#' \
  -e 's#"gno.land/p/nt/grc20/v0"#"tc/grc20"#' \
  -e 's#"gno.land/p/nt/seqid/v0"#"tc/seqid"#' \
  -e 's#"gno.land/r/nt/grc20reg/v0"#"tc/grc20reg"#' \
  -e 's#cross(cur)#cur#g' \
  "$tmp"/launchpad/*.go

# A controllable clock in place of block time.
sed -i -e 's#^func now() int64 { return time.Now().Unix() }#var clock int64\n\nfunc now() int64 { return clock }#' "$tmp/launchpad/state.go"
sed -i 's#^\t"time"$#\t_ "time"#' "$tmp/launchpad/state.go"
grep -q 'return clock' "$tmp/launchpad/state.go" || { echo "clock patch did not apply"; exit 1; }
# render.go still uses time.Unix for formatting, which is fine as real time.

cp "$here/scripts/sim/flow_test.go.tmpl" "$tmp/launchpad/flow_test.go"

cd "$tmp"
go vet ./curve ./launchpad
go test -count=1 "$@" ./curve ./launchpad
