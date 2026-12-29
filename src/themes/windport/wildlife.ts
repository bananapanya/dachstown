// Terrain positions use the 1536 × 512 cached panels, not screen pixels.
type Pen = CanvasRenderingContext2D;
type Habitat = "pasture" | "meadow" | "brook";

// Replace the painted silhouettes with nearby turf once, before the panels
// are split. The closest ewe straddles the pasture / mill boundary.
export function grazingGround(ctx: Pen, deer: boolean, millOffset = 0) {
  const patch = document.createElement("canvas");
  patch.width = 250;
  patch.height = 120;
  const brush = patch.getContext("2d")!;
  const stamp = (x: number, y: number, w: number, h: number, sx: number, sy: number, sw = w, sh = h) => {
    const pad = 6;
    brush.clearRect(0, 0, patch.width, patch.height);
    brush.drawImage(ctx.canvas, sx, sy, sw, sh, 0, 0, w, h);
    brush.save();
    brush.globalCompositeOperation = "destination-in";
    for (const [u, v] of [[w, 0], [0, h]]) {
      const mask = brush.createLinearGradient(0, 0, u, v);
      mask.addColorStop(0, "transparent");
      mask.addColorStop(pad / (u + v), "black");
      mask.addColorStop(1 - pad / (u + v), "black");
      mask.addColorStop(1, "transparent");
      brush.fillStyle = mask;
      brush.fillRect(0, 0, w, h);
    }
    brush.restore();
    ctx.drawImage(patch, x, y);
  };
  if (deer) {
    stamp(409, 204, 71, 62, 331, 206, 72, 22);
    stamp(338, 223, 133, 74, 562, 231, 117, 45);
    stamp(457, 238, 111, 68, 569, 240, 91, 36);
    return;
  }
  stamp(1536 + 1032, 222, 96, 51, 1536 + 953, 220, 75, 36);
  stamp(1536 + 1261, 189, 78, 43, 1536 + 1185, 192, 76, 34);
  stamp(3072 - 63, 228, 114, 58, 3072 + 55, 231, 86, 37);
  stamp(3072 - millOffset + 805, 247, 52, 38, 3072 - millOffset + 852, 269, 46, 23);
  stamp(3072 - millOffset + 1211, 233, 55, 40, 3072 - millOffset + 1166, 247, 44, 24);
  stamp(3072 - millOffset + 1273, 200, 48, 35, 3072 - millOffset + 1226, 216, 46, 23);
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));
export function forage(t: number) {
  // Walk a few steps, look up, graze, then turn back.
  const part = t % 10;
  const facing = t % 20 < 10 ? 1 : -1;
  const distance = clamp(part / 3);
  const raise = Math.min(clamp((part - 2.2) * 2), clamp((5.8 - part) * 1.5));
  return {
    facing,
    offset: (distance - 0.5) * facing,
    step: part < 3 ? Math.sin(part * Math.PI * 4) : 0,
    raise: Math.round(raise * 6) / 6,
    twitch: part % 2.3 < 0.22,
  };
}

