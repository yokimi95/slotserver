// Package panels serves a loopback-only, play-credit arcade. It uses the
// repository's reel engine without sharing the running API's in-memory wallets.
package panels

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"database/sql"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"net/mail"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/mattn/go-sqlite3"
	"github.com/slotopol/server/panels/engine"
	"golang.org/x/crypto/bcrypt"
)

//go:embed web/*
var assets embed.FS

//go:embed schema.sql
var schema string

type server struct {
	db  *sql.DB
	hub hubStage
}
type data = map[string]any
type problem struct {
	code    int
	message string
}

func (p problem) Error() string { return p.message }
func invalid(s string) error    { return problem{400, s} }

func open(dir string) (*server, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite3", filepath.Join(dir, "arcade.sqlite")+"?_foreign_keys=on&_busy_timeout=5000&_txlock=immediate")
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(schema); err != nil {
		db.Close()
		return nil, err
	}
	return &server{db: db, hub: hubStage{dir: filepath.Join(dir, "hub88-stage")}}, nil
}

func Serve(ctx context.Context, dir string, port int) error {
	s, err := open(dir)
	if err != nil {
		return err
	}
	defer s.db.Close()
	addr := fmt.Sprintf("127.0.0.1:%d", port)
	srv := &http.Server{Addr: addr, Handler: s.handler(port), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	log.Printf("Player http://%s/ • Admin http://%s/admin • demo credits only", addr, addr)
	done := make(chan struct{})
	go func() {
		defer close(done)
		<-ctx.Done()
		deadline, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		srv.Shutdown(deadline)
	}()
	if err = srv.Serve(ln); errors.Is(err, http.ErrServerClosed) {
		<-done
		return nil
	}
	return err
}

func (s *server) handler(port int) http.Handler {
	web, _ := fs.Sub(assets, "web")
	files := http.FileServerFS(web)
	catalog := append(engine.Catalog(), engine.StormListing(), engine.NovaListing(), engine.EmberListing())
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'")
		if r.Host != fmt.Sprintf("localhost:%d", port) && r.Host != fmt.Sprintf("127.0.0.1:%d", port) {
			http.Error(w, "Local connections only", 403)
			return
		}
		if r.URL.Path == "/api/catalog" && r.Method == http.MethodGet {
			h.Set("Content-Type", "application/json")
			ioJSON(w, catalog)
			return
		}
		if r.URL.Path == "/api/player" || r.URL.Path == "/api/admin" {
			h.Set("Cache-Control", "no-store")
			h.Set("Content-Type", "application/json")
			origin := r.Header.Get("Origin")
			if r.Method != "POST" || r.Header.Get("X-Arcade") != "1" || (origin != "" && origin != "http://"+r.Host) {
				w.WriteHeader(403)
				ioJSON(w, data{"error": "Only local panel requests are allowed."})
				return
			}
			var in input
			dec := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192))
			dec.DisallowUnknownFields()
			if dec.Decode(&in) != nil {
				w.WriteHeader(400)
				ioJSON(w, data{"error": "Check your input."})
				return
			}
			result, err := s.call(w, r, in)
			if err != nil {
				var p problem
				var se sqlite3.Error
				if errors.As(err, &se) && se.ExtendedCode == sqlite3.ErrConstraintUnique {
					p = problem{409, "This action was already recorded. Refresh to see the latest balance."}
				} else if !errors.As(err, &p) {
					log.Printf("panel %s: %v", in.Action, err)
					p = problem{500, "Could not complete the action. Please try again."}
				}
				w.WriteHeader(p.code)
				result = data{"error": p.message}
			}
			ioJSON(w, result)
			return
		}
		if r.URL.Path == "/admin" || r.URL.Path == "/admin/" {
			r.URL.Path = "/"
		}
		files.ServeHTTP(w, r)
	})
}
func ioJSON(w http.ResponseWriter, v any) {
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Print(err)
	}
}

type input struct {
	Buy, Purchases                                     bool
	RTP                                                int
	Operator                                           int64
	Country, Code                                      string
	Mobile                                             bool
	Alias                                              string
	Picks                                              []int
	Action, Email, Password, Name, Nonce, Note, Filter string
	ID, Amount, Before, Player                         int64
	Game                                               int
}

func digest(token string) []byte { h := sha256.Sum256([]byte(token)); return h[:] }

