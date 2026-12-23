import { scenery } from "./scenery.js";
import { pack, relics } from "./nova.js";
// Staggered reels adapted from Weyoss/pixi-slot-machine (see reels-LICENSE.txt).
// Only the server supplies stops. The strip between grids is decorative.
import {
  Application,
  Sprite,
  Texture,
  BaseTexture,
  Rectangle,
  Graphics,
} from "./pixi-legacy.min.js";

import { stormAnimator } from "./storm.js";
const cell = 120;
export async function mount(host, initial, storm = false, nova = false) {
  const cols = initial.length,
    rows = initial[0].length,
    count = nova ? 9 : storm ? 6 : 5;
  const sheet = new Image();
  sheet.src = nova ? "/relics.webp" : storm ? "/storm.svg" : "/orbit.svg";
  await sheet.decode();
  if (!host.isConnected) return;
  const app = new Application({
    width: cols * cell,
    height: rows * cell,
    resolution: 2,
    forceCanvas: true,
    backgroundAlpha: 0,
    autoStart: false,
  });
  const atlas = document.createElement("canvas");
  atlas.width = count * 240;
  atlas.height = 240;
  if (nova) pack(atlas.getContext("2d"), sheet);
  else atlas.getContext("2d").drawImage(sheet, 0, 0);
  const base = BaseTexture.from(atlas);
  const icons = Array.from(
    { length: count },
    (_, i) => new Texture(base, new Rectangle(i * 240, 0, 240, 240)),
  );
  const glow = new Graphics();
  app.stage.addChild(glow);
  const reels = initial.map((_, x) =>
    Array.from({ length: rows + 2 }, () => {
      const s = new Sprite(icons[0]);
      s.anchor.set(0.5);
      s.x = (x + 0.5) * cell;
      app.stage.addChild(s);
      return s;
    }),
  );
  const sparks = new Graphics();
  app.stage.addChild(sparks);
  const canvas = app.view;
  canvas.setAttribute("role", "img");
  const labels = nova
    ? relics
    : storm
      ? ["Compass", "Anchor", "Sail", "Bolt", "Shell", "Fish"]
      : ["Planet", "Star", "Rocket", "Gem", "Moon"];
  function describe(grid) {
    canvas.setAttribute(
      "aria-label",
      grid.map((col) => col.map((id) => labels[id - 1]).join(", ")).join(" / "),
    );
  }
  function position(x, offset, strip) {
    const row = Math.floor(offset);
    reels[x].forEach((s, i) => {
      const index = i - 1 - row;
      const id = strip(index);
      s.visible = !!id;
      if (!id) return;
      s.texture = icons[id - 1];
      s.scale.set(0.44);
      s.y = (index + offset + 0.5) * cell;
    });
  }
  let prev = initial,
    audio,
    raf,
    done;
  prev.forEach((col, x) => position(x, 0, (i) => col[i]));
  describe(prev);
  app.render();
  host.replaceChildren(canvas);
  function tone(freq, delay = 0) {
    if (!audio || audio.state !== "running") return;
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime + delay;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.06, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }
  const scene = nova ? null : scenery(host.parentElement, storm);
  function animate(round, onPayout, speed = 1) {
    scene?.show("spin");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const wins = new Set(
      round.wins.flatMap((w) => w.xy.map(([x, y]) => (x - 1) * 3 + y - 1)),
    );
    const start = performance.now();
    let stopped = 0;
    glow.clear();
    sparks.clear();
    return new Promise((resolve, reject) => {
      done = resolve;
      function tick() {
        try {
          const elapsed = reduced ? 5000 : (performance.now() - start) * speed;
          round.grid.forEach((col, x) => {
            const travel = 9 + x * 2;
            const t = Math.min(1, elapsed / (720 + x * 145));
            // Ramp to speed, coast, then spring back into the detent.
            const u =
              t < 0.15
                ? (t * t) / 0.24
                : t < 0.75
                  ? (t - 0.075) / 0.8
                  : 1 - (1 - t) ** 2 / 0.4;
            const offset =
              travel * u +
              (t > 0.9 ? 0.065 * Math.sin(Math.PI * (t - 0.9) * 10) : 0);
            position(x, offset, (i) =>
              i >= 0
                ? prev[x][i]
                : i + travel < 3
                  ? col[i + travel]
                  : 1 + ((x + 3 - i) % 5),
            );
            if (t === 1 && stopped === x) {
              tone(270 + x * 42);
              stopped++;
            }
          });
          const winTime = elapsed - 1300;
          if (winTime >= 0 && wins.size) {
            if (stopped === 5) {
              scene?.show("win");
              scene?.win();
              [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.09 * i));
              stopped++;
            }
            const phase = Math.min(1, winTime / 860);
            onPayout(Math.round(round.paid * (1 - (1 - phase) ** 3)));
            const pulse = Math.sin(phase * Math.PI * 2) ** 2;
            glow
              .clear()
              .lineStyle(3, 0xffef9c)
              .beginFill(0xffb432, 0.19 + 0.22 * pulse);
            for (const k of wins) {
              const x = Math.floor(k / 3),
                y = k % 3;
              glow.drawRoundedRect(
                x * cell + 4,
                y * cell + 4,
                cell - 8,
                cell - 8,
                15,
              );
              reels[x][y + 1].scale.set(0.44 + 0.055 * pulse);
            }
            glow.endFill();
            sparks.clear();
            // Follow the engine's actual payline coordinates in order.
            for (const w of round.wins) {
              const reach = Math.min(1, phase * 1.75) * (w.xy.length - 1);
              for (let j = 1; j < w.xy.length && j - 1 < reach; j++) {
                const [x, y] = w.xy[j - 1],
                  [nx, ny] = w.xy[j];
                const k = Math.min(1, reach - j + 1);
                const a = (x - 0.5) * cell,
                  b = (y - 0.5) * cell;
                const endX = a + (nx - x) * cell * k,
                  endY = b + (ny - y) * cell * k;
                for (const [width, color] of [
                  [12, 0x31dbff],
                  [4, 0xffffff],
                ]) {
                  sparks
                    .lineStyle(
                      width,
                      color,
                      (width === 4 ? 1 : 0.48) * Math.min(1, 4 * (1 - phase)),
                    )
                    .moveTo(a, b)
                    .lineTo(endX, endY);
                }
                sparks
                  .lineStyle(0)
                  .beginFill(0xffffc1, 1 - phase)
                  .drawCircle(endX, endY, 9)
                  .endFill();
              }
            }
            for (let i = 0; i < 38; i++) {
              const a = i * 2.4,
                r = phase * (100 + (i % 9) * 32);
              sparks
                .beginFill(i % 2 ? 0xffe976 : 0x75fffb, 1 - phase)
                .drawCircle(
                  300 + r * Math.cos(a),
                  180 + r * Math.sin(a) + phase * phase * 120,
                  2 + (i % 4),
                )
                .endFill();
            }
          }
          app.render();
          if (winTime < (wins.size ? 860 : 0) && !document.hidden)
            raf = requestAnimationFrame(tick);
          else finish();
        } catch (err) {
          reject(err);
        }
      }
      function finish() {
        prev = round.grid;
        prev.forEach((col, x) => position(x, 0, (i) => col[i]));
        sparks.clear();
        describe(prev);
        app.render();
        scene?.show("idle");
        done = null;
        resolve();
      }
      tick();
    });
  }
  const waves = storm
    ? stormAnimator({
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
      })
    : null;
  return {
    animate: waves?.animate ?? animate,
    async toggle() {
      if (audio) {
        await audio.close();
        audio = null;
        return false;
      }
      audio = new AudioContext();
      await audio.resume();
      tone(660);
      return true;
    },
    destroy() {
      scene?.destroy();
      waves?.stop();
      cancelAnimationFrame(raf);
      done?.();
      audio?.close();
      app.destroy(true, { children: true });
      icons.forEach((t) => t.destroy());
      base.destroy();
    },
  };
}
