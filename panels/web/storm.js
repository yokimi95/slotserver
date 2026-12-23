import { zeusScene } from "./zeus.js";
import { charge, relics } from "./nova.js";
// Replay the settled server frames. Symbols that survived the prior wave
// fall in their original order, with new tokens entering above the board.
export function stormAnimator({
  app,
  icons,
  reels,
  glow,
  sparks,
  tone,
  describe,
  cell,
  host,
  nova,
  scene,
}) {
  const meter = host.parentElement.querySelector(".wave");
  const zeus = nova ? zeusScene(host.parentElement) : null;
  let raf,
    finish,
    speed = 1;
  function tween(ms, paint, ceremony = false) {
    ms /= speed;
    if (nova) {
      const turbo = host.parentElement.classList.contains("turbo");
      ms *= ceremony ? (turbo ? 0.49 : 1) : turbo ? 0.18 : 0.7;
    }
    const start = performance.now();
    return new Promise((resolve, reject) => {
      finish = resolve;
      function tick() {
        try {
          const t =
            document.hidden ||
            matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 1
              : Math.min(1, (performance.now() - start) / ms);
          paint(t);
          app.render();
          if (t < 1) raf = requestAnimationFrame(tick);
          else resolve();
        } catch (e) {
          reject(e);
        }
      }
      tick();
    });
  }
  async function animate(round, onPayout, rate = 1) {
    speed = rate;
    scene?.show("spin");
    zeus?.show("cast");
    try {
      await replay(round, onPayout);
    } finally {
      scene?.show("idle");
      zeus?.show("idle");
    }
  }
  async function replay(round, onPayout) {
    let previous = new Set(),
      paid = 0;
    for (const [index, f] of round.frames.entries()) {
      if (!host.isConnected) return;
      const fresh = f.wave === 1;
      const hits = new Set(
        f.wins.flatMap((w) => w.xy.map(([x, y]) => (x - 1) * 5 + y - 1)),
      );
      if (nova) {
        document.querySelector("#charge").innerHTML = charge({
          ...f,
          collected: f.wave === 1 ? 0 : round.frames[index - 1].collected,
        });
        meter.textContent =
          (f.freeSpin ? "Free spin " + f.freeSpin + "/4 · " : "") +
          "Drop " +
          f.wave +
          " · " +
          relics[f.charged - 1] +
          " ×" +
          (f.freeSpin ? 6 : 3);
      } else
        meter.textContent =
          (f.freeSpin ? "Free spin " + f.freeSpin + "/3" : "Wave " + f.wave) +
          "  ·  " +
          Math.min(5, f.wave) +
          "×";
      const drops = f.grid.map((col, x) => {
        const live = col
          .map((_, i) => i)
          .filter((i) => !previous.has(x * 5 + i));
        const added = 5 - live.length;
        return col.map((id, y) => {
          const s = reels[x][y + 1];
          const from = fresh ? y - 5 : y < added ? y - added : live[y - added];
          s.visible = true;
          s.texture = icons[id - 1];
          s.alpha = 1;
          s.scale.set(0.43);
          return { s, from, y };
        });
      });
      glow.clear();
      sparks.clear();
      if (fresh) tone(f.freeSpin ? 523 : 196);
      await tween(fresh ? 660 : 365, (t) => {
        drops.forEach((col, x) => {
          const u = Math.max(0, Math.min(1, (t - x * 0.055) / 0.725));
          const p =
            u < 0.78
              ? (u / 0.78) ** 2
              : 1 + 0.045 * Math.sin(((u - 0.78) * Math.PI) / 0.22);
          for (const { s, from, y } of col) {
            s.y = (0.5 + from + (y - from) * p) * cell;
            s.rotation = (1 - u) * (y - from) * 0.12;
          }
        });
      });
      describe(f.grid);
      if (nova) {
        document.querySelector("#charge").innerHTML = charge(f);
        if (f.wins.some((w) => w.sym === f.charged)) {
          meter.textContent =
            "Lightning strike · " +
            relics[f.charged - 1] +
            " ×" +
            (f.freeSpin ? 6 : 3);
          if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
            host.animate([{ filter: "brightness(1.65)" }, { filter: "none" }], {
              duration: 450,
            });
        }
      }
      previous = hits;
      if (!hits.size) {
        if (index + 1 < round.frames.length) await tween(240, () => {});
        continue;
      }
      if (f.wins.some((w) => w.fs))
        meter.textContent = nova
          ? "Supernova · 4 free spins"
          : "Fleet bonus · 3 free spins";
      scene?.win();
      if (f.wins.some((w) => w.fs)) {
        zeus?.show("solar");
        scene?.show("fleet");
        const bonus = document.createElement("div");
        bonus.className = nova ? "novaBonus" : "novaBonus fleetBonus";
        bonus.innerHTML = !nova
          ? '<div class="corona" aria-hidden="true"></div><strong>Fleet ahoy!</strong><span>3 free spins</span>'
          : `<div class="corona" aria-hidden="true"></div><strong>Supernova</strong><span>4 free spins · Double payouts</span>`;
        host.append(bonus);
        try {
          [392, 523, 659, 784, 1047].forEach((note, i) =>
            tone(note, 0.075 * i),
          );
          await tween(
            nova ? 2450 : 1850,
            (t) => {
              bonus.style.setProperty("--turn", t * 100 + "deg");
              bonus.style.setProperty("--pulse", Math.sin(Math.PI * t));
              bonus.style.opacity = String(Math.min(1, t * 6, (1 - t) * 6));
              bonus.style.transform =
                "translateY(-50%) scale(" +
                (0.86 + Math.min(t * 0.56, 0.14)) +
                ")";
            },
            true,
          );
        } finally {
          bonus.remove();
        }
      }
      const pitch = 293.66 * 2 ** (Math.min(6, f.wave) / 6);
      tone(pitch);
      tone(pitch * 1.5, 0.095);
      tone(pitch * 2, 0.19);
      await tween(f.wins.some((w) => w.fs) ? 1150 : 660, (t) => {
        glow.clear();
        sparks.clear();
        const burst = nova && f.wave === 5 ? 0 : Math.max(0, (t - 0.57) / 0.43);
        for (const k of hits) {
          const x = Math.floor(k / 5),
            y = k % 5,
            s = reels[x][y + 1];
          glow
            .lineStyle(4, 0xffed92, 1 - burst)
            .beginFill(0xffd25a, 0.38 * (1 - burst))
            .drawRoundedRect(x * cell + 4, y * cell + 4, cell - 8, cell - 8, 18)
            .endFill();
          s.scale.set((0.43 + 0.06 * Math.sin(t * Math.PI * 2)) * (1 - burst));
          sparks.lineStyle(0);
          for (let i = 0; i < 12; i++) {
            const a = i * 2.4 + k,
              r = 54 + burst * 92;
            sparks
              .beginFill(i % 2 ? 0xffd675 : 0xb5ffff, 1 - burst)
              .drawCircle(
                s.x + r * Math.cos(a),
                s.y + r * Math.sin(a) + 35 * burst ** 2,
                2 + (i % 5),
              )
              .endFill();
          }
          if (t < 0.27) {
            sparks.lineStyle(4, 0xbaffff, 1 - t / 0.27).moveTo(s.x + 50, 0);
            for (let j = 1; j <= 8; j++)
              sparks.lineTo(
                s.x + Math.sin(31 * j + Math.floor(t * 25)) * 20,
                (s.y * j) / 8,
              );
          }
        }
        onPayout(paid + Math.round(f.paid * (1 - (1 - t) ** 3)));
      });
      paid += f.paid;
      if (f.wave === 12)
        for (const col of drops) for (const { s } of col) s.scale.set(0.43);
      sparks.clear();
      app.render();
    }
    if (nova) {
      const bonus = round.frames.some((f) => f.freeSpin);
      const count = Math.min(
        6,
        Math.max(
          ...round.frames
            .filter((f) => !f.freeSpin)
            .map((f) => f.collected || 0),
        ),
      );
      meter.textContent = bonus
        ? "Supernova · 4 free spins complete"
        : count
          ? count + " / 6 different symbols won"
          : "Match 7 or more anywhere";
      return;
    }
    const best = Math.max(
      ...round.frames.map((f) => (f.wins.length ? f.wave : 0)),
    );
    meter.textContent =
      (round.frames.some((f) => f.freeSpin) ? "3 free spins · " : "") +
      (best
        ? "Peak " + Math.min(best, 5) + "×"
        : "Match 4+ · 3 waves unlock free spins");
  }
  return {
    animate,
    stop() {
      zeus?.destroy();
      cancelAnimationFrame(raf);
      finish?.();
    },
  };
}
