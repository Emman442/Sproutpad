package unsafe

import (
	"tc/chain"
	"tc/types"
)

// Sent is what the next call will see as attached to the transaction.
var Sent chain.Coins

// Caller is the account that deployed the realm.
var Caller types.Address = "g1deployer"

func OriginSend() chain.Coins      { return Sent }
func OriginCaller() types.Address { return Caller }
