package panels

import (
	"bytes"
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"
	"time"
)

// The Hub88 staging tools never use a real currency or call the local ledger.
// No configurable destination, redirect following or wallet callbacks.
const stageURL = "https://api.stage.hub88.io/operator/generic/v2/game/"

var countryCode = regexp.MustCompile("^[A-Z]{2}$")

type demoTitle struct {
	Code       string   `json:"game_code"`
	Name       string   `json:"name"`
	Product    string   `json:"product"`
	Enabled    bool     `json:"enabled"`
	Demo       bool     `json:"demo_game_support"`
	Platforms  []string `json:"platforms"`
	Blocked    []string `json:"blocked_countries"`
	Restricted []string `json:"restricted_countries"`
	Release    string   `json:"release_date"`
}

type hubStage struct {
	dir       string
	transport http.RoundTripper
	mu        sync.RWMutex
	active    *demoCatalog
}
type demoCatalog struct {
	operator int64
	country  string
	expires  time.Time
	titles   []demoTitle
}

func (h *hubStage) catalog() *demoCatalog {
	h.mu.RLock()
	defer h.mu.RUnlock()
	if h.active == nil || !time.Now().Before(h.active.expires) {
		return nil
	}
	return h.active
}
func (h *hubStage) key() (*rsa.PrivateKey, error) {
	bad := problem{503, "Staging key unavailable. Run ./task/prepare-hub88.sh and check file permissions."}
	path := filepath.Join(h.dir, "private.pem")
	info, err := os.Lstat(path)
	if err != nil || !info.Mode().IsRegular() || info.Mode().Perm()&0077 != 0 {
		return nil, bad
	}
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, bad
	}
	block, _ := pem.Decode(raw)
	if block == nil {
		return nil, bad
	}
	var k *rsa.PrivateKey
	switch block.Type {
	case "RSA PRIVATE KEY":
		k, _ = x509.ParsePKCS1PrivateKey(block.Bytes)
	case "PRIVATE KEY":
		x, _ := x509.ParsePKCS8PrivateKey(block.Bytes)
		k, _ = x.(*rsa.PrivateKey)
	}
	if k == nil || k.N.BitLen() < 2048 {
		return nil, bad
	}
	return k, nil
}
func signStage(k *rsa.PrivateKey, body []byte) ([]byte, error) {
	d := sha256.Sum256(body)
	return rsa.SignPKCS1v15(rand.Reader, k, crypto.SHA256, d[:])
}

func (h *hubStage) post(ctx context.Context, method string, payload data, out any) error {
	key, err := h.key()
	if err != nil {
		return err
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return err
	}
	sig, err := signStage(key, body)
	if err != nil {
		return err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, stageURL+method, bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("X-Hub88-Signature", base64.StdEncoding.EncodeToString(sig))
	c := http.Client{Timeout: 12 * time.Second, Transport: h.transport, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, err := c.Do(req)
	if err != nil {
		return problem{502, "Unable to reach Hub88 staging. Check connectivity and the approved IP list."}
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return problem{502, fmt.Sprintf("Hub88 staging returned HTTP %d. Check the staging operator, public key registration and access.", res.StatusCode)}
	}
	const limit = 32 << 20
	raw, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if err != nil || len(raw) > limit || json.Unmarshal(raw, out) != nil {
		return problem{502, "Hub88 returned an unexpected staging response."}
	}
	return nil
}
func (h *hubStage) action(ctx context.Context, admin bool, in input, host string) (data, error) {
	if !admin && in.Action != "demoList" && in.Action != "demoLaunch" {
		return nil, problem{403, "Administrator access required."}
	}
	switch in.Action {
	case "demoCheck":
		key, err := h.key()
		if err != nil {
			return nil, err
		}
		b := []byte("PixelBay local signing check")
		sig, err := signStage(key, b)
		if err != nil {
			return nil, err
		}
		hash := sha256.Sum256(b)
		if err = rsa.VerifyPKCS1v15(&key.PublicKey, crypto.SHA256, hash[:], sig); err != nil {
			return nil, err
		}
		der, err := x509.MarshalPKIXPublicKey(&key.PublicKey)
		if err != nil {
			return nil, err
		}
		public := pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: der})
		return data{"publicKey": string(public)}, nil
	case "demoConnect":
		country := strings.ToUpper(strings.TrimSpace(in.Country))
		if in.Operator < 1 || !countryCode.MatchString(country) || country == "XX" {
			return nil, invalid("Enter a staging operator ID and the actual two-letter country code.")
		}
		var list []demoTitle
		if err := h.post(ctx, "list", data{"operator_id": in.Operator}, &list); err != nil {
			return nil, err
		}
		if list == nil {
			return nil, problem{502, "Missing staging game list."}
		}
		now := time.Now().UTC()
		cat := &demoCatalog{operator: in.Operator, country: country, expires: now.Add(15 * time.Minute)}
		for _, g := range list {
			if !strings.EqualFold(strings.ReplaceAll(g.Product, " ", ""), "PragmaticPlay") || !g.Enabled || !g.Demo || g.Code == "" || g.Name == "" || len(g.Platforms) == 0 || g.Blocked == nil || g.Restricted == nil || slices.Contains(g.Blocked, country) || slices.Contains(g.Restricted, country) {
				continue
			}
			if g.Release != "" {
				d, err := time.Parse(time.RFC3339, g.Release)
				if err != nil {
					d, err = time.Parse(time.DateOnly, g.Release)
				}
				if err != nil || d.After(now) {
					continue
				}
			}
			cat.titles = append(cat.titles, g)
		}
		h.mu.Lock()
		h.active = cat
		h.mu.Unlock()
		return data{"count": len(cat.titles)}, nil
	case "demoDisconnect":
		h.mu.Lock()
		h.active = nil
		h.mu.Unlock()
		return data{}, nil
	}
	cat := h.catalog()
	if cat == nil {
		return nil, problem{409, "Staging is disconnected. Ask the administrator to refresh the sandbox."}
	}
	platform := "GPL_DESKTOP"
	if in.Mobile {
		platform = "GPL_MOBILE"
	}
	if in.Action == "demoList" {
		games := []data{}
		for _, g := range cat.titles {
			if slices.Contains(g.Platforms, platform) {
				games = append(games, data{"code": g.Code, "name": g.Name})
			}
		}
		return data{"games": games, "expires": cat.expires}, nil
	}
	if in.Action != "demoLaunch" {
		return nil, invalid("Unknown action.")
	}
	if !slices.ContainsFunc(cat.titles, func(g demoTitle) bool { return g.Code == in.Code && slices.Contains(g.Platforms, platform) }) {
		return nil, invalid("Select an available staging demo for this device.")
	}
	var reply struct {
		URL string `json:"url"`
	}
	payload := data{"operator_id": cat.operator, "game_code": in.Code, "platform": platform, "lobby_url": "http://" + host + "/", "lang": "en", "country": cat.country, "currency": "XXX", "game_currency": "XXX"}
	if err := h.post(ctx, "url", payload, &reply); err != nil {
		return nil, err
	}
	u, err := url.Parse(reply.URL)
	if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || strings.Contains(reply.URL, "\\") {
		return nil, problem{502, "The provider did not return a valid HTTPS launch URL."}
	}
	if h.catalog() != cat {
		return nil, problem{409, "Staging session changed. Refresh and try again."}
	}
	return data{"url": u.String()}, nil
}
