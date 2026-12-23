// Artwork coordinates in a 640-unit square. Both the Pixi atlas and the
// accessible round viewer use the same crops, including the wing tips.
export const relics = [
  "Heart",
  "Emerald",
  "Star",
  "Moon",
  "Flame",
  "Eagle",
  "Orrery",
  "Sandal",
  "Sun",
];
const crops = [
  [12, 4, 207],
  [217, 0, 204],
  [424, 0, 212],
  [10, 205, 188],
  [211, 204, 202],
  [425, 205, 200],
  [1, 394, 216],
  [200, 392, 220],
  [410, 392, 225],
];
const clips = [
  "0,0 100,0 100,80 62,96 55,98 45,96 0,80",
  null,
  null,
  "0,0 44,0 55,3 100,0 100,100 63,100 57,97 46,100 0,100",
  "0,0 100,0 100,91 76,91 57,100 43,100 0,90",
  "0,0 100,0 100,91 65,91 56,100 47,100 39,91 0,91",
  "0,0 100,0 100,72 92,100 0,100",
  "0,0 30,0 52,8 67,0 100,0 100,36 91,57 100,61 100,100 0,100 0,76 11,55 0,30",
  "0,12 33,0 50,5 61,0 100,0 100,100 0,100 0,42 9,29",
].map((c) => c && c.split(" ").map((pair) => pair.split(",").map(Number)));
export function pack(ctx, image) {
  crops.forEach(([x, y, w], i) => {
    const scale = image.width / 640;
    ctx.save();
    ctx.translate(240 * i, 0);
    if (clips[i]) {
      ctx.beginPath();
      for (const [a, b] of clips[i]) ctx.lineTo(a * 2.4, b * 2.4);
      ctx.closePath();
      ctx.clip();
    }
    ctx.drawImage(
      image,
      x * scale,
      y * scale,
      w * scale,
      w * scale,
      0,
      0,
      240,
      240,
    );
    ctx.restore();
  });
}
export function relic(id) {
  const [x, y, w] = crops[id - 1],
    clip = clips[id - 1];
  const mask = clip
    ? "clip-path:polygon(" +
      clip.map(([a, b]) => a + "% " + b + "%").join(",") +
      ")"
    : "";
  return `<span class="relic" role="img" aria-label="${relics[id - 1]}" style="background-size:${64000 / w}%;background-position:${(x * 100) / (640 - w)}% ${(y * 100) / (640 - w)}%;${mask}"></span>`;
}
export function charge(frame) {
  const count = frame.collected || 0;
  return `<div class="focusGem">${relic(frame.charged)}</div><strong>${frame.freeSpin ? 6 : 3}× ${relics[frame.charged - 1]}</strong><div class="sigils" aria-label="${count} of 6">${Array.from({ length: 6 }, (_, i) => `<i class="${i < count ? "lit" : ""}"></i>`).join("")}</div><small>${frame.freeSpin ? "Free spin " + frame.freeSpin + " / 4" : Math.min(count, 6) + " / 6 collected"}</small>`;
}
