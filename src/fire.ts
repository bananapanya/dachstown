import { clamp, GY, noise, type Sheet } from "./art";
import type { Land } from "./land";
import { theme } from "./theme";

type Point = { x: number; y: number };
type Site = Point & { lit: number; width: number };
type Dot = (x: number, y: number, w: number, h: number, color: string) => void;
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => p * p * (3 - 2 * p);

// 건물의 피해 순서와 같은 순서로 불길이 번진다. 사이의 작은 집은 불씨만 옮긴다.
export function fireSites(land: Land, level: number) {
  const homes = land.standing
    .filter((s) => s.piece.breaks && s.piece.breaks <= 4 && theme.works.roof(s.piece))
    .sort((a, b) => a.piece.breaks! - b.piece.breaks!)
    .slice(0, Math.min(4, Math.max(1, level - 1)));
  const sites: Site[] = [];
  for (const [i, s] of homes.entries()) {
    const foot = GY + (s.piece.lane ?? 0);
    const x = s.x + s.piece.w / 2;
    const prev = sites.at(-1);
    if (prev && x - prev.x > 85) {
      const via = land.standing
        .filter(
          (q) =>
            !q.piece.breaks &&
            !q.piece.back &&
            q.piece.h > 14 &&
            theme.works.burns(q.piece) &&
            q.x > prev.x + 12 &&
            q.x + q.piece.w < x - 10,
        )
        .sort((a, b) => Math.abs(a.x - (prev.x + x) / 2) - Math.abs(b.x - (prev.x + x) / 2))[0];
      if (via) sites.push({ x: via.x + via.piece.w / 2, y: via.piece.y + 9, width: 7, lit: i * 2 - 1 });
    }
    sites.push({ x, y: foot - 4 - Math.round(s.up * s.piece.h * 0.48), width: clamp(s.piece.w / 3, 7, 17), lit: i * 2 });
  }
  if (!sites.length) sites.push({ x: land.x(470), y: GY - 3, width: 6, lit: 0 });
  return sites;
}

function spray(dot: Dot, from: Point, to: Point, t: number, stream: boolean) {
  const n = Math.max(24, Math.ceil(Math.abs(to.x - from.x)));
  for (let j = 0; j <= n; j++) {
    const p = j / n;
    if (!stream && Math.abs(p - t) > 0.32) continue;
    const x = mix(from.x, to.x, p);
    const y = mix(from.y, to.y, p) - p * (1 - p) * (stream ? 48 : 38);
    dot(x, y, 2, stream ? 2 : 3, "#2293d9");
    dot(x, y - 1, 2, 1, (j + Math.floor(t * 20)) % 4 ? "#a8f1ff" : "#ffffff");
    if (j % 4 === 0) dot(x, y + 2 + Math.sin(t * 18 + j) * 2, 1, 1, "#c2f5ff");
  }
  if (stream || t > 0.78)
    for (let i = 0; i < 13; i++) {
      const p = (t * 3 + noise(i, 3, 887)) % 1;
      dot(to.x + (i - 6) * p * 1.8, to.y - 24 * p * (1 - p), 2, 1, "#defcff");
    }
}

