import { createSky, handSparks } from "./ember-sky.js";

// Local coordinates in the 1122 × 1402 festival portrait. The shoulder,
// elbow and wrist form a chain so the balloon tracks the open palm.
const parts = {
  hair: "M650 275 L744 237 770 296 1122 293 V820 H951 L927 715 904 568 858 511 719 476Z",
  body: "M0 1402 V947 L295 882 282 793 272 672 296 646 315 432 537 435 554 413 566 384 675 309 705 431 742 490 844 524 Q900 535 917 734 L1000 940 853 1030 941 1402Z",
  head: "M370 0H890V310L764 292 693 326 667 339 Q632 385 558 407 L534 432H370Z",
  arm: "M177 612 L273 586 322 690 Q359 660 405 679 Q436 736 405 829 Q380 861 319 881 L170 860Z",
  hand: "M0 386H270L285 597Q254 639 189 643H0Z",
};
// Cache only the visible bounds for each layer.
const bounds = {
  hair: [650, 237, 472, 583],
  body: [0, 309, 1000, 1093],
  head: [370, 0, 520, 432],
  arm: [170, 586, 266, 329],
  hand: [0, 386, 285, 257],
};
function cut(image, path, [x, y, width, height]) {
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const c = layer.getContext("2d");
  c.translate(-x, -y);
  c.clip(new Path2D(path));
  c.drawImage(image, 0, 0);
  return { layer, x, y };
}

function joint(parent, x, y, angle) {
  return parent.translate(x, y).rotate(angle).translate(-x, -y);
}

function eyelids(c, amount) {
  if (amount <= 0) return;
  for (const [x, y, w, h] of [
    [494, 266, 22, 10],
    [574, 243, 26, 12],
  ]) {
    c.save();
    c.translate(x, y);
    c.rotate(-0.28);
    c.scale(w, h);
    const shade = c.createLinearGradient(0, -1.3, 0, 1);
    shade.addColorStop(0, "#9b422a");
    shade.addColorStop(0.73, "#e49971");
    shade.addColorStop(1, "#bd6447");
    c.fillStyle = shade;
    c.beginPath();
    c.moveTo(-1, 0.26);
    c.quadraticCurveTo(-0.12, -2.35, 1, 0);
    c.quadraticCurveTo(0, -2.35 + 4.3 * amount, -1, 0.26);
    c.fill();
    c.beginPath();
    c.moveTo(-1, 0.26);
    c.quadraticCurveTo(0, -2.35 + 4.3 * amount, 1, 0);
    c.lineWidth = 0.3;
    c.strokeStyle = "#311111";
    c.stroke();
    c.restore();
  }
}

const pulse = (t, center, width) =>
  (1 + Math.cos(Math.PI * Math.min(1, Math.abs(t - center) / width))) / 2;

// Glints follow the same joints as the jewels, starting at the raised hand.
function glint(c, matrix, x, y, strength) {
  if (strength <= 0) return;
  c.save();
  c.setTransform(matrix);
  c.translate(x, y);
  c.rotate(0.7 * strength);
  c.scale(strength, strength);
  c.globalCompositeOperation = "lighter";
  c.fillStyle = "#ffffcc";
  c.shadowBlur = 12;
  c.shadowColor = "#ffad31";
  c.fill(new Path2D("M0 -45 Q4 -4 33 0 Q4 4 0 45 Q-4 4 -33 0 Q-4 -4 0 -45"));
  c.restore();
}

