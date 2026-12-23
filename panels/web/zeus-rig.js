// Joint locations and illustration boundaries in the original 1672 x 941 scene.
// Overlap the armor at each pivot so the surfaces behind it stay covered.
const rigs = {
  idle: {
    anchors: [
      [138, 770],
      [156, 315],
      [55, 487],
      [58, 733],
      [199, 723],
    ],
    head: "M-24 -30H451L449 193 350 217 398 303 310 329 259 281 241 321 150 301 122 345 35 327 -24 348Z",
    upper: "M-15 358 Q140 394 168 490L141 570 172 731 135 783 0 822H-15Z",
    fore: "M-20 657 Q55 590 137 647L165 671 205 656 273 759 231 804 101 860 17 864 -18 828Z",
    palm: "M178 680 L186 662 180 615 205 570 249 544 Q270 541 255 574L229 604 238 634 274 657 308 650 361 607 Q397 599 374 636L339 674 358 665 414 624 Q435 605 444 631 Q468 629 433 680L401 717 335 748 262 765 215 755 188 731Z",
  },
  cast: {
    shift: -84,
    anchors: [
      [110, 740],
      [188, 343],
      [90, 410],
      [128, 542],
      [268, 515],
    ],
    head: "M-18 -20H447L452 254 340 267 293 336 260 364 231 405 200 397 147 344 68 308 -18 303Z",
    upper: "M-20 314Q103 282 198 412L252 509 151 603 -20 677Z",
    fore: "M-12 502Q56 416 178 423L253 458 302 450 301 558 185 630 -16 706Z",
    palm: "M249 491L289 464 309 421 322 398 342 394 354 367 400 346 Q434 335 420 365L386 383 380 391 Q413 391 384 414L351 426 335 453 377 450Q402 452 380 475L337 483 330 521 372 545Q393 563 370 572L312 555 245 548Z",
  },
  solar: {
    anchors: [
      [226, 798],
      [162, 357],
      [87, 478],
      [61, 709],
      [111, 743],
    ],
    head: "M-22 68L182 69 274 187 224 227 227 276 256 313 238 348 160 363 121 406 -22 449Z",
    spear:
      "M200 238L312 123 330 52 438 -34 496 -20 392 114 361 161 391 288 352 461 246 393 278 309 270 222 295 161 221 238Z",
    upper: "M-16 462Q73 378 211 503L177 615 110 762 -16 813Z",
    fore: "M-16 631Q58 545 155 623L190 679 158 789 60 833 -20 812Z",
    palm: "M89 712L93 656 95 608Q114 601 122 637L132 680 146 693 193 665Q226 654 216 679L174 723 211 704 251 676Q273 670 266 695L255 710 Q292 693 267 732L242 758 174 781 125 788 95 771Z",
  },
};

// Compose rotations in the parent's local space. A forward reach brings the
// palm closer to the camera, while the elbow stays attached to the shoulder.
function joint(parent, [x, y], roll, pitch = 0, yaw = 0) {
  return parent.translate(x, y).rotate(pitch, yaw, roll).translate(-x, -y);
}
function project(matrix, [x, y]) {
  const p = matrix.transformPoint({ x, y });
  const scale = 1800 / (1800 - p.z);
  return [205 + (p.x - 205) * scale, 450 + (p.y - 450) * scale];
}
function layer(ctx, matrix, pivot, surface) {
  const [x, y] = pivot,
    [u, v] = project(matrix, pivot);
  const [ax, ay] = project(matrix, [x + 1, y]);
  const [bx, by] = project(matrix, [x, y + 1]);
  ctx.save();
  ctx.transform(ax - u, ay - v, bx - u, by - v, u, v);
  ctx.drawImage(surface, -x, -y);
  ctx.restore();
}

function surface() {
  const canvas = document.createElement("canvas");
  canvas.width = 570;
  canvas.height = 941;
  return canvas;
}

function piece(source, path, blur = 2) {
  const canvas = surface(),
    c = canvas.getContext("2d");
  c.filter = "blur(" + blur + "px)";
  c.fill(new Path2D(path));
  c.filter = "none";
  c.globalCompositeOperation = "source-in";
  c.drawImage(source, 0, 0);
  return canvas;
}

