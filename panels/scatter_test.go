package panels

import (
	"encoding/json"
	"github.com/slotopol/server/panels/engine"
	"testing"
)

func TestScatterDistribution(t *testing.T) {
	triggers := 0
	for i := range 100000 {
		value := i
		strip, hit := scatterStrip(func(n int) int { v := value % n; value /= n; return v })
		count := 0
		for _, star := range strip {
			if star {
				count++
			}
		}
		if hit != (count >= 3) {
			t.Fatal(i)
		}
		if hit {
			triggers++
		}
	}
	if triggers != 856 {
		t.Fatal(triggers)
	}
}

func TestScatterWallet(t *testing.T) {
	s, err := open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	h := s.handler(3000)
	a, p := client{handler: h, role: "admin"}, client{handler: h, role: "player"}
	reg := input{Action: "register", Name: "Test", Email: "test@example.test", Password: "test-password"}
	a.call(t, 200, reg)
	p.call(t, 200, reg)
	cfg := input{Action: "configure", Alias: engine.NovaAlias, RTP: 9200}
	p.call(t, 403, cfg)
	a.call(t, 200, cfg)
	buy := input{Action: "spin", Alias: engine.NovaAlias, Buy: true, Amount: 10000, Nonce: "one-nova-purchase"}
	p.call(t, 400, buy)
	a.call(t, 200, input{Action: "adjust", ID: 2, Amount: 200000, Note: "test"})
	p.call(t, 400, buy)
	cfg.Purchases = true
	cfg.RTP = 10000
	a.call(t, 400, cfg)
	cfg.RTP = 9200
	a.call(t, 200, cfg)
	buy.RTP = 9500
	p.call(t, 400, buy)
	buy.RTP = 9200
	d := p.call(t, 200, buy)
	r := d["round"].(data)
	bonus := r["bonus"].([]any)
	if len(bonus) != 10 || r["frames"] != nil || r["rtp"] != 9200.0 {
		t.Fatal("incorrect purchase")
	}
	paid := 0.0
	for _, v := range bonus {
		paid += v.(data)["paid"].(float64)
	}
	if paid != r["paid"] || d["balance"] != 100000+paid {
		t.Fatal("wrong debit")
	}
	p.call(t, 409, buy)
	report := input{Action: "gameReport", Alias: engine.NovaAlias}
	p.call(t, 403, report)
	stats := a.call(t, 200, report)["stats"].(data)
	if stats["wager"] != 100000.0 || stats["paid"] != paid || stats["buys"] != 1.0 {
		t.Fatal(stats)
	}
	for _, in := range []input{{Action: "spin", Game: 5, Amount: 100}, {Action: "spin", Alias: engine.StormAlias, Amount: 100}} {
		round := p.call(t, 200, in)["round"].(data)
		if round["rtp"] != 9500.0 || len(round["scatter"].([]any)) != 5 || (round["grid"] == nil && round["frames"] == nil) {
			t.Fatal(round)
		}
	}
	var detail string
	if err = s.db.QueryRow("SELECT detail FROM events WHERE nonce=?", buy.Nonce).Scan(&detail); err != nil || !json.Valid([]byte(detail)) {
		t.Fatal(err)
	}
}

func TestEmberWallet(t *testing.T) {
	s, err := open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	h := s.handler(3000)
	a, p := client{handler: h, role: "admin"}, client{handler: h, role: "player"}
	reg := input{Action: "register", Name: "Test", Email: "test@example.test", Password: "test-password"}
	a.call(t, 200, reg)
	p.call(t, 200, reg)
	p.call(t, 200, input{Action: "emberPreview", Amount: 10000})
	if p.call(t, 200, input{Action: "state"})["me"].(data)["balance"] != 0.0 {
		t.Fatal("preview changed wallet")
	}
	a.call(t, 200, input{Action: "configure", Alias: engine.EmberAlias, RTP: 9000, Purchases: true})
	a.call(t, 200, input{Action: "adjust", ID: 2, Amount: 200000, Note: "test"})
	in := input{Action: "spin", Alias: engine.EmberAlias, Buy: true, Amount: 10000, Nonce: "ember-test-purchase", RTP: 9500}
	p.call(t, 400, in)
	in.RTP = 9000
	d := p.call(t, 200, in)
	p.call(t, 409, in)
	r := d["round"].(data)
	bonus := r["bonus"].([]any)
	rows, total := 4, 10
	paid := 0.0
	for i, entry := range bonus {
		f := entry.(data)["frames"].([]any)[0].(data)
		paid += f["paid"].(float64)
		if int(f["freeSpin"].(float64)) != i+1 || f["meters"] == nil {
			t.Fatal("not a free spin")
		}
		grid := f["grid"].([]any)
		if len(grid[0].([]any)) != rows || rows > 6 {
			t.Fatal("unexpected row count")
		}
		for _, col := range grid {
			for _, v := range col.([]any) {
				id := int(v.(float64))
				if id == 17 {
					rows++
				} else if id > 17 {
					total += id - 17
				}
			}
		}
		if int(f["spinTotal"].(float64)) != total {
			t.Fatal("wrong spin total")
		}
	}
	if r["rtp"] != 9000.0 || len(bonus) != total || total > 20 || paid != r["paid"] || d["balance"] != 100000+r["paid"].(float64) {
		t.Fatal("incorrect settlement")
	}
	stats := a.call(t, 200, input{Action: "gameReport", Alias: engine.EmberAlias})["stats"].(data)
	if stats["plays"] != 1.0 || stats["wager"] != 100000.0 || stats["paid"] != r["paid"] {
		t.Fatal(stats)
	}
}
