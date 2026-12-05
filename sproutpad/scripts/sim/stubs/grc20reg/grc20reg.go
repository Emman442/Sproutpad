// Package grc20reg is a stand-in for gno.land/r/nt/grc20reg/v0. Like the real
// one it keys tokens by realm path and symbol and refuses duplicates.
package grc20reg

import (
	"strings"

	"tc/grc20"
	"tc/types"
)

var Tokens = map[string]*grc20.Token{}

func Register(rlm types.Realm, token *grc20.Token, slug string) string {
	key := rlm.PkgPath() + "." + token.GetSymbol()
	if !strings.HasPrefix(token.ID(), key+".") {
		panic("grc20reg: token must be registered from its own realm")
	}
	if _, ok := Tokens[key]; ok {
		panic("grc20reg: token already registered")
	}
	Tokens[key] = token
	return key
}
