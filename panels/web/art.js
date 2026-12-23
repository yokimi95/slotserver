// Original five-colour pixel glyphs. Each row describes one horizontal strip.
const sprites = [
  [
    "    yy    ",
    "   ywwy   ",
    "   ywwy   ",
    "yyywwwwyyy",
    " ywwwwwyo ",
    "  ywwwyo  ",
    "  ywwyyo  ",
    "  yyyoyo  ",
    " yyoo ooo ",
    " oo    oo ",
  ],
  [
    "   gggg   ",
    "    gg gg ",
    "   g  g   ",
    "  g   g   ",
    " rrr  g   ",
    "rwwrr rrr ",
    "rwrrdrwwrr",
    " rrd rwrrd",
    "  d   rrd ",
    "          ",
  ],
  [
    "          ",
    "  cccccc  ",
    " cwwccwwc ",
    "cwccwwcccb",
    "bcccccccbb",
    " bcccccbb ",
    "  bcccbb  ",
    "   bcbb   ",
    "    bb    ",
    "          ",
  ],
  [
    "  pppppppp",
    " pwwwwwwpp",
    " pppppppv ",
    " pp   ppv ",
    "     ppv  ",
    "    ppv   ",
    "   ppv    ",
    "  pwpv    ",
    "  ppv     ",
    "          ",
  ],
  [
    "          ",
    "    yy    ",
    "g   yy   g",
    "gy  ww  yg",
    "gyywwwwyyg",
    " gyyrcryg ",
    " gywwwyyg ",
    "  oooooo  ",
    "  yyyyyy  ",
    "          ",
  ],
];
const palette = {
  y: "#ffdb4d",
  o: "#ff8329",
  w: "#fffbe4",
  r: "#ff4168",
  g: "#39efaf",
  d: "#a71254",
  c: "#4eeaff",
  b: "#357bff",
  p: "#ed8aff",
  v: "#a947f5",
};
export const symbols = sprites.map((sprite) => {
  let paths = {};
  sprite.forEach((line, y) =>
    [...line].forEach((key, x) => {
      if (palette[key])
        paths[key] = (paths[key] || "") + "M" + x + " " + y + "h1v1h-1z";
    }),
  );
  return (
    '<svg aria-hidden="true" viewBox="0 0 10 10" shape-rendering="crispEdges">' +
    Object.entries(paths)
      .map(([key, d]) => '<path fill="' + palette[key] + '" d="' + d + '"/>')
      .join("") +
    "</svg>"
  );
});
