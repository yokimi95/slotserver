package engine

import (
	"math/rand/v2"

	"github.com/slotopol/server/game/slot"
)

const (
	EmberAlias    = "pixelbay/ember-skies"
	sun           = 9
	lantern       = 11
	cashOrb       = 12
	festivalSpins = 30
	ScatterSpins  = 10
	maxExtra      = 10
	rowOrb        = 17
	maxRows       = 6
	lampPct       = 10
	wildPct       = 5
	stackPct      = 50
)

// Keep old vault snapshots readable in History. New festival frames use Meters.
type Flight struct {
	Left  int `json:"left"`
	Count int `json:"count"`
	Tier  int `json:"tier"`
}
type Meters [4]int

var prizes = [5]int{0, 2, 5, 20, 200}

// Consecutive outcomes from ID 12: credit, four meters, row, +1/+2/+3 spins.
var orbWeights = [...]int{46, 20, 11, 6, 2, 8, 4, 2, 1}
var payloads = [...]int{10, 10, 10, 20, 20, 20, 20, 50, 100, 200}
var emberPay = [8][3]int{
	{25, 60, 200}, {30, 80, 250}, {35, 100, 300}, {40, 120, 400},
	{50, 150, 500}, {60, 200, 600}, {80, 250, 800}, {100, 300, 1000},
}

// Flat routes, shallow steps, chevrons and alternating lines.
func pathsFor(rows, limit int) [][5]int {
	paths := make([][5]int, 0, limit)
	shapes := [][5]int{
		{}, {0, 0, 1, 0, 0}, {0, 1, 1, 1, 0}, {0, 1, 0, 1, 0}, {0, 1, 2, 1, 0},
		{0, 0, 0, 1, 1}, {0, 0, 1, 1, 1}, {0, 1, 1, 0, 0}, {0, 0, 1, 1, 0},
	}
	for i, shape := range shapes {
		for _, dir := range []int{1, -1} {
			if i == 0 && dir < 0 {
				continue
			}
			for y := 0; y < rows; y++ {
				var line [5]int
				valid := true
				for x, d := range shape {
					line[x] = y + dir*d
					if line[x] < 0 || line[x] >= rows {
						valid = false
						break
					}
				}
				if valid {
					paths = append(paths, line)
				}
				if len(paths) == limit {
					return paths
				}
			}
		}
	}
	panic("insufficient routes")
}

var routes = pathsFor(3, 20)
var highRoutes = pathsFor(6, 60)
var emberPaths = [7][][5]int{3: routes, 4: pathsFor(4, 30), 5: pathsFor(5, 45), 6: highRoutes}

func EmberListing() Listing {
	return Listing{Alias: EmberAlias, Title: "Ember Skies", Provider: "PixelBay", Width: 5, Height: 3, Lines: len(routes), Symbols: 20, Free: true, Jackpot: true,
		Ember: &EmberRules{Pay: emberPay, Paths: routes, Four: emberPaths[4], Five: emberPaths[5], High: highRoutes, Prizes: prizes, MaxExtra: maxExtra, Weights: orbWeights}}
}

type EmberRules struct {
	Four     [][5]int  `json:"four"`
	Five     [][5]int  `json:"five"`
	MaxExtra int       `json:"maxExtra"`
	Weights  [9]int    `json:"weights"`
	Pay      [8][3]int `json:"pay"`
	Paths    [][5]int  `json:"paths"`
	High     [][5]int  `json:"high"`
	Prizes   [5]int    `json:"prizes"`
}

func emberLines(f *Frame, stake int64) {
	paths := emberPaths[len(f.Grid[0])]
	for i, path := range paths {
		s := f.Grid[0][path[0]]
		if s > 8 {
			continue
		}
		w := slot.WinItem{LI: i + 1, Sym: slot.Sym(s), MP: 1}
		for x, y := range path {
			v := f.Grid[x][y]
			if v != s && v != sun {
				break
			}
			w.XY[x] = [2]slot.Pos{slot.Pos(x + 1), slot.Pos(y + 1)}
			w.Num++
		}
		if w.Num >= 3 {
			amount := stake * int64(emberPay[s-1][w.Num-3]) / 100
			w.Pay = float64(amount) / 100
			f.Paid += amount
			f.Wins = append(f.Wins, w)
		}
	}
}

