import { H, clamp, noise, pen, surface } from "./art";
import type { Land } from "./land";
import { paintOrb, type Light, type Weather } from "./sky";
import { season } from "./season";

const override = import.meta.env.DEV ? new URLSearchParams(location.search).get("sky") : null;

const AURORA = ["#77ffe4", "#2beec5", "#52bddd", "#a18afb"];
/** 오로라 한 줄기의 밝기. 아래 끝에서 빠르게 밝아졌다가 위로 갈수록 옅어진다. */
const glow = (p: number) => Math.min(1, (p + 0.03) / 0.3) * (1 - p);
/** 세로로 늘여 쓰는 오로라 한 줄기. 큰 창에서 도트마다 칠하면 그리는 시간의 대부분을 쓴다. */
const ribbon = (() => {
  const canvas = surface(1, 64);
  const ctx = pen(canvas);
  for (let y = 0; y < 64; y++) {
    const p = (63 - y) / 64;
    ctx.globalAlpha = glow(p);
    ctx.fillStyle = AURORA[Math.floor(4 * p)];
    ctx.fillRect(0, y, 1, 1);
  }
  return canvas;
})();

export function skyMotion(ctx: CanvasRenderingContext2D, land: Land, light: Light, weather: Weather, now: number, sky?: string) {
  const preview = sky ?? override;
  if (light.dark < 0.55 || light.gloom || weather === "snow" || weather === "rain") return;
  const width = land.width;
  const high = land.extra;
  const at = (x: number, y: number) =>
    land.openSky(Math.round(x), Math.round(y)) && (!light.moon || Math.hypot(x - light.moon.x, y - light.moon.y) > 8);
  const t = now / 1000;
  const cycle = t % 180;
  ctx.save();
  if (preview === "aurora" || (!preview && cycle < 58 && season === "winter")) {
    const alpha = preview ? 1 : Math.min(1, cycle / 4, (58 - cycle) / 6);
    // 하늘이 높으면 그만큼 넓게 펼친다.
    const middle = Math.round(width * (0.23 + 0.19 * clamp(high / 300)));
    const span = Math.min(255 + high, middle);
    ctx.imageSmoothingEnabled = false;
    for (let x = middle - span; x < middle + span; x++) {
      const wave = 4 * Math.sin(x / 35 + t * 0.55) + 2 * Math.sin(x / 13 - t * 0.74);
      const base = Math.floor(22 - high * 0.47 + wave + 3 * Math.sin(x / 87 - t * 0.34));
      const h = 12 + Math.floor(high * 0.22 + 4 * Math.sin(t * 0.73 + x / 6) + 3 * noise(x >> 1, 2, 902));
      const power = (1 - Math.abs(x - middle) / span) * alpha * (0.43 + 0.28 * noise(x >> 1, 4, 903));
      const top = base + 2 - h;
      // 산과 달을 피할 일이 없는 줄기는 한 번에 그린다.
      if (base < -2 && top >= 3 - high && !(light.moon && Math.abs(x - light.moon.x) <= 8)) {
        ctx.globalAlpha = power;
        ctx.drawImage(ribbon, x, top, 1, h);
        continue;
      }
      for (let j = 0; j < h; j += 2) {
        const y = base - j;
        if (y < 3 - high || !at(x, y)) continue;
        ctx.globalAlpha = power * glow(j / h);
        ctx.fillStyle = AURORA[Math.floor((4 * j) / h)];
        ctx.fillRect(x, y, 1, 2);
      }
    }
  }
  for (let i = 0; i < (width / 14) * (1 + high / 38); i++) {
    const x = Math.floor(noise(i, 1, 905) * width),
      y = 6 - high + Math.floor(noise(i, 2, 905) * (32 + high));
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
          v = Math.round(4 - high * 0.8 + p * (32 + high * 0.8) - j * 0.5);
        if (v < 3 - high || !at(u, v)) continue;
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
  for (let i = 0; i < (land.shore / 18) * (land.height / H); i++) {
    const p = (now / (7200 + noise(i, 1, 902) * 4600) + noise(i, 2, 904)) % 1;
    const x = Math.round(noise(i, 3, 902) * (land.shore - 40) + p * 42 + Math.sin(p * 14 + i) * 6);
    const y = Math.round(17 + (land.height - 20) * p + Math.cos(p * 21 + i) * 2);
    ctx.fillStyle = palette[i % palette.length];
    ctx.fillRect(x, y, 2, 1);
    if (Math.cos(i + p * 22) > 0) ctx.fillRect(x + 1, y - 1, spring ? 1 : 2, 1);
    if (!spring) ctx.fillRect(x - 1, y + 1, 1, 1);
  }
  ctx.restore();
}

const css = (c: number[]) => "rgb(" + c.map(Math.round).join(",") + ")";
/** 높은 하늘의 줄마다 칠할 색. 빛이나 하늘 높이가 바뀔 때만 새로 만든다. */
let rows: string[] = [];
let painted: Light | null = null;

export function upperSky(ctx: CanvasRenderingContext2D, land: Land, light: Light, weather: Weather, now: number) {
  const h = land.extra;
  if (!h) return;
  ctx.save();
  const wet = weather === "rain" || weather === "snow";
  if (painted !== light || rows.length !== h) {
    const color = wet || light.gloom > 0.5 ? light.cloud[1] : light.top;
    rows = Array.from({ length: h }, (_, j) => {
      const p = j / h;
      return css(color.map((v, i) => v * (0.62 + 0.38 * p) + (1 - p) * i * 6));
    });
    painted = light;
  }
  for (let j = 0; j < h; j++) {
    const p = j / h;
    ctx.fillStyle = rows[j];
    ctx.globalAlpha = land.solid ? 1 : 0.48 * Math.pow(p, 0.8);
    ctx.fillRect(0, j - h, land.width, 1);
  }
  ctx.globalAlpha = 0.9;
  let last: number[] = [];
  paintOrb(light, wet, (x, y, c) => {
    if (y >= 0) return;
    if (c !== last) ctx.fillStyle = css((last = c));
    ctx.fillRect(x, y, 1, 1);
  });
  for (let i = 0; i < land.width / 100; i++) {
    const x = Math.floor((noise(i, 1, 967) * land.width + now / (230 + 50 * (i % 4))) % (land.width + 140)) - 70;
    const y = -Math.round(h * (0.19 + 0.6 * noise(i, 2, 967)));
    ctx.fillStyle = css(light.cloud[0]);
    for (let k = 0; k < 10; k++) {
      ctx.globalAlpha = 0.05 + noise(i, k, 968) * 0.11;
      ctx.fillRect(
        x + Math.floor(noise(i, k, 969) * 44),
        y + Math.floor(noise(i, k, 970) * 6),
        Math.floor(13 + noise(i, k, 971) * 48),
        1 + (k % 2),
      );
    }
  }
  ctx.restore();
}

// 낮에는 햇빛을 받는 부분만 얇게 보인다. 지평선 근처와 구름 낀 날에는 더 옅어진다.
export function drawMoon(ctx: CanvasRenderingContext2D, land: Land, light: Light, weather: Weather) {
  if (!light.moon) return;
  const { x, y, phase } = light.moon;
  const edge = Math.cos(phase * 2 * Math.PI);
  const dusk = clamp((light.dark - 0.04) / 0.83);
  const opacity = (0.34 + 0.66 * dusk) * (weather === "cloud" ? 0.58 : 1) * (1 - light.gloom) * clamp((31 - y) / 7);
  ctx.save();
  for (let j = -6; j <= 6; j++) {
    const radius = Math.sqrt(6.5 ** 2 - j * j);
    for (let i = -6; i <= 6; i++) {
      if (Math.abs(i) > radius || !land.openSky(x + i, y + j)) continue;
      const lit = (phase < 0.5 ? i : -i) >= edge * radius;
      if (!lit && !dusk) continue;
      ctx.globalAlpha = opacity * (lit ? 1 : 0.78 * dusk ** 3);
      ctx.fillStyle = lit ? (dusk > 0.5 ? "#fff7dc" : "#f3fbff") : "#1c2b51";
      ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
  ctx.restore();
}
