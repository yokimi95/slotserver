# PixelBay development handoff

This snapshot covers the local panels through commit `e4b047de` on 23 December 2026. Start with the [setup and gameplay guide](panels.md) for account creation, game rules, and sandbox setup.

## Run a separate development instance

Install Go as specified in `go.mod` and a C compiler for SQLite. From the repository root, run the following commands.

```sh
go test -count=1 ./panels/... ./api ./util
go run . panels --port 3034 --data "$(mktemp -d)"
```

Open [admin setup](http://127.0.0.1:3034/admin) and the [player lobby](http://127.0.0.1:3034/) in separate tabs. This command creates a fresh database on every run. For the usual persistent instance on port 3000, run `./task/run-panels.sh`. Rebuild and restart after editing web assets or SQL because Go embeds both.

## Where to make changes

| Area | Files | Behavior to preserve |
| --- | --- | --- |
| Local app | `cmd/panels.go`, `panels/server.go`, `panels/schema.sql` | Separate admin and player sessions. The catalog loads directly from Go without a running port 8080 service. Existing databases must survive schema changes. |
| Wallet and accounts | `panels/ledger.go` | Approvals, declines, adjustments, suspensions, balance changes and history use SQLite transactions. Keep duplicate request protection and role checks. |
| Game outcomes | `panels/game.go`, `panels/engine/engine.go` | Keep integer IDs for the six cabinets and stable aliases for engine titles. Preserve old history payloads when adding fields. |
| Scatter and RTP | `panels/scatter.go`, `panels/scatter_test.go` | The server calculates cost, resolves the entire play and records one ledger entry. Admin settings are per title and retain a change history. |
| Panels and replay | `panels/web/app.js`, `app.css`, `catalog.js` | The browser replays settled outcomes. Skipping animation must never issue another charge. |
| Animated games | `panels/engine/nova.go`, `storm.go`, `panels/web/orbit.js`, `storm.js`, `scenery.js`, `zeus*.js` | Cosmic Drift uses the nine-line cabinet. Stormwake uses clusters and waves. Nova Zeus uses charged symbols, cascades and character animation. Keep native free spins separate from scatter awards. |
| Optional sandbox | `panels/hub88.go`, `task/prepare-hub88.sh` | Hub88 staging needs operator access. Provider demo balances stay separate. External demo links do not supply production API access. |

## Settlement checks for future changes

- All amounts are integer hundredths of a demo credit. For a 100 CR bet, the client submits 10,000. A confirmed scatter purchase debits 100,000 and credits the sum of 10 rounds. There is no opening paid spin on a purchase.
- Ordinary local slot spins draw five independent stars. Three or more add 10 rounds without another charge. Bonus rounds cannot draw another strip. Keno has no strip or purchase.
- Admin → Games stores RTP in basis points from 8,000 to 9,900 with a default of 9,500. The target scales awards for future plays. The report measures lifetime payouts divided by wagers. Changing odds, paytables or bonus length requires recalculating the expected return described in [the guide](panels.md#scatter-and-game-controls).
- Check insufficient funds, duplicate submissions, disabled purchases, and player attempts to change settings. Compare the player balance, each history detail, and admin totals. Test a regular spin, a natural trigger, and a purchase.
- Browser checks during development covered a 100 CR purchase in Cosmic Drift, Stormwake, Nova Zeus, Fire King and Cherry Pop. A separate server check verified a natural Stormwake trigger. These checks used isolated data.

Keep runtime databases, accounts, logs, binaries, backups and signing keys out of Git. The persistent panel database lives in `.panel-data/arcade.sqlite`. Stop the service before making a file backup. Credits have no cash value.