async function image(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

export async function prepareRig(pose) {
  const rig = rigs[pose];
  const [scene, armor] = await Promise.all([
    image(pose === "idle" ? "/nova.webp" : "/nova-" + pose + ".webp"),
    image("/armor-" + pose + ".webp"),
  ]);
  const source = surface();
  source.getContext("2d").drawImage(scene, 0, 0, 1672, 941);
  const body = surface(),
    c = body.getContext("2d");
  c.drawImage(armor, 0, 0);
  // Fill the reveal behind the crown with the ambient light of the scene.
  // Keep a strip of neck under the jaw as the head pivots.
  const sky = surface(),
    back = sky.getContext("2d");
  back.filter = "blur(22px)";
  back.drawImage(armor, -35, -40, 640, 1021);
  back.filter = "none";
  if (pose === "solar") {
    const sun = back.createRadialGradient(386, 54, 0, 386, 54, 240);
    sun.addColorStop(0, "#fff7ab");
    sun.addColorStop(0.4, "#ff9822dd");
    sun.addColorStop(1, "#fa6b0900");
    back.fillStyle = sun;
    back.fillRect(0, 0, 570, 340);
  }
  // A wider clearance at the moving tips keeps the original crown and
  // spear from showing through when they swing away from the rest pose.
  const clearance = {
    idle: "M-40 -50H456V213L360 270 283 299 195 279 118 304 -40 336Z",
    cast: "M-40 -40H500V285L363 316 293 385 220 418 143 329 -40 288Z",
    solar:
      "M-40 15L132 38 254 0 547 -70 415 224 409 344 353 428 278 347 139 337 -40 397Z",
  };
  if (pose === "cast") {
    const stars = back.createLinearGradient(270, 0, 438, 150);
    stars.addColorStop(0, "#112151");
    stars.addColorStop(1, "#142765");
    back.fillStyle = stars;
    back.fillRect(255, 0, 270, 307);
  }
  c.drawImage(piece(sky, clearance[pose], 12), 0, 0);
  // The sky outside the moving silhouette remains fixed.
  const backdrop = surface();
  backdrop.getContext("2d").drawImage(body, 0, 0);
  const boundary = {
    idle: "M-50 -40H387L355 260 502 381 404 527 384 671 420 731 620 815V995H-50Z",
    cast: "M-50 -40H393L267 300 228 432 272 507 246 690 305 760 620 855V995H-50Z",
    solar: "M-50 -40H357L302 269 402 514 427 728 620 836V995H-50Z",
  };
  const parts = { body: piece(body, boundary[pose], 26), backdrop };
  for (const key of ["head", "upper", "fore", "palm", "spear"]) {
    if (rig[key])
      parts[key] = piece(
        source,
        rig[key],
        key === "palm" ? 1 : key === "head" ? 6 : 3,
      );
  }
  return parts;
}

// Perspective rig: the torso carries the neck and both shoulders, and each
// wrist inherits the forearm rotation. The spring settles after each strike.
export function drawZeus(ctx, parts, pose, t, age, marks) {
  const rig = rigs[pose],
    [hip, neck, shoulder, elbow, wrist] = rig.anchors;
  const cast = pose === "cast",
    solar = pose === "solar";
  const cycle =
    t * (cast ? 3.9 : solar ? 2.95 : 2.15) + 0.17 * Math.sin(0.94 * t);
  const breath = Math.sin(cycle),
    sway = Math.sin(cycle - 0.78);
  const thrust =
    pose === "idle" ? 0 : Math.exp(-age * 4.1) * Math.cos(age * 10);
  // Overscan the portrait edges through the full range of the joints.
  const root = new DOMMatrix()
    .translate((rig.shift || 0) - 24, -28)
    .scale(1.06);
  const body = joint(
    root.translate(0, -8 * breath),
    hip,
    1.5 * sway - 3 * thrust,
    1.7 * breath,
    3 * sway,
  );
  const head = joint(
    body,
    neck,
    4.3 * Math.sin(cycle - 0.5) +
      1.5 * Math.sin(t * 1.45) +
      (cast ? -9 : 6) * thrust,
    4 * breath,
    6 * sway,
  );
  const arm = joint(body, shoulder, -2.7 * breath, 3 * sway, 1.5 * breath);
  const fore = joint(
    arm,
    elbow,
    -6 * Math.sin(cycle - 0.32) + 13 * thrust,
    4 * breath,
    cast ? -9 * sway : -3 * sway,
  );
  const palm = joint(
    fore,
    wrist,
    4 * Math.cos(cycle) + 7 * thrust,
    3 * breath,
    6 * breath,
  );
  const spearPivot = [298, 388];
  const spear = joint(body, spearPivot, 3.4 * sway - 8 * thrust, 5 * breath);

  ctx.save();
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.drawImage(parts.backdrop, rig.shift || 0, 0);
  layer(ctx, body, hip, parts.body);
  if (parts.spear) layer(ctx, spear, spearPivot, parts.spear);
  layer(ctx, head, neck, parts.head);
  layer(ctx, arm, shoulder, parts.upper);
  layer(ctx, fore, elbow, parts.fore);
  layer(ctx, palm, wrist, parts.palm);
  ctx.restore();
  const local = ([x, y]) => [x - (rig.shift || 0), y];
  return {
    eyes: marks.eyes.map((p) => project(head, local(p))),
    crown: project(head, local(marks.crown)),
    hand: project(palm, local(marks.hand)),
    spear: project(spear, [358, 83]),
    chest: project(body, [365, 480]),
  };
}
