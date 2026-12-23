// Decorative canvas behind the reels. All events come from round playback.
const TAU = Math.PI * 2;
const { sin, cos } = Math;
function shape(c, path, fill, stroke, width = 1) {
  const p = new Path2D(path);
  if (fill) {
    c.fillStyle = fill;
    c.fill(p);
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(p);
  }
}
function disc(c, x, y, r, fill, ry = r) {
  c.beginPath();
  c.ellipse(x, y, r, ry, 0, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}
function ramp(c, x, y, u, v, ...colors) {
  const g = c.createLinearGradient(x, y, u, v);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function light(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, "white");
  g.addColorStop(0.18, color);
  g.addColorStop(1, color + "00");
  disc(c, x, y, r, g);
}

function pilot(c, t, drive, cheer) {
  const ink = "#130e44",
    gold = "#ff9a29",
    aqua = "#71faff";
  const suit = (x, w) =>
    ramp(
      c,
      x,
      0,
      x + w,
      0,
      "#6978c2",
      "#edfaff",
      "#ffffff",
      "#adbdea",
      "#534886",
    );
  const drift = sin(t * 1.7),
    pitch = sin(t * 1.7 - 0.5);
  // Backpack tether bends as the pilot accelerates.
  shape(
    c,
    `M-310 170 Q -160 ${240 + drift * 20} -132 116 T-43 8`,
    null,
    ink,
    10,
  );
  shape(
    c,
    `M-310 170 Q -160 ${240 + drift * 20} -132 116 T-43 8`,
    null,
    "#6dbbe8",
    4,
  );
  c.rotate(0.22 + 0.07 * pitch + 0.28 * drive - 0.23 * cheer);
  c.translate(0, drift * 10 - 18 * drive - 26 * cheer);
  // Two independently hinged boots and thruster cones.
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 22, 34);
    c.rotate(0.18 - side * 0.21 + 0.18 * sin(2 * t + side));
    shape(c, "M-18 0H18V43Q0 53-19 42Z", suit(-19, 37), ink, 3);
    c.translate(0, 41);
    c.rotate(0.23 + 0.23 * sin(t * 2 + side));
    const jet = 22 + 61 * drive + 28 * cheer + 7 * sin(31 * t + side);
    shape(
      c,
      `M-14 43 Q-22 65 0 ${48 + jet} Q18 65 13 43Z`,
      ramp(c, 0, 45, 0, 50 + jet, "#ffffff", "#26f3ff", "#4f42ff00"),
    );
    light(c, 0, 48, 19 + drive * 13, "#41ddff");
    shape(c, "M-18 0H16L17 20Q38 24 35 41L-18 45Z", suit(-16, 50), ink, 3);
    shape(c, "M-19 6H16V15H-19Z", gold);
    shape(c, "M-18 37H34V46H-18Z", ink);
    c.restore();
  }
  shape(c, "M-68 -51Q-91 -48 -79 29L-56 47H-13V-53Z", suit(-85, 60), ink, 4);
  shape(c, "M-80 -27H-63V17H-79Z", gold, ink, 2);
  function arm(side) {
    c.save();
    c.translate(43 * side, -22);
    const wave = side > 0 ? cheer : 0;
    c.rotate(
      -side * (0.95 + 0.25 * sin(t * 2 + side) + drive * 0.36 + wave * 1.1),
    );
    shape(c, "M-19 4Q-18 -23 7 -19Q24 -17 18 38H-17Z", suit(-19, 38), ink, 3);
    shape(c, "M-18 4H19V14H-18Z", gold);
    c.translate(0, 36);
    c.rotate(-side * (0.48 + 0.27 * cos(t * 2 + side) + wave * 0.42));
    disc(c, 0, 0, 16, ink);
    shape(c, "M-16 0H16L18 32H-17Z", suit(-16, 32), ink, 3);
    c.translate(0, 33);
    c.rotate(0.22 * sin(t * 3) + wave * 0.4 * sin(t * 12));
    shape(
      c,
      "M-13 0Q-22 15-11 26Q-4 36 11 28Q18 26 15 13Q31 8 19 5L12 4Z",
      suit(-19, 42),
      ink,
      3,
    );
    shape(c, "M-17 -6H17V4H-17Z", gold, ink, 2);
    c.restore();
  }
  arm(1);
  shape(
    c,
    "M-49 -33Q-45 -58 32 -48Q60 -45 43 45Q0 58-42 44Z",
    suit(-40, 91),
    ink,
    4,
  );
  shape(c, "M-43 26Q0 34 43 26V42Q0 53-43 42Z", ink);
  shape(c, "M-18 -21H36V18H-18Z", ink, "#a49dcf", 3);
  shape(c, "M-11 -14H29V0H-11Z", aqua);
  for (let i = 0; i < 3; i++)
    disc(c, -7 + i * 14, 9, 4, [gold, "#ff4571", aqua][i]);
  arm(-1);
  c.translate(6, -78);
  c.rotate(-0.27 + 0.14 * sin(t * 1.8 - 0.7) - 0.22 * cheer);
  disc(c, 0, 43, 49, ink, 12);
  disc(c, 0, 0, 67, ink);
  disc(c, 0, -1, 64, suit(-65, 130));
  const glass = ramp(
    c,
    0,
    -47,
    0,
    44,
    "#224fc5",
    "#11286b",
    "#140e45",
    "#d45be4",
    "#ff9960",
  );
  disc(c, 12, 0, 54, ink, 49);
  disc(c, 12, -1, 51, glass, 45);
  shape(c, "M-34 -13 Q-4 -55 49 -24 Q0 -63 -34 -13", "#beffff");
  shape(c, "M-34 12Q4 48 58 11Q13 62-34 12", "#8afaff7a");
  for (const x of [5, 34])
    disc(
      c,
      x,
      0,
      4.5,
      aqua,
      10 * (0.2 + 0.8 * Math.min(1, Math.abs(sin(t * 0.85)) * 10)),
    );
  disc(c, -53, 6, 18, ink, 24);
  disc(c, -54, 5, 14, gold, 20);
  disc(c, -54, 5, 7, "#ffefad", 10);
  shape(c, "M-49 -39L-65 -71", null, "#a2caee", 4);
  light(c, -65, -71, 11, "#ff5369");
}

