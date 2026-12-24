// Package engine bridges the repository's registered games to the credit ledger.
// One paid action settles its entire bonus sequence in a single transaction.
package engine

import (
	"errors"
	"fmt"
	"math"
	"math/rand/v2"
	"sort"
	"strings"

	"github.com/slotopol/server/game"
	"github.com/slotopol/server/game/keno"
	"github.com/slotopol/server/game/slot"
)

type Listing struct {
	Ember    *EmberRules `json:"ember,omitempty"`
	Alias    string      `json:"alias"`
	Title    string      `json:"title"`
	Provider string      `json:"provider"`
	Width    int         `json:"width"`
	Height   int         `json:"height"`
	Lines    int         `json:"lines"`
	Ways     int         `json:"ways"`
	Symbols  int         `json:"symbols"`
	Keno     bool        `json:"keno,omitempty"`
	Cascade  bool        `json:"cascade,omitempty"`
	Free     bool        `json:"free,omitempty"`
	Jackpot  bool        `json:"jackpot,omitempty"`
}

func Catalog() []Listing {
	items := make([]Listing, 0, len(game.InfoMap))
	for alias, g := range game.InfoMap {
		items = append(items, Listing{
			Alias: alias, Title: g.Name, Provider: g.Prov, Width: g.SX, Height: g.SY,
			Lines: g.LNum, Ways: g.WN, Symbols: g.SN, Keno: g.GT == game.GTkeno,
			Cascade: g.GP&game.GPcas != 0, Free: g.GP&game.GPfgany != 0, Jackpot: g.GP&game.GPjack != 0,
		})
	}
	sort.Slice(items, func(i, j int) bool {
		a, b := items[i], items[j]
		if strings.EqualFold(a.Title, b.Title) {
			return a.Alias < b.Alias
		}
		return strings.ToLower(a.Title) < strings.ToLower(b.Title)
	})
	return items
}

type Frame struct {
	SpinTotal int       `json:"spinTotal,omitempty"`
	Meters    *Meters   `json:"meters,omitempty"`
	Flight    *Flight   `json:"flight,omitempty"`
	Charged   int       `json:"charged,omitempty"`
	Collected int       `json:"collected,omitempty"`
	Wave      int       `json:"wave,omitempty"`
	FreeSpin  int       `json:"freeSpin,omitempty"`
	Grid      [][]int   `json:"grid"`
	Wins      slot.Wins `json:"wins"`
	Paid      int64     `json:"paid"`
}
type Round struct {
	Paid   int64   `json:"paid"`
	Frames []Frame `json:"frames,omitempty"`
	Draw   []int   `json:"draw,omitempty"`
	Picks  []int   `json:"picks,omitempty"`
	Hits   int     `json:"hits,omitempty"`
}

var ErrPicks = errors.New("Select five different numbers from 1 to 80.")

// Use the owner's default RTP target and a fixed, local demo jackpot reference.
// A panel stake is the total cost, even for games with a nonstandard bet basis.
const demoFund = 1_000_000

func Play(alias string, stake int64, picks []int) (Round, error) {
	if alias == EmberAlias && stake > 0 {
		return emberRound(stake, rand.IntN), nil
	}
	if alias == NovaAlias && stake > 0 {
		return novaRound(stake, rand.IntN), nil
	}
	if alias == StormAlias && stake > 0 {
		return stormRound(stake, rand.IntN), nil
	}
	maker, ok := game.GameFactory[alias]
	if !ok || stake <= 0 {
		return Round{}, errors.New("invalid game or stake")
	}
	switch g := maker().(type) {
	case slot.SlotGeneric:
		return playSlot(g, float64(stake)/100)
	case drawGame:
		return draw(g, float64(stake)/100, picks)
	default:
		return Round{}, fmt.Errorf("unsupported game: %s", alias)
	}
}

type drawGame interface {
	keno.KenoGame
	Cells() keno.Grid
}

