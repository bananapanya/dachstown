/** 시각과 날씨에 따른 하늘과 빛깔. */
import { BAYER, GY, H, RISE, clamp, mix, noise, rgb, type Rgb } from "./art";

export type Weather = "clear" | "cloud" | "rain" | "snow";
export type Light = {
  hour: number;
  /** 0 낮 ~ 1 밤. */
  dark: number;
  top: Rgb;
  mid: Rgb;
  low: Rgb;
  /** 땅 위 색에 곱하는 값. */
  mul: Rgb;
  /** 노을빛이 도는 정도. */
  warm: number;
  cloud: [Rgb, Rgb];
  sun: { x: number; y: number } | null;
  moon: { x: number; y: number; phase: number } | null;
};

type Key = { top: Rgb; mid: Rgb; low: Rgb; mul: Rgb; warm: number; dark: number; cloud: [Rgb, Rgb] };
const key = (top: string, mid: string, low: string, mul: Rgb, warm: number, dark: number, cloud: [string, string]): Key => ({
  top: rgb(top),
  mid: rgb(mid),
  low: rgb(low),
  mul,
  warm,
  dark,
  cloud: [rgb(cloud[0]), rgb(cloud[1])],
});
const DAY = key("5fb0ea", "9fd6f4", "e3f5f6", [1, 1, 1], 0, 0, ["ffffff", "dcebf5"]);
const DAWN = key("6f7cc4", "f0a9ad", "ffe0b0", [0.92, 0.82, 0.86], 0.06, 0.35, ["ffe3d6", "e3a7b5"]);
const DUSK = key("5a4f9a", "ee7f7a", "ffd08a", [1.02, 0.78, 0.74], 0.1, 0.5, ["ffd9b8", "e58f8f"]);
const NIGHT = key("0d1436", "1b2a5c", "3a5288", [0.34, 0.42, 0.72], 0, 1, ["3d4f82", "2c3b69"]);

function blend(a: Key, b: Key, t: number): Key {
  return {
    top: mix(a.top, b.top, t),
    mid: mix(a.mid, b.mid, t),
    low: mix(a.low, b.low, t),
    mul: mix(a.mul, b.mul, t),
    warm: a.warm + (b.warm - a.warm) * t,
    dark: a.dark + (b.dark - a.dark) * t,
    cloud: [mix(a.cloud[0], b.cloud[0], t), mix(a.cloud[1], b.cloud[1], t)],
  };
}

/** 해가 뜨고 지는 시각. 위도 37도 안팎의 계절 변화를 흉내 낸다. */
export function daylight(date: Date) {
  const day = (date.getTime() - new Date(date.getFullYear(), 0, 1).getTime()) / 86_400_000;
  const winter = Math.cos(((day + 10) / 365) * Math.PI * 2);
  return { rise: 6.4 + winter * 1.25, set: 18.7 - winter * 1.3 };
}

export function lightAt(hour: number, date: Date, weather: Weather, width: number): Light {
  const { rise, set } = daylight(date);
  const keys: [number, Key][] = [
    [rise - 1.1, NIGHT],
    [rise, DAWN],
    [rise + 1.2, DAY],
    [set - 1.4, DAY],
    [set, DUSK],
    [set + 1.1, NIGHT],
  ];
  let now = NIGHT;
  for (let i = 1; i < keys.length; i++) {
    const [from, a] = keys[i - 1];
    const [to, b] = keys[i];
    if (hour >= from && hour < to) now = blend(a, b, (hour - from) / (to - from));
  }
  if (weather === "rain" || weather === "snow") {
    const grey = (c: Rgb, t: number) => mix(c, mix(rgb("aab4c0"), rgb("1c2338"), now.dark), t);
    now = {
      ...now,
      top: grey(now.top, 0.6),
      mid: grey(now.mid, 0.6),
      low: grey(now.low, 0.45),
      mul: now.mul.map((v) => v * 0.86) as Rgb,
      warm: now.warm * 0.4,
      cloud: [grey(now.cloud[0], 0.55), grey(now.cloud[1], 0.7)],
    };
  }
  const arc = (t: number) => ({ x: Math.round(width * (0.06 + 0.88 * t)), y: Math.round(GY - 11 - 37 * Math.sin(Math.PI * t)) });
  const sunAt = (hour - rise + 0.4) / (set - rise + 0.8);
  const night = 24 - set + rise;
  const moonAt = ((hour - set + 24) % 24) / night;
  // 2000-01-06 18:14 UTC의 그믐에서 센다. 0 그믐, 0.5 보름.
  const phase = ((date.getTime() - 947_182_440_000) / 86_400_000 / 29.530588) % 1;
  return {
    hour,
    ...now,
    sun: sunAt > 0 && sunAt < 1 ? arc(sunAt) : null,
    moon: moonAt < 1 ? { ...arc(moonAt), phase } : null,
  };
}