function ship(c, t, wind) {
  const hull = "#16142c",
    trim = "#ffd078";
  c.rotate(0.078 * sin(t * 1.85) + wind * 0.055);
  shape(
    c,
    "M-113 -51L112 -43L82 -4L-68 0Q-97 -11-113 -51",
    ramp(c, 0, -46, 0, 0, "#8b4320", "#391e26", hull),
    trim,
    2,
  );
  shape(
    c,
    "M-109 -42Q0 -22 105 -37M-92 -25Q-13 -8 94 -25M65 -38L142 -82",
    null,
    trim,
    3,
  );
  for (let i = -4; i <= 4; i++)
    disc(c, i * 18, -23 + cos(i * 0.45) * 3, 3.5, trim);
  for (const [x, h] of [
    [-67, 133],
    [57, 147],
    [-7, 196],
  ]) {
    c.save();
    c.translate(x, -43);
    c.scale(h / 196, h / 196);
    shape(c, "M-5 0L-2 -196H2L5 0", hull, trim, 1.5);
    shape(c, "M-68 0L0 -176L65 0M-54 0L0 -151L46 0", null, "#402838", 1.6);
    for (let i = 0; i < 3; i++) {
      const y = -162 + i * 51,
        w = 29 + 10 * i;
      const billow = 10 + wind * 14 + 4 * sin(3 * t + x + i);
      const sail = ramp(
        c,
        -w,
        0,
        w,
        0,
        "#ac4b1e",
        "#ffb74e",
        "#fff3ab",
        "#ffc369",
        "#a53715",
      );
      shape(
        c,
        `M${-w} ${y}h${w * 2}q${-billow} 20 6 44q${-w} 12 ${-2 * w - 11} 0q${billow} -21 5 -44`,
        sail,
        "#622315",
        1.4,
      );
      shape(c, `M${-w - 6} ${y}h${2 * w + 12}`, null, hull, 3);
      shape(
        c,
        `M-4 ${y}q${-billow * 0.4} 20 -1 48h11q${-billow * 0.36} -22 0 -48`,
        "#d03923",
      );
    }
    const f = sin(t * 6 + x) * 6;
    shape(
      c,
      `M1 -194Q21 ${-201 + f} 54 ${-188 - f}L36 -184L50 ${-174 - f}Q30 ${-185 + f} 1 -175Z`,
      "#ee3b40",
      "#ffb558",
      1,
    );
    c.restore();
  }
  light(c, -102, -52, 15, "#ffa633");
}

