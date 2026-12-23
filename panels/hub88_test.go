package panels

import (
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

type mockHub func(*http.Request) (*http.Response, error)

func (f mockHub) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestSandbox(t *testing.T) {
	s, err := open(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	h := s.handler(3000)
	a, p := client{handler: h, role: "admin"}, client{handler: h, role: "player"}
	connect := input{Action: "demoConnect", Operator: 55, Country: "CA"}
	a.call(t, 401, connect)
	for _, c := range []*client{&a, &p} {
		c.call(t, 200, input{Action: "register", Name: "Local", Email: "local@example.test", Password: "test-password"})
	}
	p.call(t, 403, connect)
	p.call(t, 403, input{Action: "demoCheck"})
	a.call(t, 503, input{Action: "demoCheck"})
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatal(err)
	}
	dir := s.hub.dir
	if err = os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(filepath.Join(dir, "private.pem"), pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(key)}), 0600); err != nil {
		t.Fatal(err)
	}
	check := a.call(t, 200, input{Action: "demoCheck"})
	if !strings.HasPrefix(check["publicKey"].(string), "-----BEGIN PUBLIC KEY-----") {
		t.Fatal("expected public key")
	}
	calls := 0
	reply := `{"url":"https://launch.example.test/demo"}`
	s.hub.transport = mockHub(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Method != "POST" || r.URL.Host != "api.stage.hub88.io" || r.URL.Scheme != "https" {
			t.Fatal("expected staging")
		}
		b, _ := io.ReadAll(r.Body)
		sig, err := base64.StdEncoding.DecodeString(r.Header.Get("X-Hub88-Signature"))
		sum := sha256.Sum256(b)
		if err != nil || rsa.VerifyPKCS1v15(&key.PublicKey, crypto.SHA256, sum[:], sig) != nil {
			t.Fatal("invalid signature")
		}
		var msg data
		if json.Unmarshal(b, &msg) != nil || msg["operator_id"] != float64(55) {
			t.Fatal("bad request")
		}
		var body string
		switch r.URL.Path {
		case "/operator/generic/v2/game/list":
			if len(msg) != 1 {
				t.Fatal("extra data")
			}
			body = `[
     {"name":"Demo","game_code":"demo1","product":"Pragmatic Play","enabled":true,"demo_game_support":true,"blocked_countries":[],"restricted_countries":[],"platforms":["GPL_DESKTOP"]},
     {"name":"Unavailable","game_code":"demo2","product":"Pragmatic Play","enabled":true,"demo_game_support":true,"blocked_countries":["CA"],"restricted_countries":[],"platforms":["GPL_DESKTOP"]},
     {"name":"Other","game_code":"demo3","product":"Other","enabled":true,"demo_game_support":true,"blocked_countries":[],"restricted_countries":[],"platforms":["GPL_DESKTOP"]},
     {"name":"Real only","game_code":"demo4","product":"Pragmatic Play","enabled":true,"demo_game_support":false,"blocked_countries":[],"restricted_countries":[],"platforms":["GPL_DESKTOP"]}
    ]`
		case "/operator/generic/v2/game/url":
			if msg["currency"] != "XXX" || msg["game_currency"] != "XXX" || msg["country"] != "CA" || msg["game_code"] != "demo1" || msg["user"] != nil || msg["token"] != nil || msg["lobby_url"] != "http://localhost:3000/" {
				t.Fatal("incorrect demo payload")
			}
			body = reply
		default:
			t.Fatal("unknown route")
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body))}, nil
	})
	if a.call(t, 200, connect)["count"] != float64(1) {
		t.Fatal("catalog filters")
	}
	if len(p.call(t, 200, input{Action: "demoList"})["games"].([]any)) != 1 {
		t.Fatal("list")
	}
	p.call(t, 400, input{Action: "demoLaunch", Code: "demo2"})
	p.call(t, 400, input{Action: "demoLaunch", Code: "demo1", Mobile: true})
	launch := input{Action: "demoLaunch", Code: "demo1"}
	if p.call(t, 200, launch)["url"] != "https://launch.example.test/demo" {
		t.Fatal("wrong launch")
	}
	reply = `{"url":"http://example.test/insecure"}`
	p.call(t, 502, launch)
	p.call(t, 403, input{Action: "demoDisconnect"})
	s.hub.active.expires = time.Now().Add(-time.Minute)
	p.call(t, 409, launch)
	a.call(t, 200, input{Action: "demoDisconnect"})
	p.call(t, 409, input{Action: "demoList"})
	if calls != 3 {
		t.Fatal("unexpected outbound requests")
	}
	if len(p.call(t, 200, input{Action: "history", Filter: "all"})["rows"].([]any)) != 0 {
		t.Fatal("demo touched wallet history")
	}
}
