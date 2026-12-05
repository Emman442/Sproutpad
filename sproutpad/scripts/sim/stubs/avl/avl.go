// Package avl is a minimal stand-in for gno.land/p/nt/avl/v0 with just the
// methods the Tapline realms use. Keys iterate in sorted order.
package avl

import "sort"

type Tree struct{ m map[string]any }

func NewTree() *Tree { return &Tree{m: map[string]any{}} }

func (t *Tree) Size() int            { return len(t.m) }
func (t *Tree) Has(k string) bool    { _, ok := t.m[k]; return ok }
func (t *Tree) Get(k string) any     { return t.m[k] }
func (t *Tree) Set(k string, v any) bool {
	_, ok := t.m[k]
	t.m[k] = v
	return ok
}

func (t *Tree) keys() []string {
	ks := make([]string, 0, len(t.m))
	for k := range t.m {
		ks = append(ks, k)
	}
	sort.Strings(ks)
	return ks
}

func (t *Tree) Iterate(start, end string, cb func(string, any) bool) bool {
	for _, k := range t.keys() {
		if cb(k, t.m[k]) {
			return true
		}
	}
	return false
}

func (t *Tree) ReverseIterateByOffset(offset, count int, cb func(string, any) bool) bool {
	ks := t.keys()
	for i := len(ks) - 1 - offset; i >= 0 && count > 0; i, count = i-1, count-1 {
		if cb(ks[i], t.m[ks[i]]) {
			return true
		}
	}
	return false
}