// Apply awards in reveal order. Unusable upgrades convert to cash, so a
// player never receives a row without a subsequent spin or a partial award.
type festival struct{ rows, total int }

func (b *festival) award(id, spin, limit int) int {
	switch {
	case id == rowOrb:
		if b.rows >= maxRows || spin == b.total {
			return cashOrb
		}
		b.rows++
	case id > rowOrb:
		if b.total+id-rowOrb > limit {
			return cashOrb
		}
		b.total += id - rowOrb
	}
	return id
}

func drawOrb(next func(int) int) int {
	roll := next(100)
	for i, weight := range orbWeights {
		roll -= weight
		if roll < 0 {
			return cashOrb + i
		}
	}
	panic("invalid mystery weights")
}

// A stack replaces three neighboring stops. A token stays in its own
// color meter until the third completes a set. Surplus tokens carry on.
func (b *festival) collectStack(f *Frame, stake int64, x, y, limit int, next func(int) int) {
	for row := y; row < y+3; row++ {
		id := b.award(drawOrb(next), f.FreeSpin, limit)
		f.Grid[x][row] = id
		if id >= rowOrb {
			continue
		}
		tier := id - cashOrb
		w := slot.WinItem{Sym: slot.Sym(cashOrb + tier), Num: 1, MP: 1}
		w.XY[0] = [2]slot.Pos{slot.Pos(x + 1), slot.Pos(row + 1)}
		if tier == 0 {
			amount := stake * int64(payloads[next(len(payloads))]) / 100
			w.Pay = float64(amount) / 100
			w.BID = 1
			f.Paid += amount
		} else {
			f.Meters[tier-1]++
			if f.Meters[tier-1] < 3 {
				continue
			}
			f.Meters[tier-1] = 0
			amount := stake * int64(prizes[tier])
			w.JID = tier
			w.JR = float64(amount) / 100
			f.Paid += amount
		}
		f.Wins = append(f.Wins, w)
	}
}

func emberRound(stake int64, next func(int) int) Round {
	return emberSeries(stake, 0, next)
}

// A purchased or star-triggered series skips the paid frame entirely.
func emberSeries(stake int64, initial int, next func(int) int) (r Round) {
	var meters Meters
	b := festival{rows: 4, total: initial}
	first := 0
	if initial > 0 {
		first = 1
	}
	for spin := first; spin <= b.total; spin++ {
		rows, stack := 3, -1
		if spin > 0 {
			rows = b.rows
			if next(100) < stackPct {
				stack = next(5)
			}
		}
		f := Frame{Grid: make([][]int, 5), Wins: slot.Wins{}, FreeSpin: spin}
		lamps := 0
		for x := range f.Grid {
			col := make([]int, rows)
			f.Grid[x] = col
			for y := range col {
				if y > 0 && next(100) < 48 {
					col[y] = col[y-1]
				} else {
					col[y] = 1 + next(8)
				}
			}
			if x == stack {
				continue
			}
			roll := next(100)
			if spin == 0 && roll < lampPct {
				col[next(rows)] = lantern
				lamps++
			} else if x > 0 && x < 4 && roll >= 100-wildPct {
				for y := range col {
					col[y] = sun
				}
			}
		}
		if spin > 0 {
			snapshot := meters
			f.Meters = &snapshot
			if stack >= 0 {
				b.collectStack(&f, stake, stack, next(rows-2), initial+maxExtra, next)
			}
			meters = snapshot
			f.SpinTotal = b.total
		} else if lamps >= 3 {
			initial = festivalSpins
			b.total = initial
			f.Wins = append(f.Wins, slot.WinItem{Sym: lantern, Num: slot.Pos(lamps), FS: initial})
		}
		emberLines(&f, stake)
		r.Frames = append(r.Frames, f)
		r.Paid += f.Paid
	}
	return r
}

var emberVariable, emberFixed = emberExpectation()