const ink = "#49303b";
function grazer(ctx: Pen, t: number, x: number, y: number, travel: number,
  scale: number, kind: "ewe" | "stag" | "fawn") {
  const { facing, offset, step, raise, twitch } = forage(t);
  const wool = kind === "ewe";
  const coat = wool ? "#f7e8ce" : "#bd6329";
  const light = wool ? "#fffefa" : "#ef9a40";
  const dark = wool ? "#ad9290" : "#713b28";
  function rect(c: string, a: number, b: number, w: number, h: number) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(a), Math.round(b), w, h);
  }
  ctx.save();
  ctx.translate(Math.round(x + offset * travel), y);
  ctx.scale(facing * scale, scale);
  rect("#20274855", -11, 0, 23, 1);
  const belly = wool ? -6 : -10;
  for (const leg of [-1, 1]) {
    for (const side of [-1, 1]) {
      const hip = leg * 6 + side;
      const stride = side * leg * step;
      const knee = hip + stride * 1.5 - (leg < 0 ? 1 : 0);
      rect(side < 0 ? ink : dark, hip, belly - 1, 2, 2 - belly / 2);
      rect(side < 0 ? dark : coat, (hip + knee) / 2, belly / 2 - 2, 2, 3);
      rect(side < 0 ? dark : coat, knee, belly / 2, 1, -belly / 2);
      rect(ink, knee, -1 - (stride > 0.7 ? 1 : 0), 2, 2);
    }
  }
  ctx.translate(0, belly - Math.round(Math.abs(step)));
  rect(ink, -9, -8, 17, 9);
  rect(ink, -7, -10, 13, 12);
  rect(dark, -8, -8, 16, 9);
  rect(coat, -8, -8, 15, 7);
  rect(light, -6, -9, 12, 2);
  rect("#fff5da", -10, twitch ? -10 : -8, 3, 4);
  if (wool) {
    for (const i of [-7, -3, 1, 5]) {
      rect(light, i, i === -7 || i === 5 ? -9 : -11, 4, 4);
      rect("#e4cbb5", i, -3, 3, 3);
    }
    rect(light, -6, -6, 3, 2);
    rect(light, 2, -8, 3, 3);
  } else {
    rect("#fff1bf", -6, -1, 10, 2);
    for (let i = 0; i < 6; i++) rect("#fff7d6", i * 2 - 6, i % 2 ? -5 : -7, 1, 1);
  }
  // A neck in overlapping pixel rows keeps the head attached at every angle.
  const hx = wool ? 10 : 14 - raise * 4;
  const hy = (wool ? 2 : 6) - raise * (wool ? 10 : 18) + (twitch ? 1 : 0);
  for (let j = 0; j <= 8; j++) {
    const px = 6 + (hx - 7) * j / 8, py = -6 + (hy + 6) * j / 8;
    rect(dark, px - 2, py - 1, 5, 4);
    rect(coat, px - 1, py - 1, 4, 3);
  }
  ctx.translate(Math.round(hx), Math.round(hy));
  if (kind === "stag") {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 7; j++) rect(ink, side * (1 + j / 2), -4 - j, 1, 2);
      rect(dark, side, -11, 1, 5);
      rect(ink, side * 5, -12, 1, 4);
    }
  }
  rect(ink, -3, -4, 7, 7);
  rect(wool ? "#735355" : coat, -2, -3, 6, 5);
  rect(dark, -5, twitch ? -6 : -4, 4, 2);
  rect(light, -3, -5, 5, 2);
  rect("#fff3ce", 2, 1, 3, 2);
  rect("#211d2e", 4, 1, 2, 2);
  rect("#211d2e", 1, -2, 2, 2);
  ctx.restore();
}

export function herd(ctx: Pen, habitat: Habitat, t: number) {
  ctx.save();
  ctx.scale(900 / 1536, 300 / 512);
  if (habitat === "brook") {
    grazer(ctx, t * 0.68 + 2, 384, 284, 54, 3.1, "stag");
    grazer(ctx, t * 0.84 + 13, 520, 294, 32, 2.36, "fawn");
  } else if (habitat === "pasture") {
    grazer(ctx, t + 9, 1301, 221, 98, 1.85, "ewe");
    grazer(ctx, t * 0.82, 1071, 260, 132, 2.5, "ewe");
    grazer(ctx, t * 0.67 + 8, 1440, 275, 82, 2.65, "ewe");
  } else {
    grazer(ctx, t * 0.72, 1298, 223, 32, 1.2, "ewe");
    grazer(ctx, t * 0.91 + 4, 1236, 260, 54, 1.35, "ewe");
    grazer(ctx, t * 0.58 + 12, 829, 274, 41, 1.28, "ewe");
  }
  ctx.restore();
}
