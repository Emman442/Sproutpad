// Package grc20 is a small stand-in for gno.land/p/nt/grc20/v0. It follows the
// real PrivateLedger rules for the calls the launchpad makes: invalid
// addresses, self transfers, negative amounts, balances and allowances are
// rejected the same way, and Mint refuses to overflow int64.
package grc20

import (
	"errors"
	"math"
	"strconv"

	"tc/seqid"
	"tc/types"
)

var (
	ErrInvalidAddress        = errors.New("invalid address")
	ErrCannotTransferToSelf  = errors.New("cannot send transfer to self")
	ErrInvalidAmount         = errors.New("invalid amount")
	ErrInsufficientBalance   = errors.New("insufficient balance")
	ErrInsufficientAllowance = errors.New("insufficient allowance")
	ErrMintOverflow          = errors.New("mint overflow")
)

type Token struct {
	id       string
	name     string
	symbol   string
	decimals int
	ledger   *PrivateLedger
}

type PrivateLedger struct {
	token *Token
	total int64
	bal   map[types.Address]int64
	allow map[[2]types.Address]int64
}

func NewToken(name, symbol string, decimals int, id seqid.ID, rlm types.Realm) (*Token, *PrivateLedger) {
	if !rlm.IsCurrent() {
		panic("spoofed realm")
	}
	l := &PrivateLedger{bal: map[types.Address]int64{}, allow: map[[2]types.Address]int64{}}
	t := &Token{
		id:       rlm.PkgPath() + "." + symbol + "." + strconv.FormatUint(uint64(id), 10),
		name:     name,
		symbol:   symbol,
		decimals: decimals,
		ledger:   l,
	}
	l.token = t
	return t, l
}

func (t *Token) ID() string        { return t.id }
func (t *Token) GetSymbol() string { return t.symbol }
func (t *Token) GetName() string   { return t.name }

type Teller interface {
	BalanceOf(types.Address) int64
	Allowance(owner, spender types.Address) int64
	TotalSupply() int64
}

type teller struct{ t *Token }

func (t teller) BalanceOf(a types.Address) int64 { return t.t.ledger.bal[a] }
func (t teller) Allowance(o, s types.Address) int64 {
	return t.t.ledger.allow[[2]types.Address{o, s}]
}
func (t teller) TotalSupply() int64 { return t.t.ledger.total }

func (t *Token) ReadonlyTeller() Teller { return teller{t} }

func (l *PrivateLedger) Mint(a types.Address, n int64) error {
	if !a.IsValid() {
		return ErrInvalidAddress
	}
	if n < 0 {
		return ErrInvalidAmount
	}
	if n > math.MaxInt64-l.total {
		return ErrMintOverflow
	}
	l.total += n
	l.bal[a] += n
	return nil
}

func (l *PrivateLedger) Transfer(from, to types.Address, n int64) error {
	if !from.IsValid() || !to.IsValid() {
		return ErrInvalidAddress
	}
	if from == to {
		return ErrCannotTransferToSelf
	}
	if n < 0 {
		return ErrInvalidAmount
	}
	if l.bal[from] < n {
		return ErrInsufficientBalance
	}
	l.bal[from] -= n
	l.bal[to] += n
	return nil
}

func (l *PrivateLedger) Approve(owner, spender types.Address, n int64) error {
	if !owner.IsValid() || !spender.IsValid() {
		return ErrInvalidAddress
	}
	if n < 0 {
		return ErrInvalidAmount
	}
	l.allow[[2]types.Address{owner, spender}] = n
	return nil
}

func (l *PrivateLedger) TransferFrom(owner, spender, to types.Address, n int64) error {
	if n < 0 {
		return ErrInvalidAmount
	}
	if !owner.IsValid() || !to.IsValid() {
		return ErrInvalidAddress
	}
	if owner == to {
		return ErrCannotTransferToSelf
	}
	if l.bal[owner] < n {
		return ErrInsufficientBalance
	}
	k := [2]types.Address{owner, spender}
	if l.allow[k] < n {
		return ErrInsufficientAllowance
	}
	l.allow[k] -= n
	return l.Transfer(owner, to, n)
}
