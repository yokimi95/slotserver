package panels

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/slotopol/server/game/slot"
)

type client struct {
	handler http.Handler
	role    string
	session *http.Cookie
}

func (c *client) post(payload input) *httptest.ResponseRecorder {
	b, _ := json.Marshal(payload)
	r := httptest.NewRequest("POST", "http://localhost:3000/api/"+c.role, bytes.NewReader(b))
	r.Header.Set("X-Arcade", "1")
	r.Header.Set("Origin", "http://localhost:3000")
	if c.session != nil {
		r.AddCookie(c.session)
	}
	w := httptest.NewRecorder()
	c.handler.ServeHTTP(w, r)
	return w
}

func (c *client) call(t *testing.T, want int, payload input) data {
	t.Helper()
	if payload.Nonce == "" {
		payload.Nonce = fmt.Sprintf("test-nonce-%016d", nonce)
		nonce++
	}
	w := c.post(payload)
	if w.Code != want {
		t.Fatalf("%s %s: want %d, got %d: %s", c.role, payload.Action, want, w.Code, w.Body)
	}
	if cookies := w.Result().Cookies(); len(cookies) > 0 {
		c.session = cookies[0]
	}
	var result data
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil {
		t.Fatal(err)
	}
	return result
}

var nonce int

func TestPanelWorkflow(t *testing.T) {
	dir := t.TempDir()
	s, err := open(dir)
	if err != nil {
		t.Fatal(err)
	}
	h := s.handler(3000)
	a := client{handler: h, role: "admin"}
	p := client{handler: h, role: "player"}
	other := client{handler: h, role: "player"}
	state := input{Action: "state"}
	if a.call(t, 200, state)["setup"] != true || p.call(t, 200, state)["me"] != nil {
		t.Fatal("unexpected initial state")
	}
	reg := input{Action: "register", Email: "admin@example.test", Password: "test-password", Name: "Owner"}
	a.call(t, 200, reg)
	a.call(t, 403, reg)
	reg.Email = "player@example.test"
	reg.Name = "Player"
	p.call(t, 200, reg)
	reg.Email = "other@example.test"
	other.call(t, 200, reg)
	check := func(want float64) {
		t.Helper()
		got := p.call(t, 200, state)["me"].(map[string]any)["balance"]
		if got != want {
			t.Fatalf("wanted %v, got %v", want, got)
		}
	}
	check(0)
	p.call(t, 400, input{Action: "spin", Game: 1, Amount: 100})
	p.call(t, 403, input{Action: "adjust", Amount: 100, ID: 2})
	p.call(t, 400, input{Action: "request", Amount: -10})
	p.call(t, 200, input{Action: "request", Amount: 1500})
	p.call(t, 409, input{Action: "request", Amount: 1500})
	p.call(t, 403, input{Action: "approve", ID: 1})
	a.call(t, 200, input{Action: "decline", ID: 1, Note: "test"})
	check(0)
	p.call(t, 200, input{Action: "request", Amount: 10000})
	// Two concurrent reviews must post only one credit.
	codes := make(chan int, 2)
	for i := range 2 {
		go func() {
			codes <- a.post(input{Action: "approve", ID: 2, Nonce: fmt.Sprintf("approve-request-%d", i)}).Code
		}()
	}
	seen := map[int]int{}
	for range 2 {
		seen[<-codes]++
	}
	if seen[200] != 1 || seen[409] != 1 {
		t.Fatal(seen)
	}
	check(10000)
	a.call(t, 400, input{Action: "adjust", Amount: -10001, ID: 2, Note: "overdraft"})
	a.call(t, 200, input{Action: "adjust", Amount: -150, ID: 2, Note: "correction"})
	check(9850)
	balance := 9850.0
	for i := range games {
		in := input{Action: "spin", Game: i, Amount: 100, Nonce: fmt.Sprintf("player-spin-nonce-%d", i)}
		d := p.call(t, 200, in)
		balance += d["round"].(map[string]any)["paid"].(float64) - 100
		p.call(t, 409, in)
		check(balance)
	}
	nova := input{Action: "spin", Alias: "pixelbay/nova-zeus", Amount: 100, Nonce: "nova-test-single-charge"}
	d := p.call(t, 200, nova)
	balance += d["round"].(map[string]any)["paid"].(float64) - 100
	p.call(t, 409, nova)
	check(balance)
	logs := input{Action: "history", Player: 2, Filter: "plays"}
	for _, c := range []*client{&a, &p, &other} {
		entries := c.call(t, 200, logs)["rows"].([]any)
		if c == &other && len(entries) != 0 || c != &other && len(entries) != len(games)+1 {
			t.Fatalf("wrong play history length %d", len(entries))
		}
	}
	a.call(t, 200, input{Action: "suspend", ID: 2})
	p.call(t, 401, input{Action: "spin", Amount: 100})
	login := input{Action: "login", Email: "player@example.test", Password: "test-password"}
	p.call(t, 403, login)
	a.call(t, 200, input{Action: "restore", ID: 2})
	p.call(t, 200, login)
	if err = s.db.Close(); err != nil {
		t.Fatal(err)
	}
	s, err = open(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	p.handler = s.handler(3000)
	check(balance)
	p.call(t, 200, input{Action: "logout"})
	p.call(t, 401, logs)
}

func TestPaylines(t *testing.T) {
	grid := slot.Grid5x3{Grid: [5][3]slot.Sym{{1, 2, 3}, {2, 2, 3}, {1, 2, 3}, {2, 1, 3}, {2, 1, 3}}}
	got := games[0].score(grid, 200)
	if len(got.Wins) != 2 || got.Paid != 2*(500+3600) || got.Wins.Gain() != 82 {
		t.Fatalf("wrong payout: %+v", got)
	}
	for i, g := range games {
		r := g.score(slot.Grid5x3{Grid: [5][3]slot.Sym{{1, 2, 3}, {4, 5, 4}, {3, 1, 2}, {2, 3, 1}, {3, 1, 2}}}, 100)
		if r.Paid != 0 {
			t.Fatalf("game %d: unexpected payout", i)
		}
	}
}
