package panels

import (
	"database/sql"
	"fmt"
	"math"
	"math/rand/v2"

	"github.com/slotopol/server/game"
	"github.com/slotopol/server/game/slot"
	"github.com/slotopol/server/panels/engine"
)

const bonusCount = engine.ScatterSpins

func gameKey(in input) (any, bool, error) {
	if in.Alias == "" {
		if in.Game >= 0 && in.Game < len(games) {
			return in.Game, false, nil
		}
	} else if in.Alias == engine.EmberAlias || in.Alias == engine.NovaAlias || in.Alias == engine.StormAlias {
		return in.Alias, false, nil
	} else if info := game.InfoMap[in.Alias]; info != nil && game.GameFactory[in.Alias] != nil {
		return in.Alias, info.GT == game.GTkeno, nil
	}
	return nil, false, invalid("Unknown game.")
}

func configure(tx *sql.Tx, actor int64, in input) (data, error) {
	key, keno, err := gameKey(in)
	if err != nil {
		return nil, err
	}
	if in.RTP < 8000 || in.RTP > 9900 {
		return nil, invalid("Choose a target from 80% to 99%.")
	}
	_, err = tx.Exec("INSERT INTO game_settings(game,actor,rtp,purchases,nonce) VALUES(?,?,?,?,?)", fmt.Sprint(key), actor, in.RTP, in.Purchases && !keno, in.Nonce)
	return data{}, err
}
func gameReport(tx *sql.Tx, in input) (data, error) {
	key, _, err := gameKey(in)
	if err != nil {
		return nil, err
	}
	changes, err := list(tx, `SELECT s.created,a.name,s.rtp,s.purchases FROM game_settings s JOIN accounts a ON s.actor=a.id WHERE game=? ORDER BY s.id DESC LIMIT 20`, fmt.Sprint(key))
	if err != nil {
		return nil, err
	}
	totals, err := list(tx, `SELECT count(*) plays,coalesce(sum(stake),0) wager,coalesce(sum(payout),0) paid,
 count(CASE WHEN note='Scatter purchase' THEN 1 END) buys,
 count(CASE WHEN note='Scatter trigger' THEN 1 END) triggers FROM events WHERE game=?`, key)
	if err != nil {
		return nil, err
	}
	return data{"changes": changes, "stats": totals[0]}, nil
}

// Keep the original top-level grid or frames on regular spins for old clients.
type settlement struct {
	*outcome
	*engine.Round
	Paid     int64  `json:"paid"`
	BasePaid int64  `json:"basePaid"`
	Bet      int64  `json:"bet"`
	RTP      int    `json:"rtp"`
	Buy      bool   `json:"buy"`
	Scatter  []bool `json:"scatter,omitempty"`
	Bonus    []any  `json:"bonus,omitempty"`
}

func scatterStrip(next func(int) int) ([]bool, bool) {
	strip := make([]bool, 5)
	count := 0
	for i := range strip {
		strip[i] = next(10) == 0
		if strip[i] {
			count++
		}
	}
	return strip, count >= 3
}

// Five independent 1/10 stars give P(3+)=(810+45+1)/100000.
// Reserve that probability times ten rounds of expected value on paid spins.
// Bought and naturally triggered rounds use exactly the same pay scale.
const baseShare = 1 - 856.0/100000*bonusCount

func settle(tx *sql.Tx, in input, key any) (r settlement, err error) {
	_, keno, err := gameKey(in)
	if err != nil {
		return r, err
	}
	var allowed bool
	err = tx.QueryRow("SELECT rtp,purchases FROM game_settings WHERE game=? ORDER BY id DESC LIMIT 1", fmt.Sprint(key)).Scan(&r.RTP, &allowed)
	if err == sql.ErrNoRows {
		r.RTP, allowed = 9500, true
	} else if err != nil {
		return r, err
	}
	if in.Buy && (keno || !allowed) {
		return r, invalid("Scatter purchases are unavailable for this game.")
	}
	if in.RTP != 0 && in.RTP != r.RTP {
		return r, invalid("Game settings changed. Refresh before playing.")
	}
	r.Bet, r.Buy = in.Amount, in.Buy
	target := float64(r.RTP) / 100
	trigger := in.Buy
	if !in.Buy {
		share := 1.0
		if !keno {
			r.Scatter, trigger = scatterStrip(rand.IntN)
			share = baseShare
		}
		base, paid, e := playAt(in, target*share)
		if e != nil {
			return r, e
		}
		switch v := base.(type) {
		case *outcome:
			r.outcome = v
		case *engine.Round:
			r.Round = v
		}
		r.BasePaid, r.Paid = paid, paid
	}
	if trigger && in.Alias == engine.EmberAlias {
		// Settle the whole feature once, preserving the per-spin history format.
		series := engine.EmberScatter(in.Amount, target)
		for i, f := range series.Frames {
			r.Bonus = append(r.Bonus, &engine.Round{Frames: series.Frames[i : i+1], Paid: f.Paid})
		}
		r.Paid += series.Paid
	} else if trigger {
		for range bonusCount {
			b, paid, e := playAt(in, target)
			if e != nil {
				return r, e
			}
			r.Bonus = append(r.Bonus, b)
			r.Paid += paid
		}
	}
	return r, nil
}

// Scale published awards uniformly, without changing symbol draws or retrying
// losses. The reference for each cabinet is its expected percent at 1 CR.
func playAt(in input, target float64) (any, int64, error) {
	if in.Alias != "" {
		r, err := engine.PlayTarget(in.Alias, in.Amount, in.Picks, target)
		if err == engine.ErrPicks {
			return nil, 0, invalid(err.Error())
		}
		return &r, r.Paid, err
	}
	var grid slot.Grid5x3
	grid.SpinReels(reels)
	g := games[in.Game]
	r := g.score(grid, in.Amount)
	ref := float64(int64(g.Lines)*(20*g.Pay[0]+4*g.Pay[1]+g.Pay[2])) / 625
	r.Paid = 0
	for i := range r.Wins {
		w := &r.Wins[i]
		cents := int64(math.Round(w.Pay * 100 * target / ref))
		w.Pay = float64(cents) / 100
		r.Paid += cents
	}
	return &r, r.Paid, nil
}