func (s *server) call(w http.ResponseWriter, r *http.Request, in input) (data, error) {
	admin := r.URL.Path == "/api/admin"
	cookie := "bay_player"
	if admin {
		cookie = "bay_admin"
	}
	var token string
	if c, e := r.Cookie(cookie); e == nil {
		token = c.Value
	}
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var uid int64
	var blocked bool
	err = tx.QueryRow("SELECT a.id,blocked FROM accounts a JOIN sessions s ON s.uid=a.id WHERE token=? AND expires>unixepoch() AND admin=?", digest(token), admin).Scan(&uid, &blocked)
	if err != nil && err != sql.ErrNoRows {
		return nil, err
	}
	err = nil
	if blocked {
		uid = 0
	}
	var setup bool
	if admin {
		if err = tx.QueryRow("SELECT NOT EXISTS(SELECT 1 FROM accounts WHERE admin=1)").Scan(&setup); err != nil {
			return nil, err
		}
	}
	result := data{}
	var session *http.Cookie
	switch in.Action {
	case "login", "register":
		if in.Action == "register" && admin && !setup {
			return nil, problem{403, "Administrator already configured."}
		}
		uid, err = authenticate(tx, in, admin)
		if err != nil {
			return nil, err
		}
		if _, err = tx.Exec("DELETE FROM sessions WHERE expires<=unixepoch() OR token=?", digest(token)); err != nil {
			return nil, err
		}
		b := make([]byte, 32)
		if _, err = rand.Read(b); err != nil {
			return nil, err
		}
		token = hex.EncodeToString(b)
		if _, err = tx.Exec("INSERT INTO sessions VALUES(?,?,unixepoch()+43200)", digest(token), uid); err != nil {
			return nil, err
		}
		session = &http.Cookie{Name: cookie, Value: token, Path: r.URL.Path, HttpOnly: true, SameSite: http.SameSiteStrictMode, MaxAge: 43200}
	case "logout":
		_, err = tx.Exec("DELETE FROM sessions WHERE token=?", digest(token))
		session = &http.Cookie{Name: cookie, Path: r.URL.Path, MaxAge: -1, HttpOnly: true, SameSite: http.SameSiteStrictMode}
	case "state":
		result = data{"setup": setup, "games": games, "paths": lineRows(), "stakes": stakes}
		if uid != 0 {
			err = state(tx, result, uid, admin)
			if cat := s.hub.catalog(); cat != nil {
				result["demoCount"] = len(cat.titles)
				result["demoExpires"] = cat.expires
			}
		}
	case "demoCheck", "demoConnect", "demoDisconnect", "demoList", "demoLaunch":
		if uid == 0 {
			return nil, problem{401, "Sign in to access staging."}
		}
		// Release SQLite before signing or waiting on the external service.
		if err = tx.Commit(); err != nil {
			return nil, err
		}
		return s.hub.action(r.Context(), admin, in, r.Host)
	default:
		if uid == 0 {
			return nil, problem{401, "Please sign in again."}
		}
		if !admin && in.Action == "emberPreview" {
			if !slices.Contains(stakes, in.Amount) {
				return nil, invalid("Choose a valid stake.")
			}
			result["round"] = engine.EmberPreview(in.Amount)
		} else if admin && in.Action == "gameReport" {
			result, err = gameReport(tx, in)
		} else if in.Action == "history" {
			result, err = history(tx, uid, admin, in)
		} else {
			if len(in.Nonce) < 16 || len(in.Nonce) > 80 || len(in.Note) > 200 {
				return nil, invalid("Check the reference or note length.")
			}
			in.Note = strings.TrimSpace(in.Note)
			result, err = change(tx, uid, admin, in)
		}
	}
	if err != nil {
		return nil, err
	}
	if err = tx.Commit(); err != nil {
		return nil, err
	}
	if session != nil {
		http.SetCookie(w, session)
	}
	return result, nil
}

func authenticate(tx *sql.Tx, in input, admin bool) (int64, error) {
	email := strings.ToLower(strings.TrimSpace(in.Email))
	var uid int64
	if in.Action == "register" {
		name := strings.TrimSpace(in.Name)
		addr, err := mail.ParseAddress(email)
		if err != nil || addr.Address != email || len(email) > 180 || len(name) < 1 || len(name) > 60 || len(in.Password) < 8 || len(in.Password) > 72 {
			return 0, invalid("Enter a name, a valid email and an 8–72 byte password.")
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			return 0, err
		}
		res, err := tx.Exec("INSERT INTO accounts(name,email,hash,admin) VALUES (?,?,?,?)", name, email, hash, admin)
		if err != nil {
			var se sqlite3.Error
			if errors.As(err, &se) && se.ExtendedCode == sqlite3.ErrConstraintUnique {
				return 0, problem{409, "That account already exists. Sign in instead."}
			}
			return 0, err
		}
		return res.LastInsertId()
	}
	var hash []byte
	var disabled bool
	err := tx.QueryRow("SELECT id,hash,blocked FROM accounts WHERE admin=? AND email=?", admin, email).Scan(&uid, &hash, &disabled)
	if err != nil && err != sql.ErrNoRows {
		return 0, err
	}
	if err != nil || len(in.Password) > 72 || bcrypt.CompareHashAndPassword(hash, []byte(in.Password)) != nil {
		return 0, problem{401, "Email or password is incorrect."}
	}
	if disabled {
		return 0, problem{403, "This account is suspended. Contact the administrator."}
	}
	return uid, nil
}
