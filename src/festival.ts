import { GY, clamp, noise } from "./art";
import type { Land } from "./land";
import type { Effects } from "./effects";
import { t } from "./tongue";

/** 행사마다 먼저 건네는 말과 다른 닥스들의 대답. */
const korean = {
  christmas: ["메리 크리스마스!", "선물 열어 볼까?", "트리 예쁘다!"],
  newyear: ["새해 복 많이 받아!", "올해도 잘 부탁해", "소원 빌자!"],
  seollal: ["떡국 먹자!", "세배하러 가자", "복 많이 받아!"],
  chuseok: ["송편 먹자!", "보름달 봐!", "한가위다!"],
  fireworks: ["불꽃이다!", "하늘 좀 봐!", "팡팡 터진다!"],
  spring: ["꽃이 폈어!", "꽃길 산책할래?", "봄 냄새다!"],
  summer: ["풍선 날리자!", "내 건 파란색!", "높이 올라간다!"],
  halloween: ["사탕 줘!", "호박이 웃어!", "유령이다!"],
  valentine: ["하트 받아!", "고마워!", "초콜릿 나눠 먹자"],
};
export type Festival = keyof typeof korean;
const english: Record<Festival, string[]> = {
  christmas: ["Merry Christmas!", "Presents now?", "Pretty tree!"],
  newyear: ["Happy New Year!", "Here's to us!", "Make a wish!"],
  seollal: ["Rice cake soup!", "Bow to elders!", "Happy Seollal!"],
  chuseok: ["Songpyeon time!", "See that moon!", "Happy Chuseok!"],
  fireworks: ["Fireworks!", "Look up!", "Boom, boom!"],
  spring: ["It's in bloom!", "Flower walk?", "Smells of spring!"],
  summer: ["Fly the balloons!", "Mine's blue!", "Up it goes!"],
  halloween: ["Trick or treat!", "Pumpkin grins!", "A ghost!"],
  valentine: ["Have a heart!", "Thank you!", "Share the choc!"],
};
const lunar = new Intl.DateTimeFormat("en-u-ca-dangi", { month: "numeric", day: "numeric" });
const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get("festival") : null;
let dayKey = "",
  daily: Festival | null = null;
