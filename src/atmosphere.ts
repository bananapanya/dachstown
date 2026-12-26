import { noise } from "./art";
import type { Land } from "./land";
import type { Light, Weather } from "./sky";
import { season } from "./garden";

const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get("sky") : null;

export function skyMotion(ctx: CanvasRenderingContext2D, land: Land, light: Light, weather: Weather, now: number) {
  if (light.dark < 0.55 || light.gloom || weather === "snow" || weather === "rain") return;
  const width = land.width;
  const at = (x: number, y: number) =>
    land.openSky(Math.round(x), Math.round(y)) && (!light.moon || Math.hypot(x - light.moon.x, y - light.moon.y) > 8);
  const t = now / 1000;
  const cycle = t % 180;
  ctx.save();
  if (preview === "aurora" || (!preview && cycle < 58 && season === "winter")) {
    const alpha = preview ? 1 : Math.min(1, cycle / 4, (58 - cycle) / 6);
    const colors = ["#77ffe4", "#2beec5", "#52bddd", "#a18afb"];
    const middle = Math.round(0.23 * width);
    const span = Math.min(255, middle);
    for (let x = middle - span; x < middle + span; x++) {
      const wave = 4 * Math.sin(x / 35 + t * 0.55) + 2 * Math.sin(x / 13 - t * 0.74);
      const base = Math.floor(22 + wave + 3 * Math.sin(x / 87 - t * 0.34));
      const h = 12 + Math.floor(4 * Math.sin(t * 0.73 + x / 6) + 3 * noise(x >> 1, 2, 902));
      const power = (1 - Math.abs(x - middle) / span) * alpha * (0.43 + 0.28 * noise(x >> 1, 4, 903));
      for (let j = 0; j < h; j += 2) {
        const y = base - j;
        if (y < 3 || !at(x, y)) continue;
        ctx.globalAlpha = power * (1 - j / h);
        ctx.fillStyle = colors[Math.floor((4 * j) / h)];
        ctx.fillRect(x, y, 1, 2);
      }
    }
  }
  for (let i = 0; i < width / 14; i++) {
    const x = Math.floor(noise(i, 1, 905) * width),
      y = 6 + Math.floor(noise(i, 2, 905) * 32);
    if (!at(x, y)) continue;
    const twinkle = Math.sin(t * 1.8 + i * 3.7);
    ctx.globalAlpha = 0.56 + 0.38 * twinkle;
    ctx.fillStyle = i % 3 ? "#f5fbff" : "#ffe094";
    ctx.fillRect(x, y, 1, 1);
    if (twinkle > 0.83 && i % 4 === 0) {
      ctx.globalAlpha = 0.52;
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
  }
  if (preview === "meteors" || (!preview && cycle % 90 < 15)) {
    for (let n = 0; n < 7; n++) {
      const k = t / 1.35 - n * 0.69;
      const p = ((k % 6) + 6) % 6;
      if (p > 1) continue;
      const x = width * (0.15 + 0.84 * noise(n, Math.floor(k / 6), 906)) - p * 62;
      for (let j = 0; j < 27; j++) {
        const u = Math.round(x + j),
          v = Math.round(4 + p * 32 - j * 0.5);
        if (v < 3 || !at(u, v)) continue;
        ctx.globalAlpha = (1 - j / 27) * (1 - p * p);
        ctx.fillStyle = j < 4 ? "#fffbd5" : "#99d9ff";
        ctx.fillRect(u, v, 1, j < 3 ? 2 : 1);
      }
    }
  }
  ctx.restore();
}

export function driftingLeaves(ctx: CanvasRenderingContext2D, land: Land, now: number, dark: number) {
  if (season !== "autumn" && season !== "spring") return;
  const spring = season === "spring";
  const palette = spring ? ["#ff99b7", "#ffd8de", "#fff0ec"] : ["#df542f", "#ee9037", "#f8c444", "#ac3425"];
  ctx.save();
  ctx.globalAlpha = 1 - dark * 0.44;
  for (let i = 0; i < land.shore / 18; i++) {
    const p = (now / (7200 + noise(i, 1, 902) * 4600) + noise(i, 2, 904)) % 1;
    const x = Math.round(noise(i, 3, 902) * (land.shore - 40) + p * 42 + Math.sin(p * 14 + i) * 6);
    const y = Math.round(17 + 64 * p + Math.cos(p * 21 + i) * 2);
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(x, y, 2, 1);
    if (Math.cos(i + p * 22) > 0) ctx.fillRect(x + 1, y - 1, spring ? 1 : 2, 1);
    if (!spring) ctx.fillRect(x - 1, y + 1, 1, 1);
  }
  ctx.restore();
}
