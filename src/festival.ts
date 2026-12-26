import { GY, noise } from "./art";
import type { Land } from "./land";
import type { Effects } from "./effects";

const greetings = {
  christmas: "메리 크리스마스!",
  newyear: "새해 복 많이 받아!",
  seollal: "떡국 먹자!",
  chuseok: "송편 먹자!",
  fireworks: "불꽃이다!",
  spring: "꽃이 폈어!",
};
export type Festival = keyof typeof greetings;
const lunar = new Intl.DateTimeFormat("en-u-ca-dangi", { month: "numeric", day: "numeric" });
const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get("festival") : null;
let dayKey = "",
  daily: Festival | null = null;
export function festivalAt(date: Date): Festival | null {
  if (preview==="none") return null;
  if (preview && Object.hasOwn(greetings, preview)) return preview as Festival;
  const key = date.toDateString();
  if (key !== dayKey) {
    dayKey = key;
    const md = (date.getMonth() + 1) * 100 + date.getDate();
    const parts = lunar.formatToParts(date);
    const moon = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const lunarDay = lunar.resolvedOptions().calendar === "dangi" ? moon("month") * 100 + moon("day") : 0;
    daily =
      md >= 1220 && md <= 1226
        ? "christmas"
        : md === 1231 || md <= 102
          ? "newyear"
          : lunarDay === 101
            ? "seollal"
            : lunarDay === 815
              ? "chuseok"
              : md >= 401 && md <= 410
                ? "spring"
                : null;
  }
  return daily ?? ([0, 6].includes(date.getDay()) && date.getHours() >= 19 && date.getHours() < 23 ? "fireworks" : null);
}

let nextBurst = 0;
export function celebrate(ctx: CanvasRenderingContext2D, land: Land, now: number, effects: Effects, event: Festival) {
  const x = land.x(land.era.city[0]) - 23;
  const dot = (u: number, v: number, c: string, w = 1, h = 1) => {
    ctx.fillStyle = "#" + c;
    ctx.fillRect(Math.round(u), Math.round(v), w, h);
  };
  const colors = ["ff5758", "ffe780", "68e7d9", "ff9ecd"];
  if (event === "spring") {
    for (let i = 0; i < 50; i++) {
      const k = (now / 9300 + noise(i, 1, 771)) % 1;
      dot(noise(i, 2, 771) * land.shore + 40 * k + Math.sin(k * 12 + i) * 5, 15 + 65 * k, i % 2 ? "ff9fbe" : "ffe1ea", 2);
    }
    return;
  }
  if (event === "christmas") {
    dot(x - 1, GY - 3, "683f36", 3, 9);
    for (let j = 0; j < 25; j++) {
      const r = Math.floor(j * 0.38) + (j % 8) * 0.52;
      dot(x - r, GY - 21 + j, j % 8 === 7 ? "d6f8ee" : j % 8 > 4 ? "185649" : "267560", Math.floor(2 * r) + 1);
      if (j > 4 && j % 2 === 0) dot(x + Math.sin(j * 2) * r * 0.8, GY - 21 + j, colors[(j / 2 + Math.floor(now / 850)) % 4], 2, 2);
    }
    dot(x - 2, GY - 23, "ffd949", 5);
    dot(x, GY - 25, "fff692", 1, 5);
    for (const [a, c] of [
      [-9, "dc3849"],
      [4, "347bbb"],
    ] as const) {
      dot(x + a, GY + 2, c, 6, 5);
      dot(x + a + 2, GY + 2, "ffe16e", 1, 5);
      dot(x + a, GY + 3, "ffe16e", 6);
    }
  }
  if (event === "seollal" || event === "chuseok") {
    const u = Math.min(land.width - 120, land.shore + 48);
    if (event === "chuseok") {
      for (let i = -8; i <= 8; i++) {
        const r = Math.floor(Math.sqrt(70 - i * i));
        dot(u - r, 19 + i, "ffe29b", 2 * r + 1);
      }
    } else {
      const k = x + Math.round(Math.sin(now / 1800) * 11);
      for (let i = 0; i < 26; i++) dot(k - i * 0.6, 17 + i, "c79670");
      for (let i = -4; i <= 4; i++) dot(k - 4 + Math.abs(i), 16 + i, i < 0 ? "f74f43" : "3865ca", 9 - 2 * Math.abs(i));
      dot(k - 1, 15, "fff4ce", 3, 3);
    }
  }
  for (const start of [x - 45, land.shore - 72]) {
    for (const edge of [start, start + 52]) dot(edge, GY - 21, "694331", 1, 24);
    for (let i = 0; i <= 52; i++) {
      const y = GY - 21 + Math.round(Math.sin((i / 52) * Math.PI) * 5);
      dot(start + i, y, "57383e");
      if (i % 8 !== 2) continue;
      const c = colors[(i >> 3) % 4];
      if (event === "seollal" || event === "chuseok") {
        dot(start + i - 2, y + 1, "c93035", 5, 5);
        dot(start + i - 1, y + 2, "ffbc51", 3, 3);
        dot(start + i - 2, y + 4, "285ba9", 5, 2);
        dot(start + i, y + 6, "ffbb39", 1, 2);
      } else dot(start + i - 1, y + 1, c, 3, 2);
    }
  }
  if (now >= nextBurst && event !== "christmas" && event !== "chuseok") {
    effects.fireworks(Math.max(20, land.width - 300), land.width - 85, now, event === "fireworks" ? 12 : 7);
    nextBurst = now + 90000;
  }
}

export function greeting(event: Festival | null, now: number) {
  return event && now % 60000 < 4500 ? greetings[event] : null;
}
