package panels

import (
	"database/sql"
	"encoding/json"
	"slices"
)

// Queries explicitly select only the fields allowed in the view.
func list(tx *sql.Tx, query string, args ...any) ([]data, error) {
	rows, err := tx.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	cols, err := rows.Columns()
	if err != nil {
		return nil, err
	}
	out := []data{}
	for rows.Next() {
		values := make([]any, len(cols))
		ptrs := make([]any, len(cols))
		for i := range values {
			ptrs[i] = &values[i]
		}
		if err = rows.Scan(ptrs...); err != nil {
			return nil, err
		}
		row := data{}
		for i, c := range cols {
			row[c] = values[i]
		}
		out = append(out, row)
	}
	return out, rows.Err()
}

func state(tx *sql.Tx, d data, uid int64, admin bool) error {
	me, err := list(tx, "SELECT id,name,email,balance FROM accounts WHERE id=?", uid)
	if err != nil {
		return err
	}
	d["me"] = me[0]
	d["settings"], err = list(tx, `SELECT game,rtp,purchases FROM game_settings WHERE id IN (SELECT max(id) FROM game_settings GROUP BY game)`)
	if err != nil {
		return err
	}
	if admin {
		d["players"], err = list(tx, `SELECT a.id,a.name,a.email,a.created,a.blocked,a.balance,
            count(e.game) plays,coalesce(sum(e.payout-e.stake),0) net
            FROM accounts a LEFT JOIN events e ON a.id=e.uid WHERE a.admin=0 GROUP BY a.id ORDER BY a.id DESC`)
		if err != nil {
			return err
		}
	}
	d["pending"], err = list(tx, `SELECT r.id,r.uid,r.amount,r.reference,r.created,a.name,a.email,a.blocked
        FROM requests r JOIN accounts a ON r.uid=a.id WHERE status='pending' AND (? OR r.uid=?) ORDER BY r.id`, admin, uid)
	return err
}

func history(tx *sql.Tx, uid int64, admin bool, in input) (data, error) {
	player := in.Player
	if !admin {
		player = uid
	}
	var query string
	if in.Filter == "requests" {
		query = `SELECT r.*,a.name,a.email FROM requests r JOIN accounts a ON a.id=r.uid
            WHERE (?=0 OR uid=?) AND (?=0 OR r.id<?) ORDER BY r.id DESC LIMIT 51`
	} else {
		filter, ok := map[string]string{"plays": "game IS NOT NULL", "wallet": "game IS NULL", "all": "1"}[in.Filter]
		if !ok {
			return nil, invalid("Unknown history type.")
		}
		query = `SELECT e.*,a.name FROM events e JOIN accounts a ON a.id=e.uid
            WHERE (?=0 OR uid=?) AND (?=0 OR e.id<?) AND ` + filter + ` ORDER BY e.id DESC LIMIT 51`
	}
	rows, err := list(tx, query, player, player, in.Before, in.Before)
	if err != nil {
		return nil, err
	}
	return data{"rows": rows[:min(50, len(rows))], "more": len(rows) > 50}, nil
}

const maxChange = 10000000 // 100,000 credits