// 물통을 채우고, 들고 뛰고, 불길에 끼얹고, 빈 통으로 돌아간다. 우물이 불의 오른쪽에 있으면 좌우를 뒤집는다.
function brigade(ctx: CanvasRenderingContext2D, dot: Dot, sheet: Sheet, era: string, source: number, site: Site, t: number) {
  const y = GY + 16;
  const stone = theme.rescue[era] !== "pool";
  dot(source - 11, y - 6, 22, 8, "#432f2b");
  for (let j = 0; j < 2; j++)
    for (let i = 0; i < 4; i++)
      dot(source - 10 + i * 5, y - 5 + j * 3, 4, 2, stone ? (i % 2 ? "#9ba3af" : "#c1bcb1") : "#ac6e3d");
  dot(source - 9, y - 7, 18, 3, "#518fc1");
  dot(source - 7, y - 7, 14, 1, "#abf6ff");
  if (stone) {
    for (const dx of [-9, 8]) dot(source + dx, y - 17, 2, 11, "#79432b");
    dot(source - 11, y - 18, 23, 2, "#633325");
    dot(source - 8, y - 20, 17, 2, "#d87d41");
    dot(source, y - 16, 1, 8, "#f8da97");
  }
  const count = 5;
  const cycle = 4;
  const back = site.x < source;
  const [from, to] = back ? [source - 18, site.x + 9] : [source + 10, site.x - 17];
  for (let i = 0; i < count; i++) {
    const p = (t / cycle + i / count) % 1;
    const pour = clamp((p - 0.44) / 0.21);
    const go = clamp((p - 0.08) / 0.36) - clamp((p - 0.65) / 0.35);
    const x = Math.round(mix(from, to, go));
    const foot = y + (p > 0.65 ? 5 : 0);
    const bend = p < 0.08 ? 2 : 0;
    const away = p > 0.65 || bend > 0;
    dot(x - 1, foot, 9, 1, "#34283988");
    sheet.draw(ctx, "man/" + era + "/" + (i % 5), Math.floor(t * 10 + i), x, foot - GY + bend, away !== back);
    const bx = x + (back ? (away ? 7 : -2) : away ? -4 : 5),
      by = foot - 5 + bend - Math.round(6 * Math.sin(pour * Math.PI));
    dot(bx, by, 5, 5, "#552f23");
    dot(bx + 1, by, 3, 4, "#d48e4e");
    dot(bx, by + 2, 5, 1, "#f0c893");
    if (p < 0.54) dot(bx, by, 5, 2, "#78e2ff");
    if (pour > 0 && pour < 1) spray(dot, { x: bx + 3, y: by }, site, pour, false);
  }
}

function engine(dot: Dot, source: number, site: Site, t: number, future: boolean) {
  const x = Math.round(mix(source - 170, site.x - 88, ease(clamp(t / 2.6))));
  const y = GY + 17,
    light = Math.floor(t * 6) % 2;
  const r = (a: number, b: number, w: number, h: number, c: string) => dot(x + a, y + b, w, h, c);
  r(-2, 0, 49, 2, "#17213199");
  r(0, -14, 31, 13, "#641f2d");
  r(1, -13, 30, 10, "#eb3b29");
  r(30, -13, 11, 12, "#852133");
  r(31, -12, 10, 10, "#ff5232");
  r(41, -9, 3, 7, "#d42a21");
  r(31, -11, 9, 6, "#233651");
  r(32, -10, 7, 4, "#91d5ed");
  r(35, -10, 1, 4, "#35455e");
  for (let i = 0; i < 3; i++) {
    r(3 + i * 9, -11, 7, 7, "#4d5464");
    for (let j = 0; j < 3; j++) r(4 + i * 9, -10 + j * 2, 6, 1, "#c9d1da");
  }
  r(0, -4, 44, 2, future ? "#3cfff2" : "#ffe477");
  r(41, -7, 3, 2, "#fff1bb");
  r(42, -3, 3, 2, "#b2bece");
  for (const a of [7, 23, 36]) {
    r(a - 3, -4, 7, 5, "#162033");
    r(a - 2, -5, 5, 7, "#162033");
    r(a - 1, -3, 3, 3, "#bfc6d5");
  }
  for (let i = 0; i < 2; i++) {
    const c = i ? "#57cfff" : "#ff3e38";
    r(31 + i * 5, -16, 4, 3, light === i ? "#ffffff" : c);
    if (light === i) r(26 + i * 5, -20, 14, 10, c + "55");
  }
  const extend = ease(clamp((t - 2.2) / 1.5));
  const tip = { x: x + 5 + 25 + extend * 13, y: y - 16 - extend * 14 };
  for (let j = 0; j <= 38; j++) {
    const p = j / 38,
      a = mix(x + 5, tip.x, p),
      b = mix(y - 16, tip.y, p);
    dot(a, b, 2, 1, "#fff4d8");
    dot(a, b + 3, 2, 1, "#98a7b8");
    if (j % 4 === 0) dot(a, b, 1, 4, "#d9dfed");
  }
  dot(tip.x, tip.y, 6, 3, "#344761");
  if (t > 3.2) spray(dot, { x: tip.x + 5, y: tip.y }, { x: site.x + Math.sin(t * 4) * 6, y: site.y }, t, true);
}

