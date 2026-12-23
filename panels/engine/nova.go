package engine

import "github.com/slotopol/server/game/slot"

const NovaAlias = "pixelbay/nova-zeus"

func NovaListing() Listing {
	return Listing{Alias: NovaAlias, Title: "Nova Zeus", Provider: "PixelBay", Width: 7, Height: 5, Symbols: 9, Cascade: true, Free: true}
}

type sky [7][5]int

// Score equal symbols across the whole sky. The charged type is chosen
// before scoring, independently of symbol counts.
func (b *sky) score(stake int64, wave, free, charged int) Frame {
	f := Frame{Grid: make([][]int, len(b)), Wins: slot.Wins{}, Wave: wave, FreeSpin: free, Charged: charged}
	var groups [10]slot.WinItem
	for x, col := range b {
		f.Grid[x] = append([]int(nil), col[:]...)
		for y, id := range col {
			w := &groups[id]
			w.XY[w.Num] = [2]slot.Pos{slot.Pos(x + 1), slot.Pos(y + 1)}
			w.Num++
		}
	}
	for id, w := range groups {
		if w.Num < 7 {
			continue
		}
		mult := 1
		if id == charged {
			mult = 3
		}
		if free != 0 {
			mult *= 2
		}
		base := stake * int64(10+5*(int(w.Num)-7)) / 100
		w.Sym, w.Pay, w.MP = slot.Sym(id), float64(base)/100, float64(mult)
		f.Wins = append(f.Wins, w)
		f.Paid += base * int64(mult)
	}
	return f
}

func novaRound(stake int64, draw func(int) int) (r Round) {
	last := 0
	for spin := 0; spin <= last; spin++ {
		var b sky
		var wins slot.Wins
		var collected [10]bool
		count := 0
		for wave := 1; wave <= 5; wave++ {
			refillColumns(b[:], 9, wins, draw)
			f := b.score(stake, wave, spin, 1+draw(9))
			for i, w := range f.Wins {
				if !collected[w.Sym] {
					collected[w.Sym] = true
					count++
					if spin == 0 && count == 6 {
						last = 4
						f.Wins[i].FS = last
					}
				}
			}
			f.Collected = count
			r.Paid += f.Paid
			r.Frames = append(r.Frames, f)
			if f.Paid == 0 {
				break
			}
			wins = f.Wins
		}
	}
	return
}
