import {
  emberBoard,
  emberScene,
  emberRules,
  emberLabel,
  emberRewards,
  emberCover,
  mountEmber,
  pots,
} from "./ember.js";
import { relic, relics } from "./nova.js";
import { catalog, tile } from "./catalog.js";
import { symbols } from "./art.js";
const $ = (q) => document.querySelector(q),
  admin = location.pathname.startsWith("/admin");
const main = $("main"),
  dialog = $("dialog");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (v) =>
  (v / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const delta = (v) =>
  `<b class="${v > 0 ? "positive" : v < 0 ? "negative" : ""}">${v > 0 ? "+" : ""}${money(v)}</b>`;
const date = (t) =>
  new Date(t * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const icon = (name, size = 18) =>
  `<svg class="icon" aria-hidden="true" width="${size}" height="${size}"><use href="/icons.svg#${name}"/></svg>`;
const button = (action, label, cls = "soft", attr = "") =>
  `<button type="button" class="${cls}" data-action="${action}" ${attr}>${label}</button>`;
const iconBtn = (act, name, label, cls = "ghost square") =>
  button(act, icon(name), cls, `aria-label="${label}" title="${label}"`);
const empty = (i, t, sub = "") =>
  `<div class="empty">${icon(i, 30)}<b>${t}</b>${sub ? `<span>${sub}</span>` : ""}</div>`;
const names = {
  approve: "Top-up approved",
  decline: "Top-up declined",
  adjust: "Adjustment",
  suspend: "Account suspended",
  restore: "Account restored",
};
let state = {},
  page = admin ? "overview" : "lobby",
  pendingPage = null,
  game = 4,
  stake = 100,
  filter = "plays",
  player = 0,
  rows = [],
  favoritesOnly = false,
  query = "",
  busy = false,
  version = 0,
  toastID;
let favorites = new Set();
function readFavorites() {
  try {
    favorites = new Set(
      JSON.parse(
        localStorage.getItem("favorites-" + (state.me?.id || 0)) || "[]",
      ),
    );
  } catch {
    favorites = new Set();
  }
}
function toast(t) {
  clearTimeout(toastID);
  $("#toast").textContent = t;
  $("#toast").classList.add("show");
  toastID = setTimeout(() => $("#toast").classList.remove("show"), 3700);
}
async function api(action, body = {}) {
  const res = await fetch(admin ? "/api/admin" : "/api/player", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Arcade": "1" },
    body: JSON.stringify({ action, ...body }),
  });
  const d = await res.json();
  if (!res.ok) {
    if (res.status === 401 && action !== "login") {
      dialog.close();
      location.reload();
    }
    throw new Error(d.error || "Request failed.");
  }
  return d;
}
const mutate = (action, body = {}) =>
  api(action, { ...body, nonce: crypto.randomUUID() });
function message(e) {
  const box = dialog.open ? dialog.querySelector(".error") : $(".error");
  if (box) box.textContent = e.message;
  else toast(e.message);
}
function modal(title, body) {
  dialog.innerHTML = `<div class="row"><h2>${title}</h2>${iconBtn("close", "x", "Close")}</div>${body}<div class="error" role="alert"></div>`;
  if (!dialog.open) dialog.showModal();
  dialog.querySelector("input")?.focus();
}
function nav() {
  const me = state.me;
  const tabs = admin
    ? [
        ["overview", "layout-dashboard", "Overview"],
        ["players", "users", "Players"],
        ["settings", "gamepad-2", "Games"],
        ["requests", "receipt-text", "Requests"],
        ["history", "history", "Activity"],
      ]
    : [
        ["lobby", "gamepad-2", "Lobby"],
        ["wallet", "wallet", "Wallet"],
        ["history", "history", "History"],
      ];
  const logo = `<a class="logo" href="${admin ? "/admin" : "/"}"><img src="/logo.svg" alt="">Pixel<span>Bay</span>${admin ? "<small>ADMIN</small>" : ""}</a>`;
  $("header").innerHTML = `<div class="wrap top">${logo}
 ${admin && !me ? "" : `<nav>${tabs.map(([key, i, t]) => button("go:" + key, icon(i) + t + (key === "requests" && state.pending?.length ? `<em>${state.pending.length}</em>` : ""), "tab " + ((page === "play" ? "lobby" : page) === key ? "active" : ""))).join("")}</nav>`}
 <div class="right">${
   me
     ? `${admin ? "" : button("go:wallet", icon("coins") + `<strong id="balance">${money(me.balance)}</strong> <span class="credit">CR</span>`, "funds") + iconBtn("add", "plus", "Add credits", "primary square")}
 ${button("account", `<span class="avatar">${esc(me.name[0].toUpperCase())}</span>${icon("chevron-down", 15)}`, "ghost profile", 'aria-label="Account"')}`
     : admin
       ? '<a href="/">Player lobby</a>'
       : button("login", "Sign in", "ghost") +
         button("register", "Join now", "primary")
 } </div></div>`;
  $("footer").innerHTML =
    `<div class="wrap row"><span>${icon("coins", 16)} Demo credits only · No cash value</span><a href="${admin ? "/" : "/admin"}">${icon(admin ? "gamepad-2" : "shield-check", 16)}${admin ? "Player lobby" : "Admin panel"}</a></div>`;
}
function auth(register) {
  const setup = admin && state.setup;
  const title = setup
    ? "Set up your admin account"
    : admin
      ? "Admin sign in"
      : register
        ? "Join PixelBay"
        : "Welcome back";
  const form = `<p>${setup ? "Create the first and only administrator for this local arcade." : admin ? "Manage credit requests, players and play logs." : register ? "Create a player account to request demo credits and play." : "Sign in to your player account."}</p>
 <form data-form="${register ? "register" : "login"}">
 ${register ? '<label>Display name<input name="name" required maxlength="40" autocomplete="name"></label>' : ""}
 <label>Email<input name="email" type="email" required maxlength="180" autocomplete="email"></label>
 <label>Password<input name="password" type="password" required minlength="8" maxlength="72" autocomplete="${register ? "new" : "current"}-password" placeholder="${register ? "At least 8 characters" : ""}"></label>
 <button class="primary">${register ? (setup ? "Create administrator" : "Create account") : "Sign in"}${icon("arrow-right")}</button></form>
 ${admin ? "" : button(register ? "login" : "register", register ? "Already a player? Sign in" : "New here? Create an account", "link")}`;
  if (admin) {
    main.innerHTML = `<div class="login surface"><div class="scene"></div><section><div class="eyebrow">${icon("shield-check")} ADMIN PANEL</div><h1>${title}</h1>${form}<div class="error" role="alert"></div></section></div>`;
  } else modal(title, form);
}
let all = [],
  engineGames,
  provider = "",
  kind = "",
  limit = 36;
const byKey = new Map();
function lobby() {
  const providers = [...new Set(engineGames.map((g) => g.provider))].sort();
  const choose = (id, label, values, selected) =>
    `<select id="${id}" aria-label="${label}"><option value="">${label}</option>${values.map((v) => `<option ${v === selected ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>`;
  main.innerHTML = `<section class="hero"><div class="feature"><div class="eyebrow">${icon("star", 16)} PIXELBAY ORIGINAL</div>
 <h1>Sunset<br><span>Spins</span></h1>
 ${button("play:4", icon("play", 17) + "Play now", "primary play")}</div></section>
 ${sandboxCard()}
 <div class="row toolbar"><h2>${icon("gamepad-2", 26)} Games <small id="count"></small></h2><div class="controls catalogControls">
 ${choose("provider", "All providers", providers, provider)}
 ${choose("kind", "All types", ["Slots", "Keno"], kind)}
 <label class="search">${icon("search")}<input id="find" type="search" value="${esc(query)}" placeholder="Search games" aria-label="Search games"></label>
 ${button("favorites", icon("heart") + "<span>Favorites</span>", "soft favoriteFilter " + (favoritesOnly ? "on" : ""), `aria-label="Favorites" aria-pressed="${favoritesOnly}"`)}</div></div>
 <section id="cards"></section><div id="paging"></div>`;
  cards();
}
let orbit;
const storm = (g) => g.alias === "pixelbay/stormwake";
const nova = (g) => g.alias === "pixelbay/nova-zeus";
const waves = (g) => storm(g) || nova(g);
const animated = (g) => g.ember || waves(g) || cosmic(g);
const sky = [
  [3, 5, 4, 7, 1],
  [1, 8, 2, 6, 4],
  [6, 3, 1, 9, 2],
  [9, 2, 7, 4, 3],
  [2, 6, 3, 5, 7],
  [5, 4, 8, 2, 6],
  [7, 1, 9, 3, 5],
];
const harbour = [
  [1, 3, 2, 6, 4],
  [6, 2, 5, 4, 1],
  [2, 4, 1, 3, 5],
  [5, 1, 6, 2, 3],
  [3, 6, 4, 5, 2],
  [4, 5, 3, 1, 6],
];
const cosmic = (g) => !g.alias && g.title === "Cosmic Drift";
const cover = (i) =>
  all[i].ember
    ? emberCover
    : nova(all[i])
      ? '<span class="cover novaCover"></span>'
      : storm(all[i])
        ? '<span class="cover harbour"></span>'
        : all[i].alias
          ? tile(all[i].tile)
          : `<span class="cover tile${i}"></span>`;
function lines(g) {
  if (g.keno) return "Keno · Pick 5";
  const format = g.ways
    ? g.ways + " ways"
    : g.lines
      ? g.lines + " payline" + (g.lines === 1 ? "" : "s")
      : "Clusters";
  return g.alias ? g.width + "×" + g.height + " · " + format : format;
}
const favoriteKey = (i) => all[i].alias ?? i;
function cards() {
  const search = (s) => s.toLowerCase().replaceAll("’", "'").trim();
  const matching = all
    .map((g, i) => i)
    .filter((i) => {
      const g = all[i];
      return (
        (!provider || provider === (g.provider || "PixelBay")) &&
        (!kind || kind === (g.keno ? "Keno" : "Slots")) &&
        (!favoritesOnly || favorites.has(favoriteKey(i))) &&
        search(g.title + " " + (g.provider || "PixelBay")).includes(
          search(query),
        )
      );
    });
  // Feature the animated demo without changing any game IDs.
  const ordered = matching
    .filter((i) => all[i].ember)
    .concat(matching.filter((i) => nova(all[i])))
    .concat(matching.filter((i) => storm(all[i])))
    .concat(
      matching.filter((i) => cosmic(all[i])),
      matching.filter((i) => all[i].alias && !all[i].ember && !waves(all[i])),
      matching.filter((i) => !all[i].alias && !cosmic(all[i])),
    );
  $("#count").textContent = ordered.length;
  $("#cards").innerHTML =
    ordered
      .slice(0, limit)
      .map((i) => {
        const g = all[i],
          saved = favorites.has(favoriteKey(i));
        return `<article><button class="game" data-action="play:${i}">${cover(i)}${animated(g) ? '<span class="orbitBadge">Animated</span>' : ""}<strong>${esc(g.title)}</strong><small>${esc(g.provider || "PixelBay")} · ${g.keno ? "Keno" : g.alias ? g.width + "×" + g.height : lines(g)}</small></button>
 ${iconBtn("favorite:" + i, "heart", saved ? "Remove from favorites" : "Add to favorites", "heart " + (saved ? "on" : ""))}</article>`;
      })
      .join("") ||
    empty(
      favoritesOnly ? "heart" : "search",
      favoritesOnly && !favorites.size
        ? "No favorites yet"
        : "No matching games",
      favoritesOnly && !favorites.size
        ? "Use the heart on a game to save it here."
        : "Try another search or change the filters.",
    );
  $("#paging").innerHTML =
    limit < ordered.length
      ? button(
          "nextGames",
          `Show more · ${ordered.length - limit} remaining`,
          "soft more",
        )
      : "";
}
function topUp() {
  if (state.pending.length) return go("wallet");
  modal(
    "Add credits",
    `<p>Submit a demo top-up for admin approval. No money will be charged.</p>
 <form data-form="request"><label>Credits<input type="number" step="0.01" min="1" max="100000" name="amount" required value="100"></label>
 <div class="quick">${[50, 100, 500, 1000].map((n) => button("amount:" + n, n)).join("")}</div>
 <label>Reference (optional)<input name="note" maxlength="100" placeholder="A short note for the admin"></label>
 <button class="primary">Request credits ${icon("arrow-right")}</button></form>`,
  );
}
function wallet() {
  const p = state.pending[0];
  main.innerHTML = `<h1>My wallet</h1><div class="walletHero surface"><div>
 <div class="eyebrow">AVAILABLE BALANCE</div><h1>${money(state.me.balance)} <small>CR</small></h1>
 ${p ? `<div class="notice">${icon("clock-3")} ${money(p.amount)} CR awaiting approval</div>` : button("add", icon("plus") + "Add credits", "primary")}</div></div>
 <div class="row sectionTitle"><h2>Credit requests</h2>${button("go:history", "All activity " + icon("arrow-right"), "ghost")}</div><div id="logs"></div>`;
}
const initial = [
  [2, 5, 4],
  [1, 4, 5],
  [3, 2, 1],
  [4, 3, 2],
  [5, 1, 3],
];
let picks = new Set(),
  lastRound = null,
  viewing = null,
  frameIndex = 0;
function reels(round, g) {
  const hits = new Set();
  for (const w of round?.wins || [])
    for (const [x, y] of w.xy || []) hits.add(x + "," + y);
  const columns =
    round?.grid ||
    (nova(g) ? sky : storm(g) ? harbour : null) ||
    (g.alias
      ? Array.from({ length: g.width }, (_, x) =>
          Array.from(
            { length: g.height },
            (_, y) => 1 + ((2 * x + y) % Math.max(1, g.symbols)),
          ),
        )
      : initial);
  return columns
    .map(
      (col, x) =>
        `<div class="reel">${col
          .map((s, y) => {
            const hit =
              hits.has(x + 1 + "," + (y + 1)) || hits.has(x + 1 + ",0");
            return `<div aria-label="Symbol ${s}" class="symbol ${hit ? "hit" : ""}">${nova(g) ? relic(s) : storm(g) ? `<span class="orbitIcon stormIcon" style="background-position:${(s - 1) * 20}% 0"></span>` : g.alias ? tile((g.tile + 7 * (s + 24)) % 25) : cosmic(g) ? `<span class="orbitIcon" style="background-position:${(s - 1) * 25}% 0"></span>` : symbols[s - 1]}</div>`;
          })
          .join("")}</div>`,
    )
    .join("");
}
function kenoBoard(round, readonly) {
  const chosen = round ? new Set(round.picks) : picks,
    draw = new Set(round?.draw || []);
  return `<div class="numbers">${Array.from({ length: 80 }, (_, i) => {
    const n = i + 1,
      cls =
        "number " +
        (chosen.has(n) ? "chosen " : "") +
        (draw.has(n) ? "drawn" : "");
    return readonly
      ? `<span class="${cls}">${n}</span>`
      : button("pick:" + n, n, cls, `aria-pressed="${chosen.has(n)}"`);
  }).join(
    "",
  )}</div>${readonly ? "" : `<div class="pickTools"><b>${picks.size} / 5 selected</b>${button("quickPick", "Quick pick", "soft compact")}${button("clearPick", "Clear", "ghost compact")}</div>`}`;
}
function board(g, round, readonly = false, index = 0) {
  if (g.ember) return emberBoard(round?.frames?.[index]);
  if (g.keno) return kenoBoard(round, readonly);
  const width = g.width || 5,
    height = g.height || 3;
  const frame = round?.frames?.[index] || round;
  return `<div class="reels" style="grid-template-columns:repeat(${width},1fr);max-width:min(100%,${Math.min(545, Math.round((345 * width) / height))}px)">${reels(frame, g)}</div>`;
}

function setting(i) {
  return (
    state.settings?.find((row) => row.game === String(favoriteKey(i))) ?? {
      rtp: 9500,
      purchases: !all[i].keno,
    }
  );
}
const gameRef = (i) => (all[i].alias ? { alias: all[i].alias } : { game: i });
let selectedGame = 5;
async function gameSettings() {
  main.innerHTML = `<h1>Game settings</h1><div class="surface controlDesk">
 <label>Find a local game<input type="search" id="gameSearch" placeholder="Title or provider"></label>
 <select aria-label="Game" id="gameSelect"></select><div id="editor"></div></div>`;
  const select = $("#gameSelect");
  function options() {
    const term = $("#gameSearch").value.trim().toLowerCase();
    select.innerHTML = all
      .map((g, i) => {
        const label = g.title + " · " + (g.provider || "PixelBay");
        return label.toLowerCase().includes(term)
          ? `<option value="${i}" ${i === selectedGame ? "selected" : ""}>${esc(label)}</option>`
          : "";
      })
      .join("");
    select.disabled = !select.value;
    return edit();
  }
  async function edit() {
    const host = $("#editor");
    if (!select.value) {
      host.textContent = "No matching games.";
      return;
    }
    const i = (selectedGame = Number(select.value)),
      g = all[i],
      cfg = setting(i);
    host.innerHTML = `<form data-form="configure" data-index="${i}">
 <label>Target RTP (%)<input type="number" required name="rtp" min="80" max="99" step=".01" value="${cfg.rtp / 100}"></label>
 ${g.keno ? "" : `<label>Scatter purchases<select name="purchases"><option value="on">Enabled · 10× stake</option><option value="off" ${cfg.purchases ? "" : "selected"}>Disabled</option></select></label>`}
 <small>80–99% · Applies to future plays for all players. Payouts scale against estimated game returns. Actual returns vary.${g.keno ? "" : " Natural scatter awards stay active."}</small>
 ${g.ember ? "<p>Ember Skies uses this target for regular play and the entire 10× scatter purchase, including extra rows and spins. Line and credit awards scale after allowing for fixed jackpots. Preview spins use base values.</p>" : ""}
 <div class="row"><button class="primary">Save settings</button>${button("defaults", "Use defaults")}</div></form><section id="report">Loading activity…</section>`;
    const report = $("#report");
    const { changes, stats: t } = await api("gameReport", gameRef(i));
    report.innerHTML = `<h2>All-time activity</h2><div class="summary"><div><small>Plays</small><b>${t.plays}</b></div><div><small>Actual RTP</small><b>${t.wager ? ((100 * t.paid) / t.wager).toFixed(2) + "%" : "—"}</b></div><div><small>Purchases</small><b>${t.buys}</b></div></div>
 <p>${money(t.wager)} CR wagered · ${money(t.paid)} CR paid · ${t.triggers} scatter triggers</p>
 <h2>Recent changes</h2>${changes.map((c) => `<p>${date(c.created)} · ${esc(c.name)} · ${c.rtp / 100}% RTP${g.keno ? "" : " · Purchases " + (c.purchases ? "on" : "off")}</p>`).join("") || "Using default settings."}`;
  }
  select.onchange = () => edit().catch(message);
  $("#gameSearch").oninput = () => options().catch(message);
  await options();
}
function stars(strip = []) {
  return Array.from(
    { length: 5 },
    (_, i) =>
      `<span class="${strip[i] ? "lit" : ""}">${strip[i] ? "★" : "☆"}</span>`,
  ).join("");
}
async function play() {
  const g = all[game];
  lastRound = null;
  main.innerHTML = `<div class="row">${button("go:lobby", icon("arrow-left") + "Lobby", "ghost")}${g.ember ? button("emberPreview", "Preview 30 spins", "soft compact") : ""}${nova(g) || g.ember ? button("speed", "Turbo off", "soft compact", 'aria-pressed="false"') : ""}${animated(g) ? button("sound", "Sound off", "soft compact", 'hidden aria-pressed="false"') : ""}${button("rules", icon("circle-help") + "How to play", "soft")}</div>
 <div class="machine surface theme${game} ${g.ember ? "ember" : nova(g) ? "cosmos nova" : storm(g) ? "cosmos storm" : cosmic(g) ? "cosmos drift" : ""}"><div class="machineArt">${cover(game)}</div>
 <h1>${esc(g.title)}</h1><div class="eyebrow">${esc(g.provider || "PixelBay")} · ${lines(g)}</div>
 ${g.ember ? emberScene : nova(g) ? `<div class="wave">Match 7 or more anywhere</div><aside id="charge"><div class="focusGem">${relic(3)}</div><strong>Lightning</strong><small>One symbol pays 3× each drop</small><div class="sigils">${"<i></i>".repeat(6)}</div><small>Collect 6 different wins for 4 free spins</small></aside>` : storm(g) ? '<div class="wave">Match 4+ · 3 waves unlock free spins</div>' : ""}<div id="board">${board(g)}</div>
 <div class="scatterBar">${g.keno ? "" : `<div><div id="stars">${stars()}</div><small>3+ stars · 10 free spins</small></div>${button("buy", "", "soft compact")}`}<small id="target"></small></div>
 <div id="result" role="status">${state.me.balance < stake ? "Add credits or select a lower stake." : g.keno ? "Select five numbers or use Quick pick." : "Choose your stake and spin."}</div>
 <div class="playTools"><div><small>Stake · CR</small><div class="stake">${iconBtn("minus", "minus", "Decrease stake", "soft square")}<strong id="stake">${money(stake)}</strong>${iconBtn("plus", "plus", "Increase stake", "soft square")}</div></div>
 ${button("spin", "Spin", "primary spin")}
 <div><small>Balance · CR</small><strong id="gameBalance">${money(state.me.balance)}</strong></div></div>
 </div>`;
  updateStake();
  if (g.ember) {
    orbit = mountEmber($("#board"), money, () => stake);
    $("[data-action=sound]").hidden = false;
  } else if (animated(g)) {
    const host = $("#board");
    const controls = main.querySelectorAll(".machine button:not(:disabled)");
    controls.forEach((b) => (b.disabled = true));
    try {
      const { mount } = await import("./orbit.js");
      orbit = await mount(
        host,
        nova(g) ? sky : storm(g) ? harbour : initial,
        waves(g),
        nova(g),
      );
      if (orbit) $("[data-action=sound]").hidden = false;
    } catch (err) {
      console.warn("Using static reels", err);
    } finally {
      controls.forEach((b) => (b.disabled = false));
    }
  }
}
function updateStake() {
  if (
    all[game].ember &&
    (!$(".emberPots .pot") || $("#stake").textContent !== money(stake))
  )
    pots(all[game], stake, money);
  $("#stake").textContent = money(stake);
  const cfg = setting(game);
  $("#target").textContent = "Target RTP " + cfg.rtp / 100 + "%";
  const buy = $("[data-action=buy]");
  if (buy) {
    buy.hidden = !cfg.purchases;
    buy.textContent = "Buy scatter · " + money(10 * stake) + " CR";
  }
  $("[data-action=minus]").disabled = stake === state.stakes[0];
  $("[data-action=plus]").disabled = stake === state.stakes.at(-1);
  const spin = $("[data-action=spin]");
  spin.innerHTML =
    state.me.balance < stake
      ? icon("plus") + "Add credits"
      : icon("refresh-cw", 23) + (all[game].keno ? "Draw" : "Spin");
}
function engineRules(g) {
  if (g.ember) return modal(esc(g.title), emberRules(g));
  if (nova(g))
    return modal(
      "Nova Zeus",
      `<div class="novaSet">${relics.map((_, i) => relic(i + 1)).join("")}</div><p>Match seven or more of one symbol anywhere. Seven pay 0.10× your stake. Each extra copy adds 0.05×. All winning sets pay together, then disappear. A spin stops after a miss or five drops.</p><p>Each drop charges one random symbol. Its set pays triple. Collect six different winning symbols during the paid spin to unlock four free spins. All free spin payouts double, including charged sets (6× total). Free spins cannot retrigger.</p><p>Each round costs one stake. Turbo speeds up the animation only.</p>`,
    );
  if (storm(g))
    return modal(
      "Stormwake",
      `<p>Connect at least four identical tokens horizontally or vertically. Each group of four pays 0.40× your stake, plus 0.35× per extra token.</p><p>Winning groups disappear together. New tokens drop in. Each winning wave increases the next multiplier by one, up to 5×. Each spin ends on a miss or after 12 waves.</p><p>Three winning waves on the paid spin unlock three free spins. Each starts at 1× and cannot retrigger the bonus. One stake covers the entire round.</p>`,
    );
  const info = g.keno
    ? "Select five different numbers. The engine draws 20 of 80 numbers. Gold outlines mark drawn numbers and green tiles mark matches. Payouts follow the selected game’s Keno table."
    : "Your stake covers the entire grid at the default line or ways setting. Matching symbols are evaluated using this game’s own rules. Outlines show winning positions when the engine supplies them. The artwork is shared across games.";
  const features = [
    g.cascade ? "Cascades" : "",
    g.free ? "Free spins" : "",
    g.jackpot ? "Demo jackpot" : "",
  ].filter(Boolean);
  modal(
    esc(g.title),
    `<div class="eyebrow">${esc(g.provider)} · ${lines(g)}</div><p>${info}</p>${features.length ? `<b>${features.join(" · ")}</b>` : ""}
 <p>One paid play includes all automatic bonus steps. Use Round details or History to review the result. The net change equals the payout minus your stake.</p>`,
  );
}
function viewEngine(g, round, stakeValue, title) {
  const n = round.frames?.length || 1,
    frame = round.frames?.[frameIndex];
  const amounts = frame?.wins
    .map((w) => {
      const label =
        g.ember && w.fs
          ? "Lantern Festival"
          : g.ember && w.bid
            ? frame.flight
              ? "Balloon values"
              : "Prize coin"
            : nova(g)
              ? relics[w.sym - 1] + " ×" + w.mp
              : storm(g)
                ? "Group ×" + w.mp
                : w.jid
                  ? "Jackpot"
                  : w.bid
                    ? "Bonus"
                    : w.li
                      ? "Line " + w.li
                      : "Combination";
      return (
        label +
        (w.num ? " · " + w.num + " symbols" : "") +
        (w.fs ? " · " + w.fs + " free spins" : "") +
        " · " +
        money(Math.round(100 * ((w.pay || 0) * (w.mp || 0) + (w.jr || 0)))) +
        " CR"
      );
    })
    .join("<br>");
  const notes = [g.ember && frame?.spinTotal && emberRewards(frame), amounts]
    .filter(Boolean)
    .join("<br>");
  modal(
    esc(g.title),
    `<p>${title} · ${esc(g.provider)}${g.ember ? " · " + emberLabel(frame) : ""}${waves(g) ? ` · ${frame.freeSpin ? "Free spin " + frame.freeSpin : "Opening spin"} · Wave ${frame.wave}` : ""}</p>
 ${nova(g) ? `<p>Charged · ${relics[frame.charged - 1]}</p>` : ""}${board(g, round, true, frameIndex)}
 ${n > 1 ? `<div class="steps">${button("backFrame", "←", "soft square", 'aria-label="Previous step"')}<span>Step ${frameIndex + 1} of ${n} · ${money(frame.paid)} CR</span>${button("nextFrame", "→", "soft square", 'aria-label="Next step"')}</div>` : ""}
 <p>${g.keno ? (round.hits || 0) + " of 5 matched" : notes || (g.ember ? "No payout on this step" : "No winning combinations")}</p>
 <div class="summary"><div><small>Stake</small><b>${money(stakeValue)}</b></div><div><small>Total payout</small><b>${money(round.paid)}</b></div><div><small>Net</small>${delta(round.paid - stakeValue)}</div></div>`,
  );
  if (n > 1) {
    dialog.querySelector("[data-action=backFrame]").disabled = frameIndex === 0;
    dialog.querySelector("[data-action=nextFrame]").disabled =
      frameIndex === n - 1;
  }
}
function rules() {
  baseRules();
  const cfg = setting(game);
  dialog.querySelector(".error").insertAdjacentHTML(
    "beforebegin",
    `<h3>Target RTP · ${cfg.rtp / 100}%</h3>
 <p>Listed awards are base values. Payouts scale to the long-run target and round to cents. Individual results vary.</p>
 ${
   all[game].keno
     ? ""
     : all[game].ember
       ? `<p>Three or more stars (0.856% of regular spins) award 10 free spins. ${cfg.purchases ? "Buy the same bonus for 10× your stake." : "Purchases are off."} Each feature keeps its own rows and jackpot points. Bonus spins cannot trigger more stars or lanterns.</p>`
       : `<p>Each star on the separate strip has a 10% chance to light. Three or more (0.856% of paid spins) add 10 rounds at your stake. Each includes the game’s own features. No additional stars are drawn in these rounds.</p>
 <p>Regular awards use 91.44% of the bonus pay scale to fund the stars. ${cfg.purchases ? "Buy the same 10 rounds for 10× your stake, without a regular spin." : "Purchases are off."}</p>`
 }`,
  );
}
function baseRules() {
  const g = all[game];
  if (g.alias) return engineRules(g);
  modal(
    g.title,
    `<p>Match at least three identical symbols from the left on a highlighted path. All ${lines(g)} are included in one stake. Only the longest match on each path pays.</p>
 <div class="paths">${state.paths
   .slice(0, g.lines)
   .map(
     (line) =>
       `<div>${Array.from({ length: 15 }, (_, j) => `<i class="${line[j % 5] === Math.floor(j / 5) + 1 ? "yes" : ""}"></i>`).join("")}</div>`,
   )
   .join("")}</div>
 <div class="summary">${g.pay.map((n, i) => `<div><small>${i + 3} matches</small><b>${n / 100}×</b></div>`).join("")}</div>
 <p>These base multipliers are adjusted by the game’s RTP setting and scatter allocation. Your balance changes by total payout minus the amount charged.</p>`,
  );
}
async function spin(buy = false) {
  const cost = stake * (buy ? 10 : 1);
  if (state.me.balance < cost) return topUp();
  const g = all[game];
  if (g.keno && picks.size !== 5) {
    $("#result").textContent = "Select five numbers or use Quick pick.";
    return;
  }
  const grid = $("#board");
  grid.closest(".machine").classList.remove("won");
  grid.classList.add("rolling");
  const controls = main.querySelectorAll(".machine button:not(:disabled)");
  controls.forEach((b) => (b.disabled = true));
  $("#result").textContent = g.keno ? "Drawing…" : "Spinning…";
  const params = g.alias
    ? { alias: g.alias, amount: stake, picks: g.keno ? [...picks] : [] }
    : { game, amount: stake };
  try {
    const [r] = await Promise.all([
      mutate("spin", { ...params, buy, rtp: setting(game).rtp }),
      new Promise((resolve) => setTimeout(resolve, orbit ? 0 : 550)),
    ]);
    state.me.balance = r.balance;
    const result = r.round;
    lastRound = { g, round: result, stakeValue: cost };
    if (!g.keno) $("#stars").innerHTML = stars(result.scatter);
    const label = $("#result");
    // The saved round has a result per scatter spin for History. Play all
    // frames together so row growth and the jackpot meters carry forward.
    const series = Boolean(
      g.ember && result.bonus?.[0]?.frames?.[0]?.spinTotal,
    );
    const rounds = series
      ? [
          ...(buy ? [] : [{ ...result, paid: result.basePaid }]),
          {
            frames: result.bonus.map((b) => b.frames[0]),
            paid: result.paid - result.basePaid,
          },
        ]
      : splitRounds(result);
    let subtotal = 0,
      skip = false;
    const buyButton = $("[data-action=buy]");
    if (result.bonus || (g.ember && result.frames?.length > 1)) {
      buyButton.hidden = true;
      const skipBtn = document.createElement("button");
      skipBtn.className = "soft compact";
      skipBtn.textContent = "Skip animation";
      skipBtn.onclick = () => {
        skip = true;
        skipBtn.disabled = true;
      };
      buyButton.after(skipBtn);
      skipBtn.id = "skipBonus";
    }
    for (const [i, round] of rounds.entries()) {
      const free = i + (buy ? 1 : 0);
      const prefix = free
        ? series
          ? "Scatter · "
          : `Scatter · ${free}/10 · `
        : result.bonus
          ? "Scatter won · 10 free spins · "
          : "";
      const show = (paid) => {
        label.textContent = prefix + money(subtotal + paid) + " CR";
      };
      show(0);
      if (!skip || i === rounds.length - 1) {
        if (orbit) {
          try {
            if (g.ember && free === 1 && result.bonus && !skip) orbit.scatter();
            await orbit.animate(
              round,
              show,
              skip ? 100 : free && !series ? 3 : 1,
              () => skip,
            );
          } catch (e) {
            console.warn("Using static reels", e);
            orbit.destroy();
            orbit = null;
            $("[data-action=sound]").hidden = true;
          }
        }
        if (!orbit) {
          grid.classList.remove("rolling");
          grid.innerHTML = board(
            g,
            round,
            false,
            waves(g) || g.ember ? round.frames.length - 1 : 0,
          );
          if (waves(g))
            $(".wave").textContent = "Review waves in Round details";
          show(round.paid);
          if (result.bonus && !skip)
            await new Promise((resolve) => setTimeout(resolve, 530));
        }
      }
      subtotal += round.paid;
    }
    if (animated(g))
      grid.closest(".machine").classList.toggle("won", r.round.paid > 0);
    $("#balance").textContent = $("#gameBalance").textContent = money(
      r.balance,
    );
    const steps = r.round.frames?.length || 1;
    const topTier = g.ember
      ? Math.max(
          ...rounds.flatMap((x) =>
            x.frames.map(
              (f) =>
                f.flight?.tier || Math.max(0, ...f.wins.map((w) => w.jid || 0)),
            ),
          ),
        )
      : 0;
    $("#result").innerHTML =
      `${topTier ? ["", "Mini", "Minor", "Major", "Grand"][topTier] + " jackpot · " : ""}${result.bonus ? (buy ? "Bought" : "Won") + " 10 spins" + (series && result.bonus.length > 10 ? " + " + (result.bonus.length - 10) + " extra" : "") + " · " : g.keno ? (r.round.hits || 0) + (r.round.hits === 1 ? " match · " : " matches · ") : steps > 1 ? steps + " steps · " : ""}Paid ${money(r.round.paid)} CR · Net ${delta(r.round.paid - cost)} CR${button("showRound", "Round details", "link compact")}`;
  } catch (e) {
    $("#result").textContent = e.message;
    setTimeout(() => sync().catch(() => {}), 0);
  } finally {
    $("#skipBonus")?.remove();
    updateStake();
    grid.classList.remove("rolling");
    controls.forEach((b) => (b.disabled = false));
  }
}
const userCell = (u) =>
  `<strong>${esc(u.name)}</strong><small>${esc(u.email)}</small>`;
const status = (s) => `<span class="badge ${s}">${s}</span>`;
const table = (titles, body) => {
  let col = 0;
  const labelled = body.replace(
    /<td>/g,
    () => `<td data-label="${titles[col++ % titles.length]}">`,
  );
  return `<div class="surface scroll"><table><thead><tr>${titles.map((t) => `<th>${t}</th>`).join("")}</tr></thead><tbody>${labelled}</tbody></table></div>`;
};
const pendingRow = (p) =>
  `<tr><td>${userCell(p)}</td><td>${money(p.amount)} CR</td><td>${esc(p.reference) || "—"}</td><td>${date(p.created)}</td><td>${button("review:" + p.id, "Review " + icon("chevron-right", 16), "soft compact")}</td></tr>`;
function sandboxCard() {
  const checked = state.demoExpires;
  if (!admin && (!state.me || !state.demoCount)) return "";
  const info = checked
    ? `${state.demoCount} eligible demos · refresh by ${new Date(checked).toLocaleTimeString()}`
    : "Hub88 staging · Operator access required";
  return `<section class="surface demoCard row"><div><strong>${icon("gamepad-2", 20)} Pragmatic Play sandbox</strong><small>${info}</small></div>
 <div class="controls">${admin ? button("sandbox", "Sandbox setup", "soft compact") : ""}${state.demoCount ? button("demos", "Browse demos", "primary compact") : ""}</div></section>`;
}
const hubRecipient = "sales@hub88.io";
const hubSubject = "Pragmatic Play staging access";
function hubMailLink(body) {
  return `mailto:${hubRecipient}?subject=${encodeURIComponent(hubSubject)}&body=${encodeURIComponent(body)}`;
}
async function copyDraft() {
  const body = $("#draftBody");
  const status = $("#copyStatus");
  try {
    await navigator.clipboard.writeText(body.value);
    status.textContent = "Message copied. Paste it into your email.";
  } catch {
    body.focus();
    body.select();
    status.textContent =
      "Message selected. Use Copy on your device or press ⌘C or Ctrl+C.";
  }
}
function sandbox() {
  const draft =
    "Hello Hub88 team,\n\nI am testing a local Go application called PixelBay. Could you confirm eligibility for staging access with Pragmatic Play demo titles? Please share your onboarding requirements, supported markets, any fees, and whether demo launches can use a localhost return URL. I am requesting test access only.\n\nThank you.";
  modal(
    "Hub88 sandbox",
    `<div class="eyebrow">PRAGMATIC PLAY · DEMO ONLY</div>
 <p>${state.demoExpires ? "Staging catalog received. Disconnect to remove access to new launches." : "Hub88 must approve your staging operator and register your public key before you can load games."}</p>
 <div class="stack">
 ${button("accessDraft", "Draft an access request " + icon("chevron-right", 16), "soft", 'aria-expanded="false" aria-controls="accessDraft"')}
 <div id="accessDraft" hidden>
 <div class="stack">
 <div>To <strong>${hubRecipient}</strong><br>Subject <strong>${hubSubject}</strong></div>
 <label>Message<textarea id="draftBody" rows="9">${esc(draft)}</textarea></label>
 <div class="controls">${button("copyDraft", "Copy message", "primary compact")}
 <a class="hubMail" href="${esc(hubMailLink(draft))}">Open mail app ${icon("arrow-right", 16)}</a></div>
 <small id="copyStatus" role="status">Review and send this request from your email account.</small>
 </div>
 </div>
 ${button("checkSigning", "Check local key", "soft")}<div id="signing" aria-live="polite"></div>
 </div>
 <form data-form="sandbox">
 <label>Hub88 staging operator ID<input type="number" name="operator" required min="1" step="1" placeholder="Issued by Hub88"></label>
 <label>Test location<input name="country" pattern="[a-zA-Z]{2}" required maxlength="2" placeholder="Actual two-letter country code"></label>
 <small>Connecting sends a signed catalog request to Hub88. Eligible demo games become available to signed-in local players for 15 minutes. No PixelBay wallet data is sent.</small>
 <button class="primary">Connect to staging</button>
 ${state.demoExpires ? button("disconnect", "Disconnect staging", "soft") : ""}
 </form>`,
  );
}
const mobileDemo = () => matchMedia("(max-width: 760px)").matches;
let demos = [];
async function demoBrowser() {
  const result = await api("demoList", { mobile: mobileDemo() });
  demos = result.games;
  modal(
    "Pragmatic Play demos",
    `<p>Hub88 staging · Test play only. Launching opens an external game with its own demo balance. PixelBay credits and history stay separate.</p>
 <label>Choose a demo<select id="demoSelect">${demos.map((g, i) => `<option value="${i}">${esc(g.name)}</option>`).join("")}</select></label>
 ${demos.length ? button("demoLaunch", "Launch demo", "primary wide more") : "<p>No eligible demos for this device.</p>"}`,
  );
}
async function launchDemo() {
  const chosen = demos[Number($("#demoSelect").value)];
  const result = await api("demoLaunch", {
    mobile: mobileDemo(),
    code: chosen.code,
  });
  const url = new URL(result.url);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Invalid launch link.");
  if (!dialog.open) return;
  modal(
    "Demo link ready",
    `<p>${esc(chosen.name)} opens on ${esc(url.hostname)}. This link may expire.</p><a class="hubMail" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">Open external demo ${icon("arrow-right")}</a>`,
  );
}

function overview() {
  const list = state.players;
  const metrics = [
    ["users", "Players", list.length],
    ["clock-3", "Pending requests", state.pending.length],
    ["wallet", "Total credits", money(list.reduce((n, p) => n + p.balance, 0))],
    ["gamepad-2", "Spins", list.reduce((n, p) => n + p.plays, 0)],
  ];
  main.innerHTML = `<div class="row"><h1>Overview</h1>${iconBtn("refresh", "refresh-cw", "Refresh", "soft square")}</div>
 <div class="metrics">${metrics.map(([i, label, n]) => `<div class="surface"><small>${icon(i)}${label}</small><strong>${n}</strong></div>`).join("")}</div>
 ${sandboxCard()}
 <div class="row sectionTitle"><h2>Awaiting review</h2>${button("go:requests", "All requests " + icon("arrow-right"), "ghost")}</div>
 ${state.pending.length ? table(["Player", "Amount", "Reference", "Requested", ""], state.pending.map(pendingRow).join("")) : empty("circle-check", "All caught up", "New credit requests will appear here.")}
 <div class="row sectionTitle"><h2>Recent plays</h2>${button("go:history", "View activity " + icon("arrow-right"), "ghost")}</div><div id="logs"></div>`;
}
function playerList() {
  main.innerHTML = `<div class="row sectionTitle"><h1>Players</h1><label class="search">${icon("search")}<input type="search" id="playerQuery" placeholder="Find name or email" aria-label="Search players"></label></div><div id="players"></div>`;
  fillPlayers();
}
function fillPlayers() {
  const q = $("#playerQuery").value.trim().toLowerCase();
  const list = state.players.filter((u) =>
    (u.name + " " + u.email).toLowerCase().includes(q),
  );
  $("#players").innerHTML = list.length
    ? table(
        ["Player", "Status", "Balance", "Spins", "Net play", ""],
        list
          .map(
            (u) =>
              `<tr><td>${userCell(u)}</td><td>${status(u.blocked ? "suspended" : "active")}</td><td>${money(u.balance)}</td><td>${u.plays}</td><td>${delta(u.net)}</td><td>${button("manage:" + u.id, "Manage", "soft compact")}</td></tr>`,
          )
          .join(""),
      )
    : empty(
        "users",
        q ? "No matching players" : "No players yet",
        "Players appear here after they register.",
      );
}
function manage(id) {
  const u = state.players.find((u) => u.id === id);
  modal(
    "Manage player",
    `<p>${userCell(u)}</p><div class="summary"><div><small>Balance</small><b>${money(u.balance)}</b></div><div><small>Spins</small><b>${u.plays}</b></div><div><small>Status</small>${status(u.blocked ? "suspended" : "active")}</div></div>
 <p>Joined ${date(u.created)}</p>
 <div class="stack">${button("logs:" + id, icon("history") + "View activity")}
 ${u.blocked ? "" : button("adjust:" + id, icon("coins") + "Adjust balance")}
 ${button((u.blocked ? "restore:" : "suspend:") + id, u.blocked ? "Restore access" : "Suspend player", u.blocked ? "primary" : "danger")}</div>`,
  );
}
function accountChange(key, id) {
  const u = state.players.find((u) => u.id === id);
  const adjust = key === "adjust",
    suspend = key === "suspend";
  const title = adjust
    ? "Adjust balance"
    : suspend
      ? "Suspend player"
      : "Restore player";
  modal(
    title,
    `<p>${userCell(u)}</p><p>${adjust ? "Available balance is " + money(u.balance) + " CR. Enter a negative amount to deduct credits." : suspend ? "This signs the player out and blocks play and top-ups. Their balance and records will be kept." : "This player will be able to sign in and use their credits again."}</p>
 <form data-form="${key}" data-id="${id}">${adjust ? '<label>Adjustment in credits<input name="amount" type="number" min="-100000" max="100000" step="0.01" required></label>' : ""}
 <label>Reason ${adjust ? "" : "(optional)"}<input name="note" maxlength="100" ${adjust ? "required" : ""}></label><button class="${suspend ? "danger" : "primary"}">${title}</button></form>`,
  );
}
function review(id) {
  const p = state.pending.find((r) => r.id === id);
  if (!p) return go(page);
  modal(
    "Review request #" + id,
    `<p>${userCell(p)}</p><h1>${money(p.amount)} CR</h1>
 <p>${date(p.created)}<br>Reference · ${esc(p.reference) || "None"}</p>
 <p>${p.blocked ? "This player is suspended. Restore access before approval." : "Approval adds these demo credits immediately. Declining leaves the balance unchanged."}</p>
 <form data-form="decision" data-id="${id}"><label>Note to player (optional)<input name="note" maxlength="100"></label>
 <div class="quick"><button value="decline" class="danger">${icon("x")}Decline</button><button class="primary" value="approve" ${p.blocked ? "disabled" : ""}>${icon("check")}Approve</button></div></form>`,
  );
}
function history() {
  main.innerHTML = `<div class="row sectionTitle"><h1>${page === "requests" ? "Credit requests" : admin ? "Activity" : "My history"}</h1>
 ${admin ? `<select id="whichPlayer" aria-label="Filter by player"><option value="0">All players</option>${state.players.map((p) => `<option value="${p.id}" ${p.id === player ? "selected" : ""}>${esc(p.name)} · ${esc(p.email)}</option>`).join("")}</select>` : iconBtn("refresh", "refresh-cw", "Refresh", "soft square")}</div>
 ${
   page === "requests"
     ? ""
     : `<div class="controls sectionTitle">${[
         ["plays", "Play logs"],
         ["wallet", "Account activity"],
         ["all", "All"],
       ]
         .map(([key, label]) =>
           button(
             "filter:" + key,
             label,
             "soft compact " + (filter === key ? "selected" : ""),
           ),
         )
         .join("")}</div>`
 }
 <div id="logs"></div>`;
}
async function logs(append = false) {
  const old = version;
  const result = await api("history", {
    player,
    filter,
    before: append ? rows.at(-1).id : 0,
  });
  if (old !== version) return;
  rows = append ? rows.concat(result.rows) : result.rows;
  let html;
  if (filter === "requests") {
    const heads = [
      "Request",
      ...(admin ? ["Player"] : []),
      "Amount",
      "Reference",
      "Status",
      "Review",
    ];
    html = table(
      heads,
      rows
        .map(
          (r) =>
            `<tr><td>#${r.id}<small>${date(r.created)}</small></td>${admin ? `<td>${userCell(r)}</td>` : ""}<td>${money(r.amount)} CR</td><td>${esc(r.reference) || "—"}</td><td>${status(r.status)}</td><td>${r.decided ? `${esc(r.note)}<small>${date(r.decided)}</small>` : admin ? button("review:" + r.id, "Review", "primary compact") : "Awaiting review"}</td></tr>`,
        )
        .join(""),
    );
  } else {
    const heads = [
      "Activity",
      ...(admin ? ["Player"] : []),
      "Stake",
      "Payout",
      "Net",
      "Balance",
      "",
    ];
    html = table(
      heads,
      rows
        .slice(0, page === "overview" ? 5 : undefined)
        .map((r) => {
          const played = r.game !== null;
          const req = !played && r.detail ? JSON.parse(r.detail) : null;
          const name = played
            ? esc(byKey.get(r.game)?.title || r.game)
            : names[r.kind] + (req ? " #" + req.request : "");
          return `<tr><td><b>${name}</b><small>${date(r.created)}</small>${r.note ? `<small>${esc(r.note)}</small>` : ""}</td>
 ${admin ? `<td>${esc(r.name)} <small>ID ${r.uid}</small></td>` : ""}<td>${played ? money(r.stake) : "—"}</td><td>${played ? money(r.payout) : "—"}</td><td>${delta(r.delta)}</td><td>${money(r.balance)}</td><td>${played ? iconBtn("detail:" + r.id, "chevron-right", "View spin " + r.id) : ""}</td></tr>`;
        })
        .join(""),
    );
  }
  $("#logs").innerHTML = rows.length
    ? html +
      (result.more && page !== "overview"
        ? button("more", "Load more", "soft more")
        : "")
    : empty(
        "history",
        filter === "requests" ? "No requests yet" : "No activity yet",
        admin
          ? "Records will appear here."
          : filter === "requests"
            ? "Request credits above to get started."
            : "Your completed actions will appear here.",
      );
}
function splitRounds(r) {
  return [
    ...(r.buy ? [] : [{ ...r, paid: r.basePaid ?? r.paid }]),
    ...(r.bonus || []),
  ];
}
function reviewPlay(
  { g, round: r, stakeValue: cost },
  title,
  index = 0,
  step = 0,
) {
  const rounds = splitRounds(r),
    round = rounds[index];
  frameIndex = step;
  if (g.alias) viewEngine(g, round, rounds.length > 1 ? 0 : cost, title);
  else
    modal(
      esc(g.title),
      `<p>${title}</p><div class="reels mini">${reels(round, g)}</div><p>${round.wins.map((w) => "Line " + w.li + " · " + w.num + " matches · " + money(Math.round(w.pay * 100)) + " CR").join("<br>") || "No matching lines"}</p>`,
    );
  viewing = { g, round: r, stakeValue: cost, title, index };
  if (r.bonus || !g.alias) {
    dialog.querySelector(".summary")?.remove();
    dialog
      .querySelector(".error")
      .insertAdjacentHTML(
        "beforebegin",
        `<div class="summary"><div><small>Charged</small><b>${money(cost)}</b></div><div><small>Total payout</small><b>${money(r.paid)}</b></div><div><small>Net</small>${delta(r.paid - cost)}</div></div>`,
      );
  }
  if (r.rtp)
    dialog
      .querySelector(".row")
      .insertAdjacentHTML(
        "afterend",
        `<p>${r.buy ? "Scatter purchase" : r.scatter ? r.scatter.filter(Boolean).length + " stars" : "Draw"} · ${money(r.bet)} CR stake · ${r.rtp / 100}% target</p>${r.bonus ? `<select aria-label="Round" id="roundChoice">${rounds.map((x, i) => `<option value="${i}" ${i === index ? "selected" : ""}>${i || r.buy ? "Bonus spin " + (i + Number(r.buy)) : "Base spin"} · ${money(x.paid)} CR</option>`).join("")}</select>` : ""}`,
      );
  if ($("#roundChoice"))
    $("#roundChoice").onchange = (e) =>
      reviewPlay(viewing, title, Number(e.target.value));
}
function detail(id) {
  const row = rows.find((r) => r.id === id),
    g = byKey.get(row.game);
  if (!g) return toast("This game is missing from the current build.");
  reviewPlay(
    { g, round: JSON.parse(row.detail), stakeValue: row.stake },
    `Play #${id} · ${esc(row.name)} · ${date(row.created)} · ${money(row.balance)} CR after play`,
  );
}
async function render() {
  ++version;
  nav();
  if (admin && !state.me) return auth(state.setup);
  const renderer = {
    lobby,
    play,
    wallet,
    history,
    requests: history,
    overview,
    players: playerList,
    settings: gameSettings,
  };
  orbit?.destroy();
  orbit = null;
  await renderer[page]();
  if ($("#logs")) await logs();
}
async function go(key, keep = false) {
  dialog.close();
  if (!admin && !state.me && key !== "lobby") {
    pendingPage = key;
    return auth(false);
  }
  if (!keep) {
    player = 0;
    filter = ["requests", "wallet"].includes(key) ? "requests" : "plays";
  }
  page = key;
  await render();
  if (!keep) {
    if (page === "play" && all[game].ember)
      main.scrollIntoView({ block: "start" });
    else window.scrollTo(0, 0);
  }
}
async function reload() {
  state = await api("state");
  engineGames ??= await catalog();
  all = [...state.games, ...engineGames];
  all.forEach((g, i) => byKey.set(favoriteKey(i), g));
  readFavorites();
  if (!state.me) {
    page = admin ? "overview" : "lobby";
    player = 0;
    filter = "plays";
    rows = [];
    query = "";
    favoritesOnly = false;
  }
  await go(page, true);
}
async function sync() {
  if (busy || dialog.open || document.hidden || !state.me) return;
  const old = version,
    d = await api("state");
  if (old !== version || busy || dialog.open) return;
  if (!d.me || d.me.id !== state.me.id) return reload();
  if (JSON.stringify(d) === JSON.stringify(state)) return;
  state = d;
  nav();
  if (page === "play") {
    $("#gameBalance").textContent = money(d.me.balance);
    updateStake();
    $("#result").textContent = "Balance updated.";
  } else if (page === "lobby") lobby();
  else if (page === "settings") return;
  else if (page === "players") fillPlayers();
  else if (!["lobby"].includes(page) && rows.length <= 50) await render();
}
async function click(action) {
  const [key, value] = action.split(":"),
    id = Number(value);
  switch (key) {
    case "sandbox":
      return sandbox();
    case "accessDraft": {
      const draft = $("#accessDraft");
      draft.hidden = !draft.hidden;
      $("[data-action=accessDraft]").setAttribute(
        "aria-expanded",
        String(!draft.hidden),
      );
      if (!draft.hidden) draft.scrollIntoView({ block: "nearest" });
      return;
    }
    case "copyDraft":
      return copyDraft();
    case "demos":
      return demoBrowser();
    case "demoLaunch":
      return launchDemo();
    case "checkSigning": {
      const r = await api("demoCheck");
      if ($("#signing"))
        $("#signing").innerHTML =
          `<small class="positive">Local signing passed. Provider access is still separate.</small><details><summary>View public key</summary><textarea readonly aria-label="Hub88 staging public key">${esc(r.publicKey)}</textarea></details>`;
      return;
    }
    case "disconnect":
      await api("demoDisconnect");
      await reload();
      return toast("Staging disconnected");
    case "go":
      return go(value);
    case "login":
    case "register":
      return auth(key === "register");
    case "close":
      pendingPage = null;
      return dialog.close();
    case "logout":
      await api("logout");
      pendingPage = null;
      return reload();
    case "account":
      return modal(
        "Your account",
        `<p>${userCell(state.me)}</p>${button("logout", icon("log-out") + "Sign out", "soft wide")}`,
      );
    case "favorite":
      const k = favoriteKey(id);
      favorites.has(k) ? favorites.delete(k) : favorites.add(k);
      localStorage.setItem(
        "favorites-" + (state.me?.id || 0),
        JSON.stringify([...favorites]),
      );
      return cards();
    case "favorites":
      favoritesOnly = !favoritesOnly;
      return lobby();
    case "nextGames":
      limit += 36;
      return cards();
    case "defaults":
      $("[name=rtp]").value = 95;
      if ($("[name=purchases]")) $("[name=purchases]").value = "on";
      return;
    case "buy":
      return modal(
        "Buy scatter?",
        `<p>${esc(all[game].title)} · 10 bonus spins at ${money(stake)} CR each. No extra spin charge. Payouts can be zero.${all[game].ember ? "</p><p>Start on four rows with 30 lines. Mystery boxes can add rows or +1, +2 or +3 free spins. Collect three points in the same jackpot meter to win." : ""}</p><h3>Cost · ${money(stake * 10)} CR</h3><p>Balance · ${money(state.me.balance)} CR</p>${state.me.balance >= 10 * stake ? button("confirmBuy", "Confirm purchase", "primary") : "Insufficient credits."} ${button("close", "Cancel")}`,
      );
    case "confirmBuy":
      dialog.close();
      return spin(true);
    case "showRound":
      return reviewPlay(lastRound, "Last round");
    case "backFrame":
    case "nextFrame":
      return reviewPlay(
        viewing,
        viewing.title,
        viewing.index,
        frameIndex + (key === "backFrame" ? -1 : 1),
      );
    case "pick":
    case "quickPick":
    case "clearPick":
      if (key === "clearPick") picks.clear();
      if (key === "quickPick") {
        picks.clear();
        while (picks.size < 5) picks.add(Math.floor(Math.random() * 80) + 1);
      }
      if (key === "pick") {
        if (picks.has(id)) picks.delete(id);
        else if (picks.size < 5) picks.add(id);
        else return toast("Deselect a number first.");
      }
      $("#board").innerHTML = board(all[game]);
      $("#result").textContent =
        picks.size === 5 ? "Ready to draw." : "Select five numbers.";
      return;
    case "speed": {
      const on = $(".machine").classList.toggle("turbo");
      const speed = $("[data-action=speed]");
      speed.setAttribute("aria-pressed", String(on));
      speed.textContent = on ? "Turbo on" : "Turbo off";
      return;
    }
    case "sound": {
      const on = await orbit.toggle();
      const control = $("[data-action=sound]");
      control.textContent = on ? "Sound on" : "Sound off";
      control.setAttribute("aria-pressed", String(on));
      return;
    }
    case "play":
      picks.clear();
      game = id;
      stake = 100;
      return go("play");
    case "add":
      return topUp();
    case "amount":
      return (dialog.querySelector("[name=amount]").value = id);
    case "plus":
    case "minus":
      stake =
        state.stakes[state.stakes.indexOf(stake) + (key === "plus" ? 1 : -1)];
      $("#result").textContent =
        state.me.balance < stake
          ? "Add credits or select a lower stake."
          : all[game].keno
            ? "Select five numbers."
            : "Ready to spin.";
      return updateStake();
    case "emberPreview": {
      const panel = $(".machine.ember");
      if (!panel || !orbit) return;
      const controls = main.querySelectorAll("button:not(:disabled)");
      controls.forEach((b) => (b.disabled = true));
      panel.classList.add("previewing");
      try {
        const { round } = await api("emberPreview", { amount: stake });
        await orbit.animate(
          round,
          (paid) =>
            ($("#result").textContent =
              "Preview · " + money(paid) + " CR example"),
          1.25,
        );
        $("#result").textContent = "Preview complete · Balance unchanged";
      } finally {
        controls.forEach((b) => (b.disabled = false));
        panel.classList.remove("previewing");
      }
      return;
    }
    case "spin":
      return spin();
    case "rules":
      return rules();
    case "review":
      return review(id);
    case "manage":
      return manage(id);
    case "suspend":
    case "restore":
    case "adjust":
      return accountChange(key, id);
    case "logs":
      player = id;
      filter = "all";
      return go("history", true);
    case "filter":
      filter = value;
      return render();
    case "detail":
      return detail(id);
    case "more":
      return logs(true);
    case "refresh":
      await reload();
      return toast("Up to date");
  }
}
async function submit(form, submitter) {
  const fields = Object.fromEntries(new FormData(form));
  let action = form.dataset.form;
  if (action === "configure") {
    await mutate(action, {
      ...gameRef(Number(form.dataset.index)),
      rtp: Math.round(Number(fields.rtp) * 100),
      purchases: fields.purchases === "on",
    });
    await reload();
    toast("Game settings saved");
    return;
  }
  if (action === "sandbox") {
    const btn = form.querySelector(".primary");
    btn.disabled = true;
    btn.textContent = "Connecting…";
    try {
      const r = await api("demoConnect", {
        operator: Number(fields.operator),
        country: fields.country,
      });
      await reload();
      toast("Staging connected · " + r.count + " eligible demos");
    } finally {
      btn.disabled = false;
      btn.textContent = "Connect to staging";
    }
    return;
  }
  if (action === "login" || action === "register") {
    await api(action, fields);
    dialog.close();
    await reload();
    if (pendingPage !== null) {
      const destination = pendingPage;
      pendingPage = null;
      await go(destination);
    }
    return;
  }
  if (action === "decision") {
    if (!submitter) return;
    action = submitter.value;
  }
  if (form.dataset.id) fields.id = Number(form.dataset.id);
  if (fields.amount) fields.amount = Math.round(Number(fields.amount) * 100);
  await mutate(action, fields);
  dialog.close();
  await reload();
  toast(
    {
      approve: "Credits added",
      decline: "Request declined",
      request: "Request sent for approval",
      adjust: "Balance updated",
      suspend: "Player suspended",
      restore: "Player restored",
    }[action],
  );
}
async function run(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    message(e);
  } finally {
    busy = false;
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (b) run(() => click(b.dataset.action));
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  run(() => submit(e.target, e.submitter));
});
document.addEventListener("input", (e) => {
  if (e.target.id === "draftBody") {
    $(".hubMail").href = hubMailLink(e.target.value);
    $("#copyStatus").textContent = "";
  }
  if (e.target.id === "find") {
    limit = 36;
    query = e.target.value;
    cards();
  }
  if (e.target.id === "playerQuery") fillPlayers();
});
document.addEventListener("change", (e) => {
  if (e.target.id === "provider" || e.target.id === "kind") {
    limit = 36;
    if (e.target.id === "provider") provider = e.target.value;
    else kind = e.target.value;
    return cards();
  }
  if (e.target.id === "whichPlayer") {
    player = Number(e.target.value);
    run(render);
  }
});
dialog.addEventListener("close", () => {
  if (!dialog.open) dialog.replaceChildren();
});
dialog.addEventListener("cancel", () => (pendingPage = null));
document.title = admin ? "Admin · PixelBay" : "PixelBay · Arcade";
run(reload);
setInterval(() => sync().catch(() => {}), 5000);
window.addEventListener("focus", () => sync().catch(() => {}));