func draw(g drawGame, bet float64, picks []int) (Round, error) {
	if len(picks) != 5 {
		return Round{}, ErrPicks
	}
	for _, n := range picks {
		if n < 1 || n > 80 {
			return Round{}, ErrPicks
		}
	}
	var set keno.Bitset
	set.Pack(picks)
	if set.Num() != len(picks) || g.SetSel(set) != nil {
		return Round{}, ErrPicks
	}
	if err := g.SetBet(bet); err != nil {
		return Round{}, err
	}
	g.Spin(keno.InitRTP)
	var wins keno.Wins
	if err := g.Scanner(&wins); err != nil {
		return Round{}, err
	}
	r := Round{Picks: picks, Hits: wins.Num, Paid: int64(math.Round(wins.Pay * 100))}
	for i, c := range g.Cells() {
		if c&keno.KShit != 0 {
			r.Draw = append(r.Draw, i+1)
		}
	}
	return r, nil
}

func playSlot(g slot.SlotGeneric, cost float64) (Round, error) {
	if g.Cost() <= 0 {
		return Round{}, errors.New("invalid cost")
	}
	if err := g.SetBet(cost * g.GetBet() / g.Cost()); err != nil {
		return Round{}, err
	}
	if math.Abs(g.Cost()-cost) > 1e-7 {
		return Round{}, errors.New("incorrect stake")
	}
	target := slot.InitRTP
	if len(g.JackFreq(target)) > 0 {
		target -= 2.5
	}
	var r Round
	var total float64
	// FreeMode also covers cascade continuations in the upstream engine.
	for range 2048 {
		g.Prepare()
		var wins slot.Wins
		for attempt := 0; ; attempt++ {
			if attempt >= 100 {
				return Round{}, errors.New("no valid grid")
			}
			wins = slot.Wins{}
			g.Spin(target)
			if g.Scanner(&wins) == nil {
				break
			}
		}
		g.Spawn(wins, demoFund, target)
		total += wins.Gain() + wins.Jackpot()
		if math.IsNaN(total) || math.IsInf(total, 0) || total < 0 || total > 1e11 {
			return Round{}, errors.New("invalid game payout")
		}
		// Round the cumulative amount once. Frame differences sum to the wallet posting.
		paid := int64(math.Round(total * 100))
		sx, sy := g.Dim()
		grid := make([][]int, sx)
		for x := range sx {
			grid[x] = make([]int, sy)
			for y := range sy {
				grid[x][y] = int(g.At(x+1, y+1))
			}
		}
		g.Apply(wins)
		for i := range wins {
			wins[i].Bon = nil
		}
		r.Frames = append(r.Frames, Frame{Grid: grid, Wins: wins, Paid: paid - r.Paid})
		r.Paid = paid
		if !g.FreeMode() {
			return r, nil
		}
	}
	return Round{}, errors.New("bonus sequence did not finish")
}

// PlayTarget keeps the repository's default reel selection. Adjust the awards
// against the closest published reel RTP, including the demo jackpot allowance.
// Custom references are estimates from 2M rounds each (PCG seeds 1,2).
func PlayTarget(alias string, stake int64, picks []int, target float64) (r Round, err error) {
	defer func() {
		if v := recover(); v != nil {
			r = Round{}
			err = fmt.Errorf("engine %s failed: %v", alias, v)
		}
	}()
	r, err = Play(alias, stake, picks)
	if err != nil {
		return Round{}, err
	}
	var reference float64
	switch alias {
	case EmberAlias:
		target -= 100 * emberFixed
		reference = 100 * emberVariable
	case NovaAlias:
		reference = 93.385515
	case StormAlias:
		reference = 93.6549275
	default:
		info := game.InfoMap[alias]
		jack := 0.0
		if g, ok := game.GameFactory[alias]().(slot.SlotGeneric); ok && len(g.JackFreq(slot.InitRTP)) > 0 {
			jack = 2.5
		}
		reference = info.FindClosest(slot.InitRTP-jack) + jack
		if reference <= 0 {
			reference = slot.InitRTP
		}
	}
	return scaleAwards(r, target/reference, alias == EmberAlias), nil
}

func scaleAwards(r Round, factor float64, fixedJackpots bool) Round {
	if len(r.Frames) == 0 {
		r.Paid = int64(math.Round(float64(r.Paid) * factor))
		return r
	}
	var total float64
	r.Paid = 0
	for i := range r.Frames {
		f := &r.Frames[i]
		for j := range f.Wins {
			w := &f.Wins[j]
			w.Pay *= factor
			if !fixedJackpots {
				w.JR *= factor
			}
		}
		total += f.Wins.Gain() + f.Wins.Jackpot()
		paid := int64(math.Round(total * 100))
		f.Paid = paid - r.Paid
		r.Paid = paid
	}
	return r
}
