// Package seqid is a stand-in for gno.land/p/nt/seqid/v0.
package seqid

type ID uint64

func (i *ID) Next() ID {
	*i++
	return *i
}