export function festivalAt(date: Date): Festival | null {
  if (preview === "none") return null;
  if (preview && Object.hasOwn(korean, preview)) return preview as Festival;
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
                : md === 214
                  ? "valentine"
                  : md >= 726 && md <= 805
                    ? "summer"
                    : md >= 1028 && md <= 1031
                      ? "halloween"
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
  if (event === "summer" || event === "valentine") {
    for (let i = 0; i < 12; i++) {
      const u = 25 + noise(i, 7, 784) * (land.shore - 55) + Math.sin(now / 1600 + i) * 9;
      const v = 60 - ((now / 240 + i * 13) % 74);
      const c = event === "summer" ? colors[i % 4] : i % 2 ? "ff5882" : "ffabb6";
      if (event === "summer") {
        dot(u, v + 4, "ffe4aa", 1, 8);
        dot(u - 3, v - 3, c, 7, 6);
        dot(u - 2, v - 4, c, 5, 9);
        dot(u - 2, v - 2, "fff4d9", 1, 2);
      } else {
        dot(u - 3, v, c, 3, 3);
        dot(u + 1, v, c, 3, 3);
        for (let j = 0; j < 4; j++) dot(u - 3 + j, v + 2 + j, c, 7 - j * 2);
      }
    }
  }
  if (event === "halloween") {
    for (const u of [x - 10, x + 15, land.shore - 32]) {
      dot(u, GY - 6, "688347", 2, 4);
      dot(u - 5, GY - 3, "da5517", 11, 7);
      dot(u - 4, GY - 4, "ff9735", 9, 9);
      for (const k of [-3, 2]) dot(u + k, GY - 2, "472138", 2, 2);
      dot(u - 2, GY + 2, "642633", 5, 1);
      dot(u, GY + 2, "fff05e");
    }
    for (let i = 0; i < 9; i++) {
      const u = (now / 35 + 90 * i) % land.shore,
        v = 14 + 7 * Math.sin(now / 600 + i);
      dot(u, v, "30273c", 3, 4);
      for (const side of [-1, 1]) dot(u + side * 4 - 1, v + Math.sin(now / 130 + i) * 2, "30273c", 4, 2);
    }
  }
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
    if (event === "chuseok") {
      // 하늘의 달은 실제 위상을 따르고, 축제 자리에는 송편을 차린다.
      dot(x - 10, GY + 3, "935532", 21, 2);
      for (const dx of [-8, 7]) dot(x + dx, GY + 5, "693927", 2, 4);
      for (const [i, c] of ["ffc7c4", "faf1d3", "a9da7d"].entries()) {
        dot(x - 8 + i * 6, GY + 1, c, 5, 2);
        dot(x - 7 + i * 6, GY, c, 3);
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
    effects.fireworks(Math.max(20, land.width - 300), land.width - 85, now, event === "fireworks" ? 12 : 7, land.extra);
    nextBurst = now + 90000;
  }
}

export function greeting(event: Festival | null, now: number) {
  return event && now % 60000 < 4500 ? t(korean, english)[event] : null;
}

// 세션의 위치에서 시작되는 짧은 축하 연출.
export function cheer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  age: number,
  kind: import("./state").Notice["kind"],
  seed: number,
  right: number,
) {
  const p = age / 4200;
  const dot = (u: number, v: number, w: number, h: number, c: string) => {
    if (u < 0 || u + w >= right) return;
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(u), Math.round(v), w, h);
  };
  ctx.save();
  ctx.globalAlpha = clamp((1 - p) * 5);
  const colors =
    kind === "done"
      ? ["#ffdf67", "#9affa2", "#fff6cd"]
      : kind === "commit"
        ? ["#ffe882", "#ff9768", "#89edfb"]
        : ["#ffa4df", "#88efff", "#fff297"];
  const span = kind === "push" ? 164 : kind === "commit" ? 96 : 63;
  for (let i = 0; i < 46; i++) {
    const t = clamp((p - noise(i, seed, 707) * 0.25) * 1.6);
    if (t === 0 || t === 1) continue;
    const u = x + (noise(i, seed, 708) * 2 - 1) * span * t;
    const v = y - t * (95 + noise(i, seed, 709) * 110) + t * t * 198;
    if (v > GY + 13) continue;
    dot(u, v, 1 + (i % 3), 2, colors[i % 3]);
  }
  if (kind === "done") {
    const u = x + 12,
      v = y - 7 - Math.sin(p * Math.PI) * 4;
    for (let j = 0; j < 8; j++) dot(u + j, v + (j < 3 ? j : 6 - j), 2, 2, "#75ff96");
  } else if (kind === "commit") {
    // 양쪽에 삼각 깃발이 펄럭인다.
    for (const side of [-1, 1]) {
      const u = x + side * 49;
      dot(u, 28, 1, 33, "#683d42");
      for (let j = 0; j < 19; j++) {
        const h = 8 - Math.floor(j / 3);
        dot(u + j, 30 + Math.sin(j / 4 + age / 260) * 1.5, 1, h, colors[side + 1]);
      }
      dot(u - 1, 26, 3, 3, "#ffe173");
    }
  } else {
    for (let i = 0; i < 8; i++) {
      const u = x + (i - 3.5) * 32 + Math.sin(p * 8 + i) * 7;
      const v = 61 - (p * 85 - (i % 3) * 7);
      dot(u - 3, v - 5, 7, 8, "#fc7145");
      dot(u - 2, v - 4, 5, 6, "#ffcd63");
      dot(u - 1, v - 2, 3, 4, "#fff6c4");
      dot(u - 2, v + 3, 5, 1, "#793552");
    }
  }
  ctx.restore();
}
