package types

type Address string

func (a Address) IsValid() bool  { return len(a) > 2 && a[:2] == "g1" }
func (a Address) String() string { return string(a) }

type Realm interface {
	Previous() Realm
	Address() Address
	IsUserCall() bool
	IsCurrent() bool
	PkgPath() string
}

// Fake is a controllable realm for tests.
type Fake struct {
	Addr Address
	Prev *Fake
	User bool
	Path string
}

func (f *Fake) Previous() Realm   { return f.Prev }
func (f *Fake) Address() Address  { return f.Addr }
func (f *Fake) IsUserCall() bool  { return f.User }
func (f *Fake) IsCurrent() bool   { return true }
func (f *Fake) PkgPath() string   { return f.Path }