const CLOUD = [
  [-11, 2, 4],
  [-4, -1, 6],
  [5, 0, 5],
  [12, 2, 4],
];

/** 하늘 전체를 `out`(RGB)에 칠한다. `drift`는 구름이 흘러간 도트다. */
export function paintSky(out: Float32Array, width: number, light: Light, weather: Weather, drift: number, glare: boolean, rainbow: boolean) {
  const put = (x: number, y: number, c: Rgb, t = 1) => {
    if (x < 0 || x >= width || y < 0 || y >= H) return;
    const i = (y * width + x) * 3;
    for (let k = 0; k < 3; k++) out[i + k] += (c[k] - out[i + k]) * t;
  };
  const steps: Rgb[] = [];
  for (let q = 0; q <= 12; q++) steps.push(q < 6 ? mix(light.top, light.mid, q / 6) : mix(light.mid, light.low, Math.min(1, q / 6 - 1)));
  for (let y = 0; y < H; y++) {
    const v = Math.min(1, y / (GY - 3)) * 12;
    for (let x = 0; x < width; x++) {
      const c = steps[Math.min(12, Math.floor(v + BAYER[(y % 4) * 4 + (x % 4)]))];
      const i = (y * width + x) * 3;
      out[i] = c[0];
      out[i + 1] = c[1];
      out[i + 2] = c[2];
    }
  }
  const wet = weather === "rain" || weather === "snow";
  if (light.dark > 0.55 && !wet) {
    // 도시 불빛이 밝은 시대에는 별이 줄어든다.
    const count = (width / 4) * (glare ? 0.4 : 1) * ((light.dark - 0.55) / 0.45);
    const colors = ["ffffff", "aebce8", "ffe9b0", "7f90c8"].map(rgb);
    for (let i = 0; i < count; i++) put(Math.floor(noise(i, 1, 400) * 1023 * 7 + i * 13) % width, Math.floor(noise(i, 2, 400) * (GY - 15)), colors[i % 4]);
  }
  if (light.sun && !wet) {
    const low = clamp((light.sun.y - GY + 31) / 18);
    const [core, halo] = [mix(rgb("fff3b0"), rgb("fff0b8"), low), mix(rgb("ffe070"), rgb("ffb35a"), low)];
    for (let j = -9; j <= 9; j++)
      for (let i = -9; i <= 9; i++) {
        const d = Math.hypot(i, j);
        if (d <= 6) put(light.sun.x + i, light.sun.y + j, core);
        else if (d <= 8.5 && (i + j) % 2 === 0) put(light.sun.x + i, light.sun.y + j, halo);
      }
  }
  if (light.moon && light.dark > 0.4 && !wet) {
    const { x, y, phase } = light.moon;
    for (let j = -6; j <= 6; j++)
      for (let i = -6; i <= 6; i++) {
        if (Math.hypot(i, j) > 6) continue;
        const edge = Math.cos(phase * Math.PI * 2) * Math.sqrt(36 - j * j);
        const lit = phase < 0.5 ? i >= edge : i <= -edge;
        put(x + i, y + j, lit ? rgb("fdf6d8") : mix(light.top, rgb("8f9cc8"), 0.18));
      }
  }
  if (rainbow) {
    const colors = ["e2564f", "f29a3f", "f7d95a", "6fc46a", "5aa7e0", "8f74cc"].map(rgb);
    for (let x = 0; x < width; x++)
      for (let y = 0; y < GY; y++) {
        const d = Math.floor((92 - Math.hypot((x - width * 0.42) / 1.6, y - 88 - RISE)) / 1.6);
        if (d >= 0 && d < 6) put(x, y, colors[d], 0.45);
      }
  }
  const dense = weather === "clear" ? 137 : 74;
  const span = Math.ceil((width + 80) / dense) * dense;
  for (let n = 0; n * dense < span; n++) {
    const s = 0.7 + noise(n, 3, 401) * 0.6;
    const cx = ((((n * dense + noise(n, 4, 401) * 50 + drift) % span) + span) % span) - 40;
    const cy = 9 + noise(n, 5, 401) * 24;
    for (const [ox, oy, r] of CLOUD)
      for (let j = -7; j < 5; j++)
        for (let i = -8; i < 9; i++)
          if ((i / 1.35) ** 2 + j * j <= (r * s) ** 2 && oy + j <= 3) put(Math.floor(cx + ox * s + i), Math.floor(cy + oy * s + j), light.cloud[oy + j > 1 ? 1 : 0]);
  }
}