function harbor(c, t, drive, fleet, strike) {
  const x = 1106,
    y = 162;
  c.save();
  c.translate(x, y);
  c.rotate(0.23 * sin(t * 1.1));
  shape(
    c,
    "M0 -7L-610 -140V114L0 6Z",
    ramp(c, 0, 0, -610, 0, "#ffde88ac", "#f9bd501f", "#ffc35200"),
  );
  c.restore();
  light(c, x, y, 33 + 16 * cos(t * 2.2), "#ffba43");
  if (strike > 0) {
    c.save();
    c.globalAlpha = strike;
    c.shadowColor = "#80ffff";
    c.shadowBlur = 20;
    shape(
      c,
      "M126 36L172 99L163 116L215 161L196 165L266 236L230 222L292 320M197 163L137 161L110 198L66 203",
      null,
      "#afffff",
      4,
    );
    c.restore();
  }
  c.beginPath();
  for (let i = 0; i < 105; i++) {
    const y = (i * 139 + t * (320 + (i % 7) * 47)) % 700;
    const x = (i * 257 - y * 0.27 + 1200) % 1200;
    c.moveTo(x, y);
    c.lineTo(x - 5, y + 18);
  }
  c.strokeStyle = "#a8e6ff42";
  c.lineWidth = 1 + drive;
  c.stroke();
  if (fleet) {
    for (const [x, z] of [
      [45, 0.38],
      [942, 0.5],
      [1114, 0.65],
    ]) {
      c.save();
      c.globalAlpha = fleet;
      c.translate(
        x + 150 * (1 - fleet) + 12 * sin(t),
        511 + 32 * z + 5 * sin(t * 2 + x),
      );
      c.scale(z, z);
      ship(c, t + x, 1);
      c.restore();
    }
  }
  c.save();
  c.translate(144 + 20 * sin(0.72 * t) + drive * 14, 522 + sin(t * 1.85) * 12);
  c.scale(1.04, 1.04);
  ship(c, t, drive);
  c.restore();
  // Rolling water and spray occlude the hull at the waterline.
  for (let i = 0; i < 3; i++) {
    const points = [];
    for (let x = 0; x <= 1200; x += 6) {
      const phase = x * 0.026 + t * (1.85 + i * 0.3) + i * 2.1;
      points.push([
        x,
        510 + i * 47 + 12 * sin(phase) + 6 * cos(phase * 2 + 1.5),
      ]);
    }
    const crest = "M" + points.join("L");
    shape(
      c,
      crest + "L1200 710H0Z",
      ramp(c, 0, 500 + i * 47, 0, 680, "#1099acac", "#01254bcc", "#05142e"),
    );
    shape(c, crest, null, "#adffff80", 2);
  }
  for (let i = 0; i < 40; i++) {
    const p = (t * (1 + (i % 5) * 0.17) + i * 0.619) % 1;
    disc(
      c,
      233 + p * (22 + (i % 9) * 7),
      515 - (18 + drive * 48 + (i % 4) * 8) * 4 * p * (1 - p),
      2.5 * (1 - p),
      "#ddffff",
    );
  }
}

function cosmos(c, t, travel, drive, cheer) {
  for (let i = 1; i <= 152; i++) {
    const angle = i * 2.4;
    const depth = (travel * (1 + (i % 6) * 0.12) + i * 0.618) % 1;
    const r = 70 + depth ** 2 * 790;
    const x = 600 + r * cos(angle),
      y = 350 + r * sin(angle);
    if (x < 0 || y < 0 || x > 1200 || y > 700) continue;
    const length = 2 + drive * depth ** 2 * 110;
    c.strokeStyle = i % 2 ? "#ffd1f5" : "#a8eeff";
    c.lineWidth = 1 + depth * 1.5;
    c.globalAlpha = 0.9 * sin(depth * Math.PI);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - length * cos(angle), y - length * sin(angle));
    c.stroke();
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {
    const s = (t * 0.19 + i * 0.37) % 1;
    const x = 1280 - 1450 * s,
      y = -100 + i * 90 + 380 * s;
    shape(
      c,
      `M${x} ${y}l143 -37`,
      null,
      ramp(c, x, y, x + 143, y - 37, "#eaffff", "#33beff00"),
      3,
    );
    light(c, x, y, 10, "#c1eeff");
  }
  c.save();
  c.translate(
    135 + 11 * sin(t * 0.92) + drive * 9,
    310 + 16 * sin(t * 1.4) - drive * 32,
  );
  c.scale(0.91, 0.91);
  pilot(c, t, drive, cheer);
  c.restore();
}
export function scenery(machine, sea) {
  const canvas = document.createElement("canvas");
  canvas.className = "landscape";
  canvas.setAttribute("aria-hidden", "true");
  const resolution = machine.clientWidth < 720 ? 1 : 1.5;
  canvas.width = 1200 * resolution;
  canvas.height = 700 * resolution;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.scale(resolution, resolution);
  c.lineJoin = "round";
  c.lineCap = "round";
  machine.append(canvas);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame,
    last = 0,
    t = 0,
    travel = 0,
    drive = 0,
    hit = 0,
    fleet = 0;
  let state = "idle";
  function draw(now) {
    if (!canvas.isConnected) return;
    const still = reduced.matches;
    if (!still) frame = requestAnimationFrame(draw);
    const elapsed = now - last;
    if (!still && elapsed < 32) return;
    const dt = still ? 0 : Math.min(0.07, elapsed / 1000);
    last = now;
    t += dt;
    drive +=
      (Number(state === "spin" || state === "fleet") - drive) *
      (1 - Math.exp(-6 * dt));
    hit = Math.max(0, hit - dt * 1.25);
    travel += dt * (0.075 + 0.72 * drive);
    fleet = still
      ? Number(state === "fleet")
      : Math.max(
          0,
          Math.min(1, fleet + (state === "fleet" ? 1 : -1) * dt * 1.35),
        );
    c.clearRect(0, 0, 1200, 700);
    if (sea) harbor(c, t, drive, fleet, hit);
    else cosmos(c, t, travel, drive, sin(hit * Math.PI));
  }
  function start() {
    cancelAnimationFrame(frame);
    if (reduced.matches) hit = drive = 0;
    draw(performance.now());
  }
  reduced.addEventListener("change", start);
  start();
  return {
    show(next) {
      state = next;
      machine.dataset.scene = state;
      if (reduced.matches) start();
    },
    win() {
      if (!reduced.matches) hit = 1;
    },
    destroy() {
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", start);
      canvas.remove();
      delete machine.dataset.scene;
    },
  };
}