export function mountHost(panel) {
  const sky = createSky();
  const stage = document.createElement("div");
  stage.className = "festivalHost";
  stage.setAttribute("aria-hidden", "true");
  stage.innerHTML =
    '<canvas width="980" height="1092"></canvas><div class="palmLight"><i class="silk s10"></i><b></b></div>';
  const canvas = stage.firstChild,
    light = stage.lastChild,
    c = canvas.getContext("2d");
  const compact = matchMedia("(max-width: 900px)");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const main = panel.closest("main"),
    canopy = panel.querySelector(".emberCanopy");
  function place() {
    const parent = compact.matches ? canopy : main;
    sky.place(parent, compact.matches);
    parent.append(stage);
    canvas.width = compact.matches ? 560 : 980;
    canvas.height = (canvas.width * 1560) / 1400;
    motionChanged();
  }
  const image = new Image();
  let pieces,
    frame,
    disposed = false,
    action,
    last = -Infinity;
  function reset() {
    action = null;
    delete stage.dataset.cue;
    light.lastChild.textContent = "";
  }
  function paint(now) {
    if (disposed || !pieces || !stage.isConnected) return;
    const still = reduced.matches;
    if (!still) frame = requestAnimationFrame(paint);
    if (!still && now - last < 1000 / 40) return;
    last = now;
    if (action && (still || now >= action.end)) reset();
    const t = still ? 0 : now / 1000,
      p = action ? 1 - (action.end - now) / action.duration : 0;
    const kind = action?.kind;
    sky.paint(t, kind, p, still);
    const lift = pulse(p, 0.42, 0.42);
    const bow = pulse(p, 0.21, 0.21) - 0.65 * pulse(p, 0.57, 0.35);
    const wave = pulse(p, 0.5, 0.5) * Math.sin(p * 5 * Math.PI);
    const grand = kind === "jackpot",
      flight = kind === "festival";
    // A second, smaller wave follows the last group of rockets.
    const encore = grand
      ? pulse(p, 0.76, 0.23)
      : flight
        ? pulse(p, 0.72, 0.24)
        : 0;
    const breath = Math.sin(t * 1.97);
    const base = new DOMMatrix().translate(150, 140);
    const torso = joint(
      base.translate(0, 6 * breath - 23 * lift),
      630,
      1190,
      0.75 * Math.sin(t * 1.48) +
        (grand ? -3 * lift : flight ? -2 * bow : 3 * bow),
    );
    const head = joint(
      torso,
      617,
      398,
      2.6 * Math.sin(t * 1.64) +
        (grand ? 8 * lift - 4 * encore : flight ? -9 * bow : -6 * wave),
    );
    const elbow = joint(
      torso,
      319,
      787,
      3 * Math.sin(t * 1.96 - 0.4) +
        (grand
          ? 14 * lift + 8 * encore
          : flight
            ? 9 * lift - 4 * encore
            : 6 * wave),
    );
    const wrist = joint(
      elbow,
      231,
      602,
      4 * Math.sin(t * 2.15 - 0.9) +
        (grand ? 12 * wave : flight ? 16 * lift - 8 * encore : -15 * bow),
    );
    c.resetTransform();
    c.clearRect(0, 0, canvas.width, canvas.height);
    const scale = canvas.width / 1400;
    const camera = new DOMMatrix().scale(scale);
    function draw(part, matrix) {
      c.setTransform(camera.multiply(matrix));
      const { layer, x, y } = pieces[part];
      c.drawImage(layer, x, y);
    }
    // The lower locks remain behind her shoulder while the ends lift.
    c.setTransform(camera.multiply(torso));
    const locks = c.createLinearGradient(730, 375, 910, 640);
    locks.addColorStop(0, "#130f1c");
    locks.addColorStop(0.55, "#211723");
    locks.addColorStop(1, "#392336");
    c.fillStyle = locks;
    c.fill(
      new Path2D(
        "M685 332 Q723 460 877 477 Q945 500 914 701 L807 645 660 472Z",
      ),
    );
    draw(
      "hair",
      joint(
        torso,
        713,
        370,
        4 * Math.sin(t * 2.2) + 1.8 * Math.sin(t * 3.5) - 5 * lift,
      ),
    );
    draw("body", torso);
    draw("head", head);
    eyelids(
      c,
      still
        ? 0
        : Math.max(
            pulse(t % 4.6, 1.85, 0.105),
            pulse(t % 7.3, 4.52, 0.115),
            grand ? pulse(p, 0.29, 0.13) : 0,
          ),
    );
    if (lift > 0) {
      // Warm reflected light along both cheekbones as the lantern rises.
      c.save();
      c.globalCompositeOperation = "soft-light";
      c.globalAlpha = 0.6 * lift;
      for (const [x, y] of [
        [498, 298],
        [606, 277],
      ]) {
        const cheek = c.createRadialGradient(x, y, 0, x, y, 36);
        cheek.addColorStop(0, "#ff553d");
        cheek.addColorStop(1, "#ff785300");
        c.fillStyle = cheek;
        c.fillRect(x - 36, y - 36, 72, 72);
      }
      c.restore();
    }
    draw("arm", elbow);
    draw("hand", wrist);
    if (grand || flight) {
      glint(c, camera.multiply(wrist), 213, 574, pulse(p, 0.22, 0.15));
      glint(c, camera.multiply(torso), 712, 597, pulse(p, 0.45, 0.16));
      glint(c, camera.multiply(head), 648, 43, pulse(p, 0.66, 0.15));
      if (grand) glint(c, camera.multiply(wrist), 241, 584, encore);
    }
    const palm = wrist.transformPoint({ x: 131, y: 455 });
    const rise = flight ? 142 * lift : grand ? 75 * lift : 30 * lift;
    const balloonY = palm.y - 25 - 13 * Math.sin(t * 2.6) - rise;
    light.style.left = Math.max(300, palm.x) / 14 + "%";
    light.style.top =
      Math.max(compact.matches ? 419 : 371, balloonY) / 15.6 + "%";
    light.style.transform = `translate(-50%,-100%) scale(${1 + 0.1 * lift}) rotate(${3 * Math.sin(t * 1.5)}deg)`;
    if (action) {
      c.setTransform(camera);
      handSparks(c, kind, p);
    }
  }
  function motionChanged() {
    cancelAnimationFrame(frame);
    last = -Infinity;
    paint(performance.now());
  }
  image.onload = () => {
    if (disposed || !c) return;
    pieces = Object.fromEntries(
      Object.entries(parts).map(([name, path]) => [
        name,
        cut(image, path, bounds[name]),
      ]),
    );
    place();
    compact.addEventListener("change", place);
    reduced.addEventListener("change", motionChanged);
  };
  image.src = "/ember-host.webp";
  return {
    celebrate(kind, duration, label = "") {
      if (disposed || reduced.matches || !duration) return;
      stage.dataset.cue = kind;
      light.lastChild.textContent = label;
      if (label)
        light.lastChild.style.fontSize =
          Math.min(10, 42 / label.length) + "cqw";
      action = { kind, end: performance.now() + duration, duration };
    },
    reset,
    destroy() {
      disposed = true;
      cancelAnimationFrame(frame);
      compact.removeEventListener("change", place);
      reduced.removeEventListener("change", motionChanged);
      sky.destroy();
      stage.remove();
    },
  };
}
