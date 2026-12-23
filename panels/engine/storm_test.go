package engine

import (
	"math/rand/v2"
	"testing"
)

func TestStormGravity(t *testing.T) {
	var b sea
	for x := range b {
		for y := range b[x] {
			b[x][y] = 1 + (x+y)%5
		}
	}
	b[0][2], b[1][2], b[1][3], b[2][3], b[3][4] = 6, 6, 6, 6, 6
	f := b.score(200, 2, 0)
	if f.Paid != 160 || len(f.Wins) != 1 || f.Wins[0].Num != 4 {
		t.Fatal(f)
	}
	b.refill(f.Wins, func(int) int { return 3 })
	if b[1] != [5]int{4, 4, 2, 3, 1} || f.Grid[1][2] != 6 {
		t.Fatal(b)
	}
}
func TestStormBonus(t *testing.T) {
	r := stormRound(100, func(int) int { return 0 })
	if len(r.Frames) != 48 || r.Frames[2].Wins[0].FS != 3 || r.Frames[47].FreeSpin != 3 || r.Paid != 950*50*4 {
		t.Fatal(r.Paid)
	}
}
func TestStormRounds(t *testing.T) {
	gen := rand.New(rand.NewPCG(2, 3))
	var total int64
	for range 10000 {
		r := stormRound(100, gen.IntN)
		var sum int64
		for _, f := range r.Frames {
			sum += f.Paid
		}
		if sum != r.Paid {
			t.Fatal("inconsistent total")
		}
		total += sum
	}
	t.Log("sample credits per 10000", total/100)
}
