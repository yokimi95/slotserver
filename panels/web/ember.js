// Ember Skies. Every stop, locked balloon and award comes from the ledger.
import { mountHost } from "./ember-host.js";

const names = [
  "",
  "J",
  "Q",
  "K",
  "A",
  "Lotus",
  "Fan",
  "Golden pyramid",
  "Peacock",
  "Wild",
  "Balloon",
  "Lantern",
  "Coin",
  "Chest",
];
const tiers = ["", "Mini", "Minor", "Major", "Grand"];
const rewards = [...tiers, "+1\nRow", "+1\nSpin", "+2\nSpins", "+3\nSpins"];
const linesByRows = [0, 0, 0, 20, 30, 45, 60];
const extraSpins = (f) =>
  f.grid.flat().reduce((n, id) => n + Math.max(0, id - 17), 0);
const sample = [
  [8, 8, 1],
  [2, 11, 4],
  [7, 7, 7],
  [11, 5, 2],
  [6, 4, 6],
];
const icon = (id) =>
  id < 5
    ? `<b class="rank r${id}">${names[id]}</b>`
    : `<i class="silk s${id}" role="img" aria-label="${names[id]}"></i>`;
export const emberCover = `<span class="cover emberCover"><span>Ember<br>Skies</span></span>`;
export const emberScene = `<div class="festival" aria-hidden="true">${Array.from({ length: 15 }, (_, i) => `<span style="left:${i % 2 ? 1 + ((i * 11) % 23) : 76 + ((i * 13) % 22)}%;width:${12 + ((i * 9) % 30)}px;animation-delay:-${i * 3}s;animation-duration:${14 + (i % 7) * 2}s">${icon(11)}</span>`).join("")}</div>

 <div class="emberCanopy"><div class="beacon">${icon(10)}</div><div class="promise">3 LANTERNS <b><span class="spinCount">30</span> FREE SPINS</b></div><div class="festivalCount"></div></div>
 <div class="emberPots"></div><div class="emberStatus">20 lines · Wild balloons fill an entire reel</div>`;
