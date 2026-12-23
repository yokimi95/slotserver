package panels

import "github.com/slotopol/server/game/slot"

// Each symbol appears once per reel. Coordinates in the engine are 1-based.
// All amounts, including the paytable for a one-credit stake, are hundredths.
var reels = slot.Reelx{
	{1, 2, 3, 4, 5}, {5, 3, 1, 2, 4}, {2, 4, 1, 5, 3}, {4, 3, 5, 2, 1}, {3, 2, 5, 1, 4},
}
var paths = []slot.Linex{
	{2, 2, 2, 2, 2}, {1, 1, 1, 1, 1}, {3, 3, 3, 3, 3},
	{1, 2, 3, 2, 1}, {3, 2, 1, 2, 3}, {2, 1, 2, 3, 2}, {2, 3, 2, 1, 2},
	{1, 1, 2, 3, 3}, {3, 3, 2, 1, 1}, {1, 2, 1, 2, 1},
}

type cabinet struct {
	Title string   `json:"title"`
	Lines int      `json:"lines"`
	Pay   [3]int64 `json:"pay"`
}

var games = []cabinet{
	{"Cherry Pop", 3, [3]int64{500, 1400, 3600}},
	{"Pharaoh’s Gold", 7, [3]int64{180, 600, 2400}},
	{"Jade Dragon", 10, [3]int64{100, 400, 2300}},
	{"Gem Rush", 1, [3]int64{1500, 4000, 12000}},
	{"Sunset Spins", 5, [3]int64{300, 800, 2400}},
	{"Cosmic Drift", 9, [3]int64{150, 400, 1900}},
}
var stakes = []int64{100, 200, 500, 1000, 2000, 5000, 10000}

type outcome struct {
	slot.Grid5x3
	Wins slot.Wins `json:"wins"`
	Paid int64     `json:"paid"`
}

func (g cabinet) score(grid slot.Grid5x3, stake int64) outcome {
	result := outcome{Grid5x3: grid, Wins: slot.Wins{}}
	for i, line := range paths[:g.Lines] {
		first := grid.LX(1, line)
		n := slot.Pos(1)
		for n < 5 && grid.LX(n+1, line) == first {
			n++
		}
		if n >= 3 {
			amount := g.Pay[n-3] * (stake / 100)
			result.Paid += amount
			result.Wins = append(result.Wins, slot.WinItem{LI: i + 1, Pay: float64(amount) / 100, MP: 1, Sym: first, Num: n, XY: line.HitxL(n)})
		}
	}
	return result
}

// Linex marshals its byte slice as base64. Use numeric row coordinates for the browser.
func lineRows() [][5]int {
	rows := make([][5]int, len(paths))
	for i, line := range paths {
		for j := range rows[i] {
			rows[i][j] = int(line[j])
		}
	}
	return rows
}
