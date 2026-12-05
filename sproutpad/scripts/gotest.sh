#!/usr/bin/env bash
# Runs the pure package's tests as plain Go, so you can check the math without
# the gno toolchain. This is a mirror for convenience. The source of truth is
# p/curve/*.gno and `gno test` is the real check.
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
for f in "$here"/p/curve/*.gno; do
  cp "$f" "$tmp/$(basename "${f%.gno}").go"
done
printf 'module curve_mirror\n\ngo 1.21\n' > "$tmp/go.mod"
cd "$tmp"
if [ -n "$(gofmt -l .)" ]; then echo "gofmt differences:"; gofmt -l .; fi
go vet ./...
go test -count=1 "$@" ./...
