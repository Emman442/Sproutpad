package chain

type Coin struct {
	Denom  string
	Amount int64
}
type Coins []Coin

func NewCoin(d string, a int64) Coin     { return Coin{d, a} }
func NewCoins(c ...Coin) Coins           { return Coins(c) }
func Emit(typ string, attrs ...string)   {}
