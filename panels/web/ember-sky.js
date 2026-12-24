// Artwork coordinates in ember-palace.webp, with units normalized to 1080×608.
const colors = {
  festival: ["#ffcf53", "#ff8638", "#fff7b5"],
  jackpot: ["#ff4576", "#ffbe47", "#ff9eec"],
  multiple: ["#60ebff", "#769cff"],
};

function halo(c, x, y, r, color, alpha) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color + "00");
  c.globalAlpha = Math.min(1, alpha);
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// Animate the jet from the basket upward. The lower silk catches the
// reflected light for longer than the tips of the flames.
function burner(c, x, y, scale, t, boost) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  const puff = (0.5 + 0.5 * Math.sin(2.4 * t)) ** 3;
  const heat = 0.42 + 0.37 * puff + 0.08 * Math.sin(t * 22) + boost * 0.72;
  halo(c, 0, -34, 81, "#ff5a09", 0.54 * heat);
  halo(c, 0, -18, 32, "#ff9b23", 0.78 * heat);
  for (let i = -1; i <= 1; i++) {
    const sway = 2 * Math.sin(t * 14 + i) + Math.sin(t * 28 + i);
    const h =
      (22 + heat * 21 + 3 * Math.sin(t * 18 + i)) * (1 - 0.32 * Math.abs(i));
    const w = 4 + heat * 2;
    const flame = c.createLinearGradient(0, 0, 0, -h);
    flame.addColorStop(0, "#c9ffff");
    flame.addColorStop(0.28, "#fff8ae");
    flame.addColorStop(0.58, "#ff9922");
    flame.addColorStop(1, "#ff520000");
    c.globalAlpha = i === 0 ? 0.96 : 0.72;
    c.fillStyle = flame;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-w, -7, -w + sway, -h * 0.6, i * 9 + sway, -h);
    c.bezierCurveTo(w + sway, -h * 0.55, w, -7, 0, 0);
    c.fill();
  }
  c.fillStyle = "#ffcc61";
  for (let i = 0; i < 23; i++) {
    const age = (t * (0.59 + (i % 5) * 0.13) + i * 0.618) % 1;
    const dx = (Math.sin(i * 37) * 31 + Math.sin(i + 5 * t) * 4) * age;
    c.globalAlpha = Math.min(1, (1 - age) * heat);
    c.fillRect(dx, -8 - age * (59 + i * 2), 1.3, 2.7);
  }
  c.restore();
}

// Each shell traces a comet, then fans out with radial drag and gravity.
// The same timeline drives the distant shells and the host's close sparks.
function shell(c, x, y, r, age, color, seed) {
  if (age < 0 || age >= 1) return;
  const brightness = c.globalAlpha;
  c.save();
  c.translate(x, y);
  c.scale(r / 100, r / 100);
  c.lineCap = "round";
  c.globalCompositeOperation = "lighter";
  c.strokeStyle = color;
  if (age < 0.2) {
    const u = 1 - age * 5;
    const sign = seed % 2 ? 1 : -1;
    for (let k = 0; k < 12; k++) {
      const a = u + k * 0.019,
        b = a + 0.02;
      c.globalAlpha = brightness * (1 - k / 12) ** 2;
      c.lineWidth = 2.7;
      c.beginPath();
      c.moveTo(sign * 25 * a, 155 * a * a);
      c.lineTo(sign * 25 * b, 155 * b * b);
      c.stroke();
    }
    halo(c, sign * 25 * u, 155 * u * u, 11, "#fff9ac", brightness);
  } else {
    const t = (age - 0.2) / 0.8;
    halo(c, 0, 0, 125, color, brightness * 0.52 * (1 - t) ** 2);
    halo(c, 0, 0, 45, "#fff4c4", brightness * (1 - t) ** 9);
    for (let i = 0; i < 58; i++) {
      const a = i * 2.4 + seed * 0.83;
      const velocity = 62 + ((i * 31 + seed * 7) % 47);
      const vx = velocity * Math.cos(a),
        vy = velocity * Math.sin(a);
      const fade =
        brightness * (1 - t * t) * (0.8 + 0.2 * Math.sin(t * 42 + i));
      let x = 0,
        y = 0;
      for (let trail = 3; trail >= 0; trail--) {
        const s = Math.max(0, t - trail * 0.042);
        const reach = 1 - Math.exp(-4.3 * s);
        const nx = vx * reach + 9 * s * s,
          ny = vy * reach + 66 * s * s;
        if (trail < 3) {
          c.globalAlpha = fade * (0.9 - 0.32 * trail);
          c.lineWidth = (1.8 - 0.47 * trail) * (1 - 0.55 * t);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(nx, ny);
          c.stroke();
        }
        x = nx;
        y = ny;
      }
      c.globalAlpha = fade;
      c.fillStyle = i % 4 ? "#fffadc" : color;
      c.beginPath();
      c.arc(x, y, 1.65 - 0.95 * t, 0, 2 * Math.PI);
      c.fill();
    }
  }
  c.restore();
}

