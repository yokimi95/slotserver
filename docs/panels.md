# PixelBay local panels

Run `./task/run-panels.sh` from the repository root with Go and a C compiler installed. The script builds the app in `.panel-data` and runs the `panels` subcommand in the foreground. Stop it with Ctrl+C. To use a different port, pass `--port 3001`. An existing server on port 8080 can keep running.

## First run

1. Open [the admin panel](http://127.0.0.1:3000/admin) on the Mac and create the administrator. The first local visitor to finish setup claims this role. There is one administrator per panel database.
2. In another tab, open [the player lobby](http://127.0.0.1:3000/) and choose **Join now**. Use a separate player account. No email is sent. The two sessions can coexist in the same browser and expire after 12 hours.
3. Choose **Wallet → Add credits**. Enter the amount and an optional reference. This is a simulation. Do not enter sensitive information. Only one request per player may be pending.
4. In **Admin → Requests**, review the amount and reference. Approve to add the credits once or decline to leave the balance unchanged. The player can read your note in the wallet. Open tabs check for changes every five seconds while visible.
5. Search by game title or provider, or filter by type. Choose a stake and select **Spin**. In Keno, choose five numbers or use **Quick pick**, then select **Draw**. Use **Round details** or **History** to review the results and any bonus steps. Use **Admin → Players → Manage** to review activity, adjust a balance with a reason, or suspend or restore access.

## Game catalog

The default build loads the same registered factories and embedded reel data as the web service. The lobby includes 347 slot titles and 6 Keno titles across 11 providers, plus the six original PixelBay games. Provider-specific builds only include the games compiled into that build. The panel service exposes the flattened catalog at [the catalog endpoint](http://localhost:3000/api/catalog). You can play with the port 8080 service stopped.

A play uses the chosen total stake with the engine’s default lines or ways. Each paid play starts a new game instance. The engine runs free spins and cascades automatically. The wallet receives the combined payout rounded to hundredths, minus the cost of the play. The panel uses the default engine RTP target of 95 and a fixed reference fund of 1,000,000 demo credits for jackpots with a 2.5-point reel adjustment. It does not share a club bank, progressive pool or player-specific RTP with the standalone API. Bonus choices follow the default engine behavior. The artwork is original and shared by theme.

## Scatter and game controls

Local slots have five independent stars, each with a 1 in 10 chance of lighting on a regular spin. At least three stars award 10 more rounds at the chosen stake. **Buy scatter** costs exactly 10 stakes, so a 100 CR stake costs 1,000 CR to buy. A purchase skips the base spin. No new stars are drawn during bonus rounds. Ember Skies runs one continuous feature as described below. Skipping the animation leaves the single ledger posting unchanged. Open **History** and choose a round to inspect each spin. Keno and external demos have no scatter strip.

In **Admin → Games**, search for a local title, set its target from 80% to 99% (default 95%), and save. Disabling purchases leaves natural awards enabled. Changes apply to subsequent plays for everyone. The report shows lifetime payouts divided by lifetime wagers across all settings, plus recent configuration changes.

The panel scales base paytable awards by target divided by reference RTP. The six cabinets use exact line expectations. Nova Zeus and Stormwake use simulations of two million plays each. Registered games use the closest published default profile with the jackpot adjustment, falling back to 95% if unavailable. With 856 triggering combinations in 100,000, the 10 extra rounds account for 8.56% of expected return. This leaves 91.44% of the target return for the regular spin and its native features. Keno uses the full scale. These are demo estimates subject to rounding, profile accuracy, volatility and jackpot assumptions.

## Data and limits

- This is a local play-credit demo. Credits have no cash value. It does not charge payment accounts, verify bank transfers, provide withdrawals, or integrate a real-money processor.
- The six original games use the repository's Go slot grids, reels and paylines with fixed base paytables. Each spin costs the selected total stake. A line pays for its longest match of at least three symbols from the left. The new balance equals the old balance minus the stake plus all line payouts.
- The panel service listens on IPv4 loopback. It uses its own SQLite database at `.panel-data/arcade.sqlite`. The upstream API, its players, and its balances are separate. No upstream API login works here automatically.
- Keep the data directory private. Stop the panel service before copying the database for backup. A new directory passed with `--data` starts a separate installation.
- The server records credits as integer hundredths. Each review or spin commits its balance and audit entry in the same SQLite transaction. Suspensions invalidate existing sessions.
- Run `go test ./panels/... ./api ./util` to check the panel workflow and the upstream test suites. Tests use temporary panel data.
- Fonts and icons are embedded with their licenses in `panels/web`. The original landscape, cover sheet and catalog tiles are described in [the artwork prompts](panels-artwork.md).

## Pragmatic Play demos through Hub88

This connector uses the [Hub88 staging host](https://docs.hub88.io/developer-docs/hub88-apis/request-structure) and [Games API](https://docs.hub88.io/developer-docs/operator-api-reference/games-api). Only a Hub88-approved staging operator can access actual provider games. No credentials are bundled with the repository.

1. For a new installation, run `./task/prepare-hub88.sh` once from the repository root. It creates a local signing identity under `.panel-data/hub88-stage`. A custom data directory needs its own `hub88-stage/private.pem`. Keep the private key local. Never send it to sales or enter it in a web form.
2. Sign in to [Admin](http://localhost:3000/admin), then go to **Overview → Sandbox setup**. Choose **Draft an access request** to review and edit the email in PixelBay. Use **Copy message** and paste it into an email to `sales@hub88.io` with the subject **Pragmatic Play staging access**, or choose **Open mail app**. You send the email yourself. Ask for [Hub88 onboarding](https://docs.hub88.io/hubconnect-operator-zone/getting-started), staging access, and confirmation that Pragmatic Play demo titles are enabled for your market. Confirm support for your local lobby return URL. The provider may require business details, a staging site, approved server IPs or other prerequisites.
3. **Check local key** signs a local test message. **View public key** shows the public key for registration in Hub88's onboarding portal. A passing check alone does not establish provider access.
4. Once approved, enter the staging operator ID and your actual two-letter test country, then choose **Connect to staging**. This sends the signed catalog request. The server only lists enabled, released Pragmatic Play demos compatible with the device and without a block or restriction for that country. Use this local setup only for eligible testers in the configured country.
5. **Browse demos** opens the eligible catalog for the admin and signed-in local players. Select a game, request a launch link, and open it in a new tab. Disconnect to prevent further launches. The local catalog expires after 15 minutes or on restart. Disconnecting does not terminate an already launched external demo.

[Hub88 demo mode](https://docs.hub88.io/developer-docs/operator-api-reference/operator-api-overview/demo-and-real-gameplay) uses provider-managed play balances. PixelBay sends no user identity, token or wallet data. Hub88 demo spins do not post to the local ledger. This connector has no real-money mode or production host. [Production onboarding and testing](https://docs.hub88.io/developer-docs/operator-api-reference/getting-started) are separate.

Run `go test ./panels -run TestSandbox` for offline request and response checks. These tests use an in-memory HTTP transport and never contact Hub88.

### Cosmic Drift

Select the first **Animated** card in the lobby. Sound starts off. The game uses the original nine paylines, demo balance and history. The server settles a spin once before the browser animates it. Reduced motion skips the animation.

The reel timing builds on [Weyoss’s Pixi slot example](https://github.com/weyoss/pixi-slot-machine) with original symbol art in `panels/web/orbit.svg`. The game loads a local copy of the Canvas-capable PixiJS 7.4.3 ES module from `pixi.js-legacy` only when opened. Both MIT notices are included in `panels/web`. No external service or npm setup is needed to play.

### Stormwake

This PixelBay original uses the shared PixiJS renderer and a server-side 6×5 cluster game. Groups of at least four matching tokens connected horizontally or vertically pay 0.40× stake plus 0.35× for each token beyond four. The wave multiplier starts at 1× and increases by one after each win up to 5×. Each spin ends after a miss or 12 waves. A third winning wave on the paid spin awards three free spins, each with a fresh multiplier and no retriggers.

A single ledger entry settles the whole round. **Round details**, player History and admin Activity show each saved wave. The final board can have no matches even after a winning round. All balances use demo credits.

### Nova Zeus

Open the first animated lobby card to play this original 7×5 game with demo credits. Seven copies of a symbol anywhere pay 0.10× stake, plus 0.05× per additional copy. Each drop randomly charges one symbol for a 3× multiplier. All qualifying sets pay, then tumble together, with a maximum of five drops per spin.

Win with six distinct types during the paid spin for four automatic free spins with double payouts. Bonuses cannot retrigger. Turbo changes playback speed only. Round details, History and Activity display each saved grid and its charged symbol. The game uses local artwork and the existing Pixi renderer, without a provider connection.

### Animated scenes

Stormwake’s ship, wind and lighthouse react to the round. A third winning wave brings in the fleet for all three free spins. Cosmic Drift’s astronaut fires its thrusters while the reels spin, then celebrates winning lines traced from the saved coordinates. Both scenes run locally, follow the device’s reduced motion preference and stop when you leave the game. The visuals use the existing server results and never submit additional plays.

## Ember Skies

Select **Ember Skies** and **Preview 30 spins** for an uncharged example with base awards. It creates no wallet entry. Turbo shortens playback. Use **How to play** to inspect the paytable and paths.

- The regular game uses five reels, three rows and 20 lines. Symbols can stack vertically. Wild balloons fill a complete middle reel.
- Buy scatter for 10× stake or light at least three stars to start 10 free spins. Three or more lanterns in the base game start a separate 30-spin festival. Both start on four rows with 30 lines. A purchased feature has no paid opening spin.
- Each free spin has a 50% chance to add a stack of three mystery boxes. Each box draws a credit (46%), Mini (20%), Minor (11%), Major (6%), Grand (2%), +1 row (8%), +1 spin (4%), +2 spins (2%) or +3 spins (1%).
- Extra rows apply from the next spin onward. Five rows have 45 lines and six have 60. Each feature can add up to ten extra spins. An unusable row or spin award converts to a credit, including a row on the last spin unless an earlier box has already extended the feature.
- Jackpot points fill the three squares in each tier. Every third matching point pays that jackpot and resets its meter. Mini pays 2×, Minor 5×, Major 20× and Grand 200× stake. Unfinished sets expire when the feature ends.
- Settlement happens once before playback. Skipping never changes the payout. Admin → Games → Ember Skies controls the long-run target for regular play and the 10× purchase. The engine models extra spins, row growth and the three-point meters, then scales credit and line awards after reserving the expected fixed jackpots. Free spins never incur an extra debit.

The festival host holds a balloon beside the cabinet, or in the canopy on narrow screens. She lifts it for the lantern festival and the separate scatter bonus. Completing a jackpot launches red and gold fireworks. Other spins paying at least twice the stake show their return above her hand with blue fireworks. The displayed multiple is the frame payout divided by the original spin stake, rounded to two decimals. It has no effect on settlement. During regular play the balloon burners flicker and distant fireworks rise over the valley. The bonus and jackpot gestures share a clock with the brighter flames and volleys of fireworks. On phones the show moves into the canopy. Reduced motion keeps the host and sky still.

See `panels/engine/ember.go` for the probability model and `panels/web/ember.js` for playback. The alias remains `pixelbay/ember-skies` so old rounds can still be inspected.
