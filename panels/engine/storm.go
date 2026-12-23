package engine

import (
	"github.com/slotopol/server/game/slot"
)

const StormAlias = "pixelbay/stormwake"

func StormListing() Listing {
	return Listing{Alias: StormAlias, Title: "Stormwake", Provider: "PixelBay", Width: 6, Height: 5, Symbols: 6, Cascade: true, Free: true}
}

type sea [6][5]int

// Flood-fill orthogonal groups once per wave. Keep a separate snapshot for
// replay because gravity mutates the working grid after scoring.
func (b *sea) score(stake int64, wave, free int) Frame {
	f := Frame{Grid: make([][]int, 6), Wins: slot.Wins{}, Wave: wave, FreeSpin: free}
	var seen [6][5]bool
	for x, col := range b {
		f.Grid[x] = append([]int(nil), col[:]...)
		for y, s := range col {
			if seen[x][y] {
				continue
			}
			seen[x][y] = true
			group := [][2]int{{x, y}}
			for i := 0; i < len(group); i++ {
				a, c := group[i][0], group[i][1]
				for _, p := range [4][2]int{{a + 1, c}, {a - 1, c}, {a, c + 1}, {a, c - 1}} {
					u, v := p[0], p[1]
					if u >= 0 && u < 6 && v >= 0 && v < 5 && !seen[u][v] && b[u][v] == s {
						seen[u][v] = true
						group = append(group, p)
					}
				}
			}
			n := len(group)
			if n < 4 {
				continue
			}
			base := stake * int64(40+(n-4)*35) / 100
			mult := min(wave, 5)
			w := slot.WinItem{Pay: float64(base) / 100, MP: float64(mult), Num: slot.Pos(n), Sym: slot.Sym(s)}
			for i, p := range group {
				w.XY[i] = [2]slot.Pos{slot.Pos(p[0] + 1), slot.Pos(p[1] + 1)}
			}
			f.Wins = append(f.Wins, w)
			f.Paid += base * int64(mult)
		}
	}
	return f
}

func (b *sea) refill(wins slot.Wins, draw func(int) int) {
	refillColumns(b[:], 6, wins, draw)
}

func refillColumns(b [][5]int, symbols int, wins slot.Wins, draw func(int) int) {
	for _, w := range wins {
		for _, p := range w.XY[:w.Num] {
			b[p[0]-1][p[1]-1] = 0
		}
	}
	for x, col := range b {
		dest := 4
		for y := 4; y >= 0; y-- {
			if col[y] != 0 {
				b[x][dest] = col[y]
				dest--
			}
		}
		for ; dest >= 0; dest-- {
			b[x][dest] = 1 + draw(symbols)
		}
	}
}

func stormRound(stake int64, draw func(int) int) (r Round) {
	// Third paid wave launches the fleet once. Bonus boards cannot retrigger.
	last := 0
	for spin := 0; spin <= last; spin++ {
		var b sea
		b.refill(nil, draw)
		for wave := 1; wave <= 12; wave++ {
			f := b.score(stake, wave, spin)
			if spin == 0 && wave == 3 && f.Paid > 0 {
				last = 3
				f.Wins[0].FS = last
			}
			r.Frames = append(r.Frames, f)
			r.Paid += f.Paid
			if f.Paid == 0 {
				break
			}
			b.refill(f.Wins, draw)
		}
	}
	return
}