export function pots(g, stake, money) {
  document.querySelector(".emberPots").innerHTML = [4, 3, 2, 1]
    .map(
      (id) =>
        `<div class="pot p${id}" data-tier="${id}"><span>${tiers[id]}</span><strong class="${stake * g.ember.prizes[id] >= 100000 ? "longValue" : ""}">${money(stake * g.ember.prizes[id])}</strong><small><i></i><i></i><i></i></small></div>`,
    )
    .join("");
}
export function emberRules(g) {
  const paths = (lines, rows) =>
    `<details><summary>View ${lines.length} lines</summary><div class="emberPaths">${lines.map((p) => `<svg viewBox="0 0 50 ${rows * 10}"><polyline points="${p.map((y, x) => [x * 10 + 5, y * 10 + 5].join(",")).join(" ")}"/></svg>`).join("")}</div></details>`;
  return `<p>Play 20 lines on three rows. Each line pays its longest left-to-right match of three or more. Balloon wilds fill the entire reel on reels two through four.</p>
 <div class="emberGuide">${icon(11)}<p><b>Lantern ascent</b> · Land lanterns on at least 3 reels to launch 30 automatic free spins. Start with four rows and 30 lines. Three stars or a scatter purchase start a separate 10-spin feature with four rows.</p>
 ${icon(12)}<p><b>Prize stacks</b> · Each free spin has a 50% chance of adding a vertical stack of three prizes. All three medallions land face down. They reveal credits, jackpot points, extra rows or spins.</p>
 ${icon(10)}<p><b>Lucky upgrades</b> · Each box has a ${g.ember.weights[5]}% chance of +1 row for the remaining spins. Five rows pay 45 lines and six pay 60. +1, +2 or +3 spins have chances of ${g.ember.weights.slice(6).join("%, ")}% respectively. Up to ${g.ember.maxExtra} additional spins per feature. If an upgrade cannot be used, that box awards credits instead.</p>
 ${icon(13)}<p><b>Collect 3 matching tokens</b> to win that jackpot and clear its meter. You can win repeatedly. Unfinished sets expire at the end of the feature.<br>${[1, 2, 3, 4].map((i) => tiers[i] + " " + g.ember.prizes[i] + "× stake").join(" · ")}</p></div>
 <h3>Base awards · stake multiples</h3><p>RTP adjustments apply to line and coin wins. Jackpot amounts stay fixed. The preview shows a sample at base values and never changes your balance.</p>
 <div class="emberPay"><b>Symbol</b><b>3</b><b>4</b><b>5</b>${g.ember.pay.map((a, i) => icon(i + 1) + a.map((n) => `<span>${n / 100}×</span>`).join("")).join("")}</div>${paths(g.ember.paths, 3)}${paths(g.ember.four, 4)}${paths(g.ember.five, 5)}${paths(g.ember.high, 6)}`;
}
export function emberRewards(f) {
  return f.grid
    .flat()
    .filter((id) => id > 12)
    .map((id) =>
      id <= 16
        ? tiers[id - 12] + " point"
        : rewards[id - 12].replace("\n", " "),
    )
    .join(" · ");
}
export function emberLabel(f) {
  if (f.flight) return "Vault · " + f.flight.count + " balloons";
  if (f.meters) {
    const rows = f.grid[0].length;
    return `Free spin ${f.freeSpin}/${f.spinTotal ?? 30} · ${rows} rows · ${linesByRows[rows]} lines`;
  }
  const award = f.wins.find((w) => w.fs);
  return award
    ? award.fs + " free spins won"
    : f.freeSpin
      ? "Free spin " + f.freeSpin
      : "20 lines · 3 lanterns award 30 free spins";
}
function symbol(v, f, x, y, sealed) {
  if (f?.flight)
    return v
      ? icon(10) + `<b class="bag">${v / 100}×</b>`
      : '<span class="socket">✧</span>';
  if (v < 12) return icon(v);
  const tier = v - 12;
  const win = f.wins.find(
    (w) => w.bid && w.xy[0][0] === x + 1 && w.xy[0][1] === y + 1,
  );
  const face = tier ? rewards[tier] : (win?.pay || 0).toFixed(2);
  const small = face.length >= 6 ? " compactFace" : "";
  return `<strong class="medal ${sealed ? "sealed" : "p" + tier + small}" data-token="${tier}" data-face="${face}" ${sealed ? 'aria-label="Mystery prize"' : ""}>${sealed ? "" : face}</strong>`;
}
export function emberBoard(f, sealed = false) {
  const grid = f?.grid || sample;
  const hits = new Set(
    f?.wins
      .filter((w) => w.li)
      .flatMap((w) => (w.xy || []).map(([x, y]) => x * 10 + y)),
  );
  return `<div style="--rows:${grid[0].length}" class="embGrid ${f?.flight ? "vault" : ""}">${grid
    .map((col, x) => {
      const wild = !f?.flight && col.every((v) => v === 9);
      return `<div class="embColumn ${wild ? "skyWild" : ""}">${wild ? `<div class="wildStrip">${icon(10)}${icon(9)}<strong>WILD</strong></div>` : col.map((v, y) => `<div class="embCell ${hits.has((x + 1) * 10 + y + 1) ? "litLine" : ""}">${symbol(v, f, x, y, sealed)}</div>`).join("")}</div>`;
    })
    .join("")}</div>`;
}
export function mountEmber(host, money, getStake) {
  const panel = host.closest(".ember");
  const dancer = mountHost(panel);
  // Load the common prize atlas while the regular reels are on screen.
  const atlas = new Image();
  atlas.src = "/ember-jewels.webp";
  const meter = panel.querySelector(".emberStatus");
  const count = panel.querySelector(".festivalCount");
  const counter = (remaining) => {
    count.innerHTML = `<b>${remaining}</b> ${remaining === 1 ? "Spin" : "Spins"} left`;
  };
  let audio,
    enabled = false;
  function tone(hz, duration = 0.12, delay = 0) {
    if (!enabled) return;
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      start = audio.currentTime + delay;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.075, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + duration);
  }
  function salute(title, sub, id, duration) {
    const burst = document.createElement("div");
    burst.className = "skyAward";
    burst.innerHTML = icon(id) + `<strong>${title}</strong><span>${sub}</span>`;
    host.append(burst);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        d = 90 + ((i * 37) % 155),
        coin = document.createElement("span");
      coin.innerHTML = icon(12);
      burst.append(coin);
      coin.animate(
        [
          { transform: "scale(.3)" },
          {
            transform: `translate(${Math.sin(a) * d}px,${Math.cos(a) * d}px) rotateY(540deg)`,
            opacity: 0,
          },
        ],
        { duration: duration * 0.9, easing: "ease-out", fill: "forwards" },
      );
    }
    burst.animate(
      [
        { opacity: 0, transform: "scale(.6)" },
        { opacity: 1, transform: "scale(1.06)", offset: 0.19 },
        { transform: "scale(1)", opacity: 1, offset: 0.83 },
        { opacity: 0 },
      ],
      duration,
    );
    [392, 494, 587, 784, 988].forEach((hz, i) => tone(hz, 0.45, i * 0.075));
  }
  function progress(values) {
    panel.querySelectorAll(".pot").forEach((p) => {
      const count = values[p.dataset.tier - 1];
      p.querySelectorAll("small i").forEach((d, i) =>
        d.classList.toggle("filled", i < count),
      );
      p.classList.toggle("reached", count === 3);
    });
  }
  async function animate(round, onPayout, speed = 1, skip = () => false) {
    const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
    let stopped = false,
      total = 0;
    const fast = () => stopped || skip() || reduced || speed > 10;
    const ms = (t) =>
      fast() ? 0 : t / speed / (panel.classList.contains("turbo") ? 2.6 : 1);
    const wait = (t) => new Promise((resolve) => setTimeout(resolve, ms(t)));
    const banner = async (title, sub, id, t) => {
      if (fast()) return;
      salute(title, sub, id, ms(t));
      await wait(t + 5);
      host.querySelector(".skyAward")?.remove();
    };
    const fly = async (node, dest, time) => {
      if (fast()) return;
      const from = node.getBoundingClientRect(),
        to = dest.getBoundingClientRect(),
        box = panel.getBoundingClientRect();
      const dx = to.left + to.width / 2 - from.left - from.width / 2,
        dy = to.top + to.height / 2 - from.top - from.height / 2;
      const item = document.createElement("div");
      item.className = "drifter";
      item.append(node.cloneNode(true));
      item.style.cssText = `left:${from.left - box.left}px;top:${from.top - box.top}px;width:${from.width}px;height:${from.height}px`;
      panel.append(item);
      await item.animate(
        [
          { transform: "scale(1)" },
          {
            transform: `translate(${dx * 0.22}px,${dy * 0.55}px) scale(1.2) rotate(-9deg)`,
            offset: 0.54,
          },
          { transform: `translate(${dx}px,${dy}px) scale(.24)` },
        ],
        { duration: ms(time), easing: "ease-in-out" },
      ).finished;
      item.remove();
    };
    function shimmer(el) {
      const pos = el.getBoundingClientRect(),
        origin = panel.getBoundingClientRect();
      for (let n = 0; n < 10; n++) {
        const spark = document.createElement("i");
        spark.className = "emberSpark";
        const a = (n * Math.PI) / 5,
          radius = pos.width * (n % 2 ? 0.64 : 0.86);
        spark.style.left =
          pos.left - origin.left + pos.width / 2 - panel.clientLeft + "px";
        spark.style.top =
          pos.top - origin.top + pos.height / 2 - panel.clientTop + "px";
        panel.append(spark);
        const move = (k) =>
          `translate(${Math.cos(a) * radius * k}px,${Math.sin(a) * radius * k}px)`;
        spark
          .animate(
            [
              { transform: move(0.24) + " scale(0)", opacity: 0 },
              {
                transform: move(0.66) + " rotate(45deg) scale(1)",
                opacity: 1,
                offset: 0.32,
              },
              { transform: move(1) + " rotate(95deg) scale(.12)", opacity: 0 },
            ],
            { duration: ms(580), delay: ms((n % 3) * 45), easing: "ease-out" },
          )
          .finished.then(() => spark.remove());
      }
    }
    async function reveal(el, id) {
      if (!fast()) {
        tone(440, 0.16);
        await el.animate(
          [
            { transform: "scale(1)" },
            { transform: "scale(1.06) rotate(-10deg)" },
            { transform: "scale(1.1) rotate(10deg)" },
            { transform: "scale(1.1) rotate(-6deg)" },
            { transform: "scale(1) rotateY(90deg)" },
          ],
          { duration: ms(540), easing: "ease-in" },
        ).finished;
      }
      el.className =
        "medal p" + id + (el.dataset.face.length >= 6 ? " compactFace" : "");
      el.removeAttribute("aria-label");
      el.textContent = el.dataset.face;
      if (fast()) return;
      shimmer(el);
      tone(587 + id * 82, 0.32);
      await el.animate(
        [
          { transform: "rotateY(-90deg)", filter: "brightness(2.6)" },
          {
            transform: "rotateY(0) scale(1.13)",
            filter: "brightness(1.65)",
            offset: 0.44,
          },
          { transform: "scale(1)", filter: "brightness(1)" },
        ],
        { duration: ms(480), easing: "ease-out" },
      ).finished;
      await wait(320);
    }
    async function spinReels(f) {
      const rows = f.grid[0].length;
      const old = [...host.querySelectorAll(".embColumn")].map((c) => {
        // Fill newly opened rows before scrolling so the reel has no gap.
        if (c.classList.contains("skyWild")) return c.innerHTML;
        const cells = [...c.children]
          .slice(-rows)
          .map((cell) => cell.outerHTML);
        while (cells.length < rows)
          cells.unshift(`<div class="embCell">${icon(10)}</div>`);
        return cells.join("");
      });
      host.innerHTML = emberBoard(f, !fast());
      if (fast()) return;

      const reels = [...host.querySelectorAll(".embColumn")];
      await Promise.all(
        reels.map(async (col, i) => {
          const stop = col.innerHTML;
          const strip = Array.from(
            { length: rows * 2 },
            (_, n) =>
              `<div class="embCell">${icon(1 + ((n * 3 + i * 5) % 8))}</div>`,
          ).join("");
          col.innerHTML = `<div class="ribbon"><div>${stop}</div><div>${strip}</div><div>${old[i] || stop}</div></div>`;
          const ribbon = col.firstChild,
            h = col.clientHeight;
          const wild = col.classList.contains("skyWild");
          const end = wild ? -h * 0.32 : 0;
          await ribbon.animate(
            [
              { transform: `translateY(${-3 * h}px)` },
              { transform: `translateY(${end + 6}px)`, offset: 0.92 },
              { transform: `translateY(${end}px)` },
            ],
            {
              duration: ms(880 + i * 225),
              easing: "cubic-bezier(.29,.1,.31,.98)",
              fill: "forwards",
            },
          ).finished;
          tone(210 + i * 46, 0.085);
          if (wild) {
            await ribbon.animate(
              [
                { transform: `translateY(${end}px)` },
                { transform: "translateY(-7px)", offset: 0.83 },
                { transform: "translateY(0)" },
              ],
              { duration: ms(560), easing: "ease-out", fill: "forwards" },
            ).finished;
            tone(880, 0.31);
          }
          col.innerHTML = stop;
        }),
      );
      host.firstChild.classList.add("settled");
      const lines = f.wins
        .filter((w) => w.li)
        .slice(0, 6)
        .map(
          (w) =>
            `<polyline pathLength="1" points="${w.xy.map(([x, y]) => [(x - 0.5) * 20, (y - 0.5) * 20].join(",")).join(" ")}"/>`,
        )
        .join("");
      if (lines) {
        host.insertAdjacentHTML(
          "beforeend",
          `<svg class="skyLines" viewBox="0 0 100 ${20 * rows}" preserveAspectRatio="none">${lines}</svg>`,
        );
        tone(587, 0.3);
        tone(784, 0.34, 0.11);
      }
    }
    let values = [0, 0, 0, 0];
    progress(values);
    if (!round.frames[0].freeSpin) {
      panel.classList.remove("inFestival");
      delete panel.dataset.rows;
    }
    const stop = document.createElement("button");
    if (round.frames.length > 1 && panel.classList.contains("previewing")) {
      stop.className = "soft compact endPreview";
      stop.textContent = "End preview";
      stop.onclick = () => {
        stopped = true;
      };
      panel.querySelector(".scatterBar").prepend(stop);
    }
    try {
      for (const f of round.frames) {
        if (fast() && f !== round.frames.at(-1)) {
          total += f.paid;
          continue;
        }
        const rows = f.grid[0].length;
        let awardedRows = 0;
        let spinTotal = (f.spinTotal ?? 30) - extraSpins(f);
        if (f.freeSpin) {
          const changed = Number(panel.dataset.rows) !== rows;
          panel.dataset.rows = rows;
          panel.classList.add("inFestival");
          counter(spinTotal - f.freeSpin + 1);
          if (changed && !fast()) await wait(650);
        }
        meter.textContent = f.freeSpin
          ? emberLabel({ ...f, spinTotal })
          : "Spinning…";
        await spinReels(f);
        if (!f.freeSpin) meter.textContent = emberLabel(f);
        if (f.meters) {
          const tokens = host.querySelectorAll(".medal");
          for (const el of tokens) {
            const id = Number(el.dataset.token);
            if (el.classList.contains("sealed")) await reveal(el, id);
            if (fast()) continue;
            if (id >= 5) {
              await fly(el, meter, 430);
              if (id === 5) awardedRows++;
              else spinTotal += id - 5;
              counter(spinTotal - f.freeSpin + 1);
              meter.textContent =
                id === 5
                  ? `+1 ROW · ${rows + awardedRows} ROWS NEXT SPIN`
                  : `${rewards[id].replace("\n", " ")} · ${spinTotal} FREE SPINS`;
              tone(988, 0.4);
              meter.animate(
                [
                  { filter: "brightness(2.2)", transform: "scale(1.07)" },
                  { filter: "none", transform: "scale(1)" },
                ],
                ms(650),
              );
              await wait(670);
              continue;
            }
            if (!id) {
              tone(550, 0.23);
              await fly(el, panel.querySelector("#result"), 365);
              continue;
            }
            const dest = panel.querySelector(".pot.p" + id);
            const box = dest.querySelectorAll("small i")[values[id - 1]];
            tone(790, 0.23);
            await fly(el, box, 420);
            if (fast()) continue;
            shimmer(box);
            box.animate(
              [
                { transform: "scale(1)" },
                {
                  transform: "scale(2.4) rotate(90deg)",
                  boxShadow: "0 0 10px 3px #ffda32",
                },
                { transform: "scale(1)" },
              ],
              ms(580),
            );
            values[id - 1]++;
            progress(values);
            dest.animate(
              [
                { filter: "brightness(1)" },
                {
                  filter: "brightness(1.8) drop-shadow(0 0 7px #ffde66)",
                  transform: "scale(1.045)",
                },
                { filter: "brightness(1)" },
              ],
              ms(530),
            );
            await wait(380);
            if (values[id - 1] === 3) {
              const amount = f.wins.find((w) => w.jid === id).jr;
              dancer.celebrate("jackpot", ms(2050));
              await banner(
                tiers[id] + " Jackpot",
                money(Math.round(amount * 100)) + " CR",
                13,
                2050,
              );
              values[id - 1] = 0;
              progress(values);
            }
          }
          counter((f.spinTotal ?? 30) - f.freeSpin);
          meter.textContent = emberLabel(f);
          values = [...f.meters];
          progress(values);
        }
        // Celebrate the settled return. This display never scales the award.
        const stake = getStake?.();
        const multiple =
          stake && f.paid >= stake * 2 && !f.wins.some((w) => w.jid || w.fs);
        if (multiple && !fast()) {
          const label = Number((f.paid / stake).toFixed(2)) + "×";
          dancer.celebrate("multiple", ms(1350), label);
        }
        const before = total;
        total += f.paid;
        if (f.paid && !fast()) {
          const start = performance.now(),
            length = ms(380);
          do {
            const t = Math.min(
              1,
              (performance.now() - start) / Math.max(length, 1),
            );
            onPayout(before + Math.round(f.paid * t));
            await wait(20);
          } while (performance.now() - start < length && !fast());
        }
        onPayout(total);
        if (f.wins.some((w) => w.fs) && !fast()) {
          const lamps = [...host.querySelectorAll(".s11")];
          const dest = panel.querySelector(".beacon");
          const sign = panel.querySelector(".promise");
          const oldSign = sign.innerHTML;
          sign.innerHTML =
            '<div class="ascent"><b>30</b><b>20</b><b>10</b></div>';
          const steps = [...sign.querySelectorAll("b")].reverse();
          for (const [i, lamp] of lamps.entries()) {
            meter.textContent = `LANTERN ASCENT  ·  ${i + 1} / ${lamps.length}`;
            tone(392 + i * 130, 0.55);
            await fly(lamp, steps[i] || dest, 620);
            if (steps[i]) steps[i].classList.add("earned");
            dest.animate(
              [{ filter: "brightness(1.85)" }, { filter: "none" }],
              ms(420),
            );
          }
          dancer.celebrate("festival", ms(2120));
          await banner(
            "30 free spins",
            "4 rows · Reveal upgrades and jackpots",
            11,
            2120,
          );
          sign.innerHTML = oldSign;
        }
        if (multiple) await wait(970);
        else if (f.freeSpin) await wait(260);
      }
      if (round.frames.length > 1) {
        meter.textContent = stopped
          ? "Preview ended"
          : `Bonus complete · ${round.frames.at(-1).freeSpin} free spins`;
        count.textContent = stopped ? "Preview ended" : "Bonus complete";
        await banner("Total win", money(total) + " CR", 13, 2400);
      }
    } finally {
      if (fast()) dancer.reset();
      stop.remove();
    }
  }
  return {
    animate,
    scatter() {
      dancer.celebrate(
        "festival",
        panel.classList.contains("turbo") ? 780 : 1750,
      );
    },
    async toggle() {
      audio ??= new AudioContext();
      await audio.resume();
      enabled = !enabled;
      tone(659);
      return enabled;
    },
    destroy() {
      dancer.destroy();
      audio?.close();
    },
  };
}