export function handSparks(c, kind, p) {
  const positions = [
    [300, 242],
    [1100, 492],
    [920, 170],
    [210, 788],
    [515, 194],
    [1190, 857],
  ];
  const count = kind === "jackpot" ? 6 : kind === "festival" ? 4 : 2;
  for (let i = 0; i < count; i++) {
    const [x, y] = positions[i];
    shell(
      c,
      x,
      y,
      265,
      (p - (i * 0.38) / count) * 1.65,
      colors[kind][i % 2],
      i,
    );
  }
}

const distant = [
  [864, 96, 100],
  [253, 333, 61],
  [711, 84, 53],
  [112, 403, 49],
  [930, 146, 58],
];
const finale = [
  [251, 341, 75],
  [847, 107, 128],
  [103, 395, 64],
  [715, 86, 71],
  [942, 149, 75],
  [205, 404, 86],
  [779, 144, 96],
];
const canopy = [
  [924, 164, 153],
  [434, 249, 110],
  [112, 150, 129],
  [856, 448, 112],
  [508, 109, 123],
];

export function createSky() {
  const canvas = document.createElement("canvas");
  canvas.className = "emberSky";
  canvas.setAttribute("aria-hidden", "true");
  const c = canvas.getContext("2d");
  let compact;
  function place(parent, small) {
    compact = small;
    parent.prepend(canvas);
    canvas.width = small ? 720 : 1620;
    canvas.height = small ? 405 : 912;
  }
  function paint(t, kind, p, still) {
    if (!c) return;
    c.setTransform(canvas.width / 1080, 0, 0, canvas.height / 608, 0, 0);
    c.clearRect(0, 0, 1080, 608);
    if (still) return;
    const boost = kind ? Math.sin(Math.PI * p) : 0;
    if (!compact) {
      burner(c, 166, 295, 1, t, boost);
      burner(c, 972, 253, 0.36, t + 0.7, boost);
    }
    const positions = compact ? canopy : distant;
    const clock = t / 3.1;
    const index = Math.floor(clock) % positions.length;
    c.globalAlpha = 0.78;
    shell(
      c,
      ...positions[index],
      clock % 1,
      index % 2 ? "#ffad65" : "#ffda87",
      index,
    );
    c.globalAlpha = 1;
    if (!kind) return;
    const shots = compact ? canopy : finale;
    const count =
      kind === "jackpot" ? shots.length : kind === "festival" ? 4 : 2;
    const palette = colors[kind];
    for (let i = 0; i < count; i++) {
      const start = (0.43 * i) / (count - 1);
      shell(
        c,
        ...shots[i],
        (p - start) / 0.57,
        palette[i % palette.length],
        i + 1,
      );
    }
  }
  return { place, paint, destroy: () => canvas.remove() };
}
