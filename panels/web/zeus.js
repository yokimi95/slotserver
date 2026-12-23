import { prepareRig, drawZeus } from "./zeus-rig.js";
// Scene coordinates match the panoramic art, independent of the reel resolution.

const poses = {
  idle: {
    eyes: [
      [212, 187],
      [269, 201],
    ],
    hand: [335, 579],
    crown: [231, 84],
  },
  cast: { eyes: [[154, 294]], hand: [346, 454], crown: [230, 180] },
  solar: { eyes: [[161, 269]], hand: [173, 686], crown: [136, 208] },
};

function flare(ctx, x, y, r, color, alpha) {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, "white");
  fill.addColorStop(0.25, color);
  fill.addColorStop(1, "transparent");
  ctx.globalAlpha = alpha;
  ctx.fillStyle = fill;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function bolt(ctx, x, y, endX, endY, time, seed, color) {
  const length = Math.hypot(endX - x, endY - y);
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i <= 19; i++) {
    const p = i / 19,
      a = Math.sin(p * Math.PI) * Math.min(24, length * 0.12);
    const phase = i * 127.47 + seed + time * 7;
    ctx.lineTo(
      x + (endX - x) * p + Math.sin(phase) * a,
      y + (endY - y) * p + Math.cos(phase * 1.8) * a,
    );
  }
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = "#fff";
  ctx.globalAlpha = 0.92;
  ctx.lineWidth = 2.4;
  ctx.stroke();
}

// Ring orbits are projected at different inclinations, with a moving spark on each.
function orbit(ctx, x, y, t, r, color) {
  for (let i = 0; i < 3; i++) {
    const a = t * (1.8 + i * 0.5) + i * 2,
      angle = t * 0.42 + i * 2.1;
    const size = r * (1 + 0.075 * Math.cos(a));
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.33, 0, a - 2.7, a);
    ctx.lineWidth = 2.3;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    flare(ctx, Math.cos(a) * size, Math.sin(a) * size * 0.33, 10, color, 1);
    ctx.restore();
  }
}

export function zeusScene(machine) {
  const scene = document.createElement("div");
  scene.className = "zeusScene";
  scene.setAttribute("aria-hidden", "true");
  scene.innerHTML =
    '<img class="castPose" src="/nova-cast.webp" alt=""><img class="solarPose" src="/nova-solar.webp" alt=""><canvas width="552" height="941"></canvas>';
  machine.append(scene);
  const ctx = scene.querySelector("canvas").getContext("2d");
  const layers = {};
  for (const key of Object.keys(poses)) {
    prepareRig(key)
      .then((parts) => {
        if (scene.isConnected) layers[key] = parts;
      })
      .catch((err) => console.warn("Using illustrated Zeus pose", err));
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let pose = "idle",
    started = 0,
    raf,
    last = -100;
  function paint(now) {
    if (!machine.isConnected) return;
    raf = requestAnimationFrame(paint);
    if (now - last < 32) return;
    last = now;
    const t = now / 1000,
      age = (now - started) / 1000,
      gold = pose === "solar",
      active = pose !== "idle";
    ctx.clearRect(0, 0, 552, 941);
    const marks = layers[pose]
      ? drawZeus(ctx, layers[pose], pose, t, age, poses[pose])
      : poses[pose];
    const {
      eyes,
      hand: [x, y],
      crown,
      spear: [sx, sy] = [355, 99],
      chest: [cx, cy] = [365, 480],
    } = marks;
    const color = gold ? "#ffaf31" : "#51beff";

    ctx.globalCompositeOperation = "lighter";
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.3);
    for (const [a, b] of eyes)
      flare(ctx, a, b, active ? 25 : 15, color, 0.35 + 0.55 * pulse);
    flare(ctx, ...crown, 24 + 8 * pulse, color, 0.78);
    flare(ctx, x, y, (gold ? 92 : 66) + pulse * 38, color, 0.64);
    orbit(ctx, x, y, t, gold ? 96 : 78, color);
    // The ball is a moving light source, separate from the fingertips.
    flare(ctx, x, y, 32 + 7 * pulse, color, 1);
    if (!gold) {
      for (let i = 0; i < 4; i++) {
        const a = t * 1.4 + (i * Math.PI) / 2;
        bolt(
          ctx,
          x,
          y,
          x + Math.cos(a) * 57,
          y + Math.sin(a) * 50,
          t,
          i * 2,
          color,
        );
      }
    }
    if (active) {
      const reach = Math.min(1, age * 4);
      for (let i = 0; i < 3; i++) {
        const ty = gold ? 0 : 450 + 200 * Math.sin(t * 3 + i * 2);
        const tx = gold ? 420 + 125 * Math.cos(t + i * 2) : 520;
        const originX = gold ? sx : x,
          originY = gold ? sy : y;
        bolt(
          ctx,
          originX,
          originY,
          originX + (tx - originX) * reach,
          originY + (ty - originY) * reach,
          t,
          i * 92,
          color,
        );
      }
    }
    if (gold) {
      flare(ctx, sx, sy, 85 + 25 * pulse, color, 0.6);
      orbit(ctx, sx, sy, t * 1.5, 79, color);
      bolt(ctx, x, y, cx, cy, t, 3, color);
    }
    for (let i = 1; i <= 40; i++) {
      const p = (t * (active ? 0.43 : 0.21) + i * 0.618) % 1;
      const angle = i * 31 + t * 0.42;
      const radius = (active ? 245 : 145) * p;
      flare(
        ctx,
        x + Math.cos(angle) * radius,
        y + Math.sin(angle) * radius - 125 * p * p,
        3 + (i % 6),
        color,
        Math.sin(p * Math.PI),
      );
    }
  }
  function motion() {
    cancelAnimationFrame(raf);
    ctx?.clearRect(0, 0, 552, 941);
    if (ctx && !reduce.matches) raf = requestAnimationFrame(paint);
  }
  function show(next) {
    if (next === pose) return;
    pose = next;
    started = performance.now();
    machine.dataset.pose = pose;
  }
  reduce.addEventListener("change", motion);
  motion();
  return {
    show,
    destroy() {
      cancelAnimationFrame(raf);
      reduce.removeEventListener("change", motion);
      scene.remove();
      delete machine.dataset.pose;
    },
  };
}
