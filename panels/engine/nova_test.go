package engine

import (
	"math/rand/v2"
	"testing"
)

func TestNovaScatter(t *testing.T) {
	var b sky
	for x := range b {
		for y := range b[x] {
			b[x][y] = 2 + (x*5+y)%8
		}
		b[x][x%5] = 1
	}
	f := b.score(100, 1, 1, 1)
	if f.Paid != 60 || len(f.Wins) != 1 || f.Wins[0].Num != 7 || f.Wins[0].MP != 6 {
		t.Fatal(f)
	}
	refillColumns(b[:], 9, f.Wins, func(n int) int { return 6 })
	for x := range b {
		if b[x][0] != 7 || f.Grid[x][x%5] != 1 {
			t.Fatal("gravity or replay")
		}
	}
}
func TestNovaSequence(t *testing.T) {
	gen := rand.New(rand.NewPCG(17, 12))
	var total int64
	bonus := 0
	for range 10000 {
		r := novaRound(100, gen.IntN)
		var sum int64
		awarded := 0
		for _, f := range r.Frames {
			sum += f.Paid
			if f.FreeSpin > awarded || f.Wave > 5 || f.Charged < 1 || f.Charged > 9 {
				t.Fatal(f)
			}
			for _, w := range f.Wins {
				awarded += w.FS
			}
		}
		if sum != r.Paid || awarded != r.Frames[len(r.Frames)-1].FreeSpin || awarded != 0 && awarded != 4 {
			t.Fatal(r)
		}
		if awarded > 0 {
			bonus++
		}
		total += sum
	}
	if bonus == 0 {
		t.Fatal("no bonus")
	}
	t.Log(total/100, bonus)
}