// The transaction starts before authorization. The request decision, ledger
// entry and resulting wallet either all commit or all roll back together.
func change(tx *sql.Tx, actor int64, admin bool, in input) (data, error) {
	uid := actor
	var gameID any
	var stake, paid, delta int64
	var detail string
	var result any
	denied := problem{403, "You do not have access to this action."}
	if admin {
		switch in.Action {
		case "configure":
			return configure(tx, actor, in)
		case "approve", "decline":
			var amount int64
			err := tx.QueryRow("SELECT uid,amount FROM requests WHERE id=? AND status='pending'", in.ID).Scan(&uid, &amount)
			if err == sql.ErrNoRows {
				return nil, problem{409, "This request is no longer pending."}
			}
			if err != nil {
				return nil, err
			}
			status := "declined"
			if in.Action == "approve" {
				delta = amount
				status = "approved"
			}
			if _, err = tx.Exec("UPDATE requests SET status=?,decided=unixepoch(),note=?,reviewer=? WHERE id=?", status, in.Note, actor, in.ID); err != nil {
				return nil, err
			}
			b, _ := json.Marshal(data{"request": in.ID, "amount": amount})
			detail = string(b)
		case "adjust":
			if in.Amount == 0 || in.Amount > maxChange || in.Amount < -maxChange || in.Note == "" {
				return nil, invalid("Enter a nonzero adjustment up to 100,000 credits and a reason.")
			}
			uid = in.ID
			delta = in.Amount
		case "suspend", "restore":
			uid = in.ID
			blocked := in.Action == "suspend"
			r, err := tx.Exec("UPDATE accounts SET blocked=? WHERE id=? AND admin=0 AND blocked<>?", blocked, uid, blocked)
			if err != nil {
				return nil, err
			}
			if n, _ := r.RowsAffected(); n != 1 {
				return nil, problem{409, "Player status has already changed."}
			}
			if blocked {
				if _, err = tx.Exec("DELETE FROM sessions WHERE uid=?", uid); err != nil {
					return nil, err
				}
			}
		default:
			return nil, denied
		}
	} else {
		switch in.Action {
		case "request":
			if in.Amount < 100 || in.Amount > maxChange {
				return nil, invalid("Request between 1 and 100,000 credits.")
			}
			var pending bool
			err := tx.QueryRow("SELECT EXISTS(SELECT 1 FROM requests WHERE uid=? AND status='pending')", uid).Scan(&pending)
			if err != nil {
				return nil, err
			}
			if pending {
				return nil, problem{409, "You already have a request awaiting review."}
			}
			_, err = tx.Exec("INSERT INTO requests(uid,amount,reference,nonce) VALUES(?,?,?,?)", uid, in.Amount, in.Note, in.Nonce)
			return data{}, err
		case "spin":
			if !slices.Contains(stakes, in.Amount) {
				return nil, invalid("Select a game and a valid stake.")
			}
			key, _, err := gameKey(in)
			if err != nil {
				return nil, err
			}
			gameID = key
			stake = in.Amount
			if in.Buy {
				stake *= bonusCount
			}
		default:
			return nil, denied
		}
	}
	var balance int64
	var blocked bool
	err := tx.QueryRow("SELECT balance,blocked FROM accounts WHERE id=? AND admin=0", uid).Scan(&balance, &blocked)
	if err == sql.ErrNoRows {
		return nil, invalid("Player not found.")
	}
	if err != nil {
		return nil, err
	}
	if blocked && in.Action != "suspend" && in.Action != "decline" {
		return nil, invalid("Restore this player before changing their balance.")
	}
	if balance < stake || balance+delta < 0 {
		return nil, invalid("Insufficient credits for this action.")
	}
	if stake > 0 {
		r, err := settle(tx, in, gameID)
		if err != nil {
			return nil, err
		}
		result, paid = r, r.Paid
		in.Note = ""
		if in.Buy {
			in.Note = "Scatter purchase"
		} else if len(r.Bonus) > 0 {
			in.Note = "Scatter trigger"
		}
		delta = paid - stake
		encoded, err := json.Marshal(result)
		if err != nil {
			return nil, err
		}
		detail = string(encoded)
	}
	balance += delta
	if _, err = tx.Exec("UPDATE accounts SET balance=? WHERE id=?", balance, uid); err != nil {
		return nil, err
	}
	if _, err = tx.Exec(`INSERT INTO events(uid,actor,kind,delta,balance,stake,payout,game,detail,note,nonce)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`, uid, actor, in.Action, delta, balance, stake, paid, gameID, detail, in.Note, in.Nonce); err != nil {
		return nil, err
	}
	return data{"balance": balance, "round": result}, nil
}