// Each line takes one symbol from each independent reel. Stacking creates
// correlations between lines, but leaves individual symbol probabilities intact.
func expectedLines(paths [][5]int, free bool, stack, top int) float64 {
	total := 0.0
	for _, path := range paths {
		match := func(x int) float64 {
			if x == stack && path[x] >= top && path[x] < top+3 {
				return 0
			}
			wild, lamp := 0.0, 0.0
			if x != stack && x > 0 && x < 4 {
				wild = wildPct / 100.0
			}
			if !free {
				lamp = lampPct / 300.0
			}
			return (1-wild-lamp)/8 + wild
		}
		a, b, c, d, e := match(0), match(1), match(2), match(3), match(4)
		for _, pay := range emberPay {
			total += a * b * c * ((1-d)*float64(pay[0]) + d*((1-e)*float64(pay[1])+e*float64(pay[2]))) / 100
		}
	}
	return total
}

// Each row count has a different number of paylines and possible stack tops.
func freeLines(rows int) float64 {
	q := stackPct / 100.0
	paths := emberPaths[rows]
	expected := (1 - q) * expectedLines(paths, true, -1, 0)
	for x := range 5 {
		for y := range rows - 2 {
			expected += q / float64(5*(rows-2)) * expectedLines(paths, true, x, y)
		}
	}
	return expected
}

type returns struct{ variable, fixed float64 }

// Track one meter at a time. Line/coin awards are counted on the first
// pass only. Conditioning on each draw preserves the correlation between
// extending the bonus and completing a jackpot without enumerating grids.
func bonusExpectation(initial int) (ev returns) {
	var line [7]float64
	for rows := 4; rows <= maxRows; rows++ {
		line[rows] = freeLines(rows)
	}
	var coin float64
	for _, v := range payloads {
		coin += float64(v) / (100 * float64(len(payloads)))
	}
	const q = stackPct / 100.0
	type state struct {
		festival
		marks int
	}
	for tier := 1; tier <= 4; tier++ {
		dist := map[state]float64{{festival: festival{4, initial}}: 1}
		for spin := 1; spin <= initial+maxExtra; spin++ {
			next := make(map[state]float64)
			active := make(map[state]float64)
			for s, mass := range dist {
				if spin > s.total {
					continue
				}
				if tier == 1 {
					ev.variable += mass * line[s.rows]
				}
				next[s] += mass * (1 - q)
				active[s] += mass * q
			}
			for range 3 {
				after := make(map[state]float64)
				for s, mass := range active {
					for i, weight := range orbWeights {
						branch := s
						prob := mass * float64(weight) / 100
						id := branch.award(cashOrb+i, spin, initial+maxExtra)
						if tier == 1 && id == cashOrb {
							ev.variable += prob * coin
						}
						if id == cashOrb+tier {
							branch.marks++
							if branch.marks == 3 {
								branch.marks = 0
								ev.fixed += prob * float64(prizes[tier])
							}
						}
						after[branch] += prob
					}
				}
				active = after
			}
			for s, mass := range active {
				next[s] += mass
			}
			dist = next
		}
	}
	return ev
}

func emberExpectation() (variable, fixed float64) {
	p := lampPct / 100.0
	trigger := 10*p*p*p*(1-p)*(1-p) + 5*p*p*p*p*(1-p) + p*p*p*p*p
	free := bonusExpectation(festivalSpins)
	return expectedLines(routes, false, -1, 0) + trigger*free.variable, trigger * free.fixed
}

var scatterEV = bonusExpectation(ScatterSpins)

func (ev returns) factor(target float64, stakes int) float64 {
	return (target*float64(stakes)/100 - ev.fixed) / ev.variable
}

// EmberScatter settles ten starting spins and all extensions against the
// price of ten stakes. The target is a percent, as in PlayTarget.
func EmberScatter(stake int64, target float64) Round {
	r := emberSeries(stake, ScatterSpins, rand.IntN)
	factor := scatterEV.factor(target, ScatterSpins)
	return scaleAwards(r, factor, true)
}

func EmberPreview(stake int64) Round {
	return emberRound(stake, rand.New(rand.NewPCG(1, 8366)).IntN)
}