export function drawFire(ctx: CanvasRenderingContext2D, dot: Dot, sheet: Sheet, era: string, sites: Site[], t: number) {
  const modern = theme.rescue[era] === "engine" || theme.rescue[era] === "hover";
  const source = sites[0].x - (modern ? 84 : 74);

  const last = sites.at(-1)!;
  const response = clamp((t - 4) / Math.max(1, last.lit * 1.24));
  const focus = last.lit * response;
  let target = sites[0];
  for (const [i, s] of sites.entries()) {
    const age = t - s.lit;
    if (age < 0) {
      if (age > -1 && i > 0) {
        const prev = sites[i - 1];
        for (let j = 0; j < 18; j++) {
          const p = clamp(age + 1 - j * 0.019);
          dot(
            mix(prev.x, s.x, p),
            mix(prev.y, s.y, p) - p * (1 - p) * 48 - 5 + Math.sin(t * 9 + j) * 2,
            3,
            2,
            j % 3 ? "#ff7225" : "#ffe167",
          );
        }
      }
      continue;
    }
    const prev = sites[i - 1];
    if (prev && focus >= prev.lit) {
      const p = ease(clamp(((focus - prev.lit) / (s.lit - prev.lit) - 0.3) / 0.7));
      target = { ...s, x: mix(prev.x, s.x, p), y: mix(prev.y, s.y, p) };
    }
    const cooling = clamp((t - 4 - s.lit * 1.24) / 3.2);
    const heat = clamp(age * 1.4) * (1 - cooling);
    if (cooling === 1 && t > 10 + s.lit * 1.24 && s !== last) continue;
    for (let j = 0; j < 19; j++) {
      const p = (t * 0.42 + noise(i, j, 835)) % 1;
      const size = Math.round(2 + 7 * p);
      dot(
        s.x + p * p * 23 + Math.sin(j * 5 + t) * 6,
        s.y - 6 - p * 41,
        size,
        size,
        cooling > 0.48 ? "#dfeced77" : j % 2 ? "#51464b88" : "#342f3788",
      );
      if (heat > 0.25) dot(s.x + Math.sin(j + t * 4) * 9 + p * 12, s.y - p * 32, 1, 2, "#ffcc48");
    }
    if (!heat) continue;
    const w = Math.ceil(s.width * Math.sqrt(heat));
    for (let k = 1; k <= 4; k++) dot(s.x - w - k * 3, s.y - 12 - k * 3, 2 * w + 6 * k, 16 + 4 * k, "#ff681314");
    for (let j = -w; j <= w; j++) {
      const h =
        heat * (8 + 14 * noise(j + 30, Math.floor(t * 9), 835) + 4 * Math.sin(t * 6 + j)) * (1 - (0.72 * Math.abs(j)) / w);
      const base = s.y + 3 + Math.sin(j * 2) * 1.5;
      for (let k = 0; k < 4; k++) {
        const height = Math.ceil(h * (1 - k * 0.25));
        dot(s.x + j, base - height, 1, height, ["#b83016", "#ff6814", "#ffbd28", "#fff5ab"][k]);
      }
    }
  }

  if (modern) engine(dot, source, target, t, theme.rescue[era] === "hover");
  else {
    // 먼 동네에는 별도 급수대를 둔다. 각 조는 자기 동네의 불을 끈다.
    for (let i = 0; i < sites.length;) {
      const first = sites[i];
      // 왼쪽 끝의 집은 왼쪽에 우물을 둘 자리가 없다. 오른쪽에 두고 그 집만 맡는다.
      const edge = first.x - 74 < 12;
      let well = first.x + (edge ? 74 : -74);
      // 넓은 화면에서 다음 조의 우물과 겹치면 하나를 함께 쓴다.
      const next = (sites[i + 1]?.x ?? 0) - 74;
      if (edge && Math.abs(next - well) < 30) well = next;
      const near = (site?: Site) => site && site.x >= first.x && site.x - first.x < 100;
      let end = i;
      while (!edge && near(sites[end + 1])) end++;
      const final = sites[end];
      if (t >= first.lit && (t < 9 + final.lit * 1.24 || final === last)) {
        const aim = target.x < first.x ? first : target.x > final.x ? final : target;
        brigade(ctx, dot, sheet, era, well, aim, t - first.lit);
      }
      i = end + 1;
    }
  }
}
