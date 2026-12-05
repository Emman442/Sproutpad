package banker

import (
	"tc/chain"
	"tc/types"
)

type BankerType uint8

const (
	BankerTypeReadonly BankerType = iota
	BankerTypeRealmSend
)

type Banker interface {
	SendCoins(from, to types.Address, amt chain.Coins)
	GetCoin(addr types.Address, denom string) int64
}

// Ledger is the fake chain balance sheet.
var Ledger = map[types.Address]map[string]int64{}

func Credit(a types.Address, denom string, n int64) {
	if Ledger[a] == nil {
		Ledger[a] = map[string]int64{}
	}
	Ledger[a][denom] += n
}

func Balance(a types.Address, denom string) int64 { return Ledger[a][denom] }

type fake struct{ rlm types.Realm }

func (f fake) SendCoins(from, to types.Address, amt chain.Coins) {
	if from != f.rlm.Address() {
		panic("banker: can only send from the calling realm")
	}
	for _, c := range amt {
		if Ledger[from][c.Denom] < c.Amount {
			panic("banker: insufficient funds")
		}
		Credit(from, c.Denom, -c.Amount)
		Credit(to, c.Denom, c.Amount)
	}
}
func (f fake) GetCoin(a types.Address, d string) int64 { return Ledger[a][d] }

func NewBanker(bt BankerType, rlm types.Realm) Banker { return fake{rlm} }
