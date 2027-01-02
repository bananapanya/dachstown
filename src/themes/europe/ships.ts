import { GY, noise, pen, surface } from "../../art";
import type { Frame } from "../../theme";
import { inside } from "../../inspection";
import { railOpen, pickup, harborClock, voyageTime } from "./freight";
import { drawPort, voyage } from "./port";
import type { EuropeLand } from "./land";

// 도트 한 칸씩 그린 원본 크기. 선체 기준선은 수면, 오른쪽이 뱃머리다.
const lengths: Record<string, number> = { camp: 42, village: 54, medieval: 68, capital: 79, industrial: 81, modern: 84, future: 86 };
const ink = "241e33",
  rope = "55413b",
  gold = "f4b850",
  cream = "fff3c9";
const waterline = 59;
type Pt = [number, number];

function paint(era: string, frame: number, night: number) {
  const w = lengths[era],
    c = surface(w, waterline + 2),
    ctx = pen(c);
  const time = (frame * Math.PI) / 6;
  const colors = new Map<string, string>();
  const color = (hex: string) => {
    if (!night || hex.startsWith("#")) return hex.startsWith("#") ? hex : "#" + hex;
    let value = colors.get(hex);
    if (!value) {
      const n = parseInt(hex, 16);
      const rgb = [n >> 16, (n >> 8) & 255, n & 255].map((v, k) =>
        Math.round(v * (1 - night * [0.45, 0.34, 0.16][k]) + night * [5, 9, 17][k]),
      );
      value = "rgb(" + rgb.join(",") + ")";
      colors.set(hex, value);
    }
    return value;
  };
  function rect(x: number, y: number, b: number, h: number, col: string) {
    ctx.fillStyle = color(col);
    ctx.fillRect(Math.round(x), waterline + Math.round(y), Math.round(b), Math.round(h));
  }
  function line(a: number, b: number, x: number, y: number, col: string) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x - a), Math.abs(y - b))));
    for (let j = 0; j <= n; j++) rect(a + ((x - a) * j) / n, b + ((y - b) * j) / n, 1, 1, col);
  }
  function face(v: Pt[], fill: string, edge?: string) {
    const ys = v.map((q) => q[1]);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const xs: number[] = [];
      v.forEach(([a, b], i) => {
        const [x, z] = v[(i + 1) % v.length];
        if ((b <= y && z > y) || (z <= y && b > y)) xs.push(a + ((x - a) * (y - b)) / (z - b));
      });
      xs.sort((a, b) => a - b);
      for (let j = 1; j < xs.length; j += 2) rect(Math.ceil(xs[j - 1]), y, Math.floor(xs[j]) - Math.ceil(xs[j - 1]) + 1, 1, fill);
    }
    if (edge) v.forEach(([x, y], i) => line(x, y, ...v[(i + 1) % v.length], edge));
  }
  function box(x: number, y: number, b: number, h: number, front: string, top: string, side: string, d = 3) {
    rect(x, y, b, h, front);
    for (let i = 1; i <= d; i++) {
      rect(x + i, y - i, b, 1, top);
      rect(x + b - 1 + i, y - i + 1, 1, h - 1, side);
    }
  }
  function lamp(x: number, y: number, blue = false) {
    if (night) {
      rect(x - 2, y - 2, 6, 6, blue ? "#55faff25" : "#ffaf3729");
      rect(x - 1, y - 1, 4, 4, blue ? "#55faff40" : "#ffcf5050");
    }
    rect(x, y, 2, 2, blue ? "#98ffff" : "#fff29a");
  }
  function flag(x: number, y: number, col: string) {
    for (let j = 1; j <= 12; j++) {
      const top = y + Math.round(Math.sin(j * 0.61 + time) * 1.1);
      rect(x - j, top, 1, Math.ceil((13 - j) / 3), j < 4 ? "ffb85a" : col);
    }
  }
  function sailor(x: number, y: number) {
    rect(x, y - 4, 3, 4, ink);
    rect(x, y - 4, 3, 2, "4488a1");
    rect(x, y - 6, 3, 2, "f6bc80");
    rect(x - 1, y - 7, 5, 1, cream);
    rect(x, y - 8, 3, 1, "c68a40");
  }

  if (era === "camp") {
    for (let i = 4; i >= 0; i--) {
      const x = i * 2,
        y = -2 - i;
      rect(x, y, 33, 3, ink);
      rect(x + 1, y, 31, 2, i % 2 ? "aa5f35" : "9a4c2c");
      rect(x + 2, y, 29, 1, "f5b660");
      rect(x + 30, y, 2, 2, "653224");
      for (const j of [6, 25]) rect(x + j, y, 2, 2, "603224");
    }
    rect(19, -25, 2, 20, rope);
    line(19, -25, 7, -6, rope);
    face(
      [
        [21, -24],
        [35, -10],
        [21, -8],
      ],
      "d1874b",
      "6e4027",
    );
    face(
      [
        [21, -23],
        [30, -12],
        [21, -10],
      ],
      "f9d18a",
    );
    line(23, -18, 26, -13, "924028");
    sailor(10, -5);
    if (night) lamp(25, -8);
    const oar = 6 + Math.round(Math.sin(time) * 5);
    line(13, -10, oar, 0, "412433");
    rect(oar - 1, -1, 3, 2, "e0a24b");
    box(26, -8, 5, 3, "82432a", "e69a46", "613123", 2);
  } else if (era === "village" || era === "medieval" || era === "capital") {
    const big = era === "capital",
      small = era === "village";
    const bow = w - 5,
      deck = small ? -7 : -10;
    // 갑판과 흘수선 사이의 선측은 아래로 갈수록 어두워진다.
    face(
      [
        [1, deck - 3],
        [bow - 1, deck - 4],
        [bow - 4, deck + 2],
        [bow - 12, 0],
        [11, 0],
        [5, -3],
      ],
      "703928",
      ink,
    );
    for (let j = 1; j <= -deck - 2; j++) {
      const a = 5 + Math.floor(j * 0.45);
      rect(a, deck + j, bow - a - 4 - j, 1, ["b46931", "8d4828", "542937"][j % 3]);
    }
    face(
      [
        [1, deck - 3],
        [8, deck - 6],
        [bow - 1, deck - 4],
        [bow - 8, deck],
        [6, deck],
      ],
      "d99548",
      ink,
    );
    for (let i = 9; i < bow - 9; i += 5) line(i, deck - 1, i + 4, deck - 4, "a75930");
    line(5, deck, bow - 9, deck, "ffe09a");
    line(bow - 9, deck, bow - 1, deck - 4, gold);
    line(9, -3, bow - 13, -3, big ? "fabe45" : "db883d");
    if (!small) {
      rect(7, deck + 2, bow - 17, 4, big ? "244568" : "593438");
      for (let i = 10; i < bow - 12; i += 6) {
        rect(i, deck + 2, 4, 3, "ddb066");
        rect(i + 1, deck + 2, 2, 2, night ? "#ffd773" : ink);
      }
      box(3, deck - 8, 12, 7, big ? "235670" : "88353a", "e5bb68", "53263a");
      for (let j = 4; j < 15; j += 4) lamp(j, deck - 6);
      line(2, deck - 9, 17, deck - 9, gold);
      line(bow - 12, deck - 2, w - 1, deck - 10, rope);
      line(bow - 8, deck - 5, w - 1, deck - 10, cream);
    }
    function mast(x: number, top: number) {
      line(x, top + 2, Math.max(4, x - 19), deck - 3, rope);
      line(x, top + 3, Math.min(bow, x + 20), deck - 4, rope);
      rect(x - 1, top, 2, deck - top - 1, ink);
      rect(x, top, 1, deck - top - 2, "ae7541");
      flag(x - 1, top + 1, big ? "e82c49" : small ? "ce592e" : "1d7e96");
      rect(x - 2, top + 6, 5, 2, rope);
      rect(x - 2, top + 6, 5, 1, gold);
    }
    function sail(x: number, y: number, b: number, h: number, accent: string) {
      line(x - b - 1, y - 1, x + b + 2, y - 1, rope);
      for (let j = 0; j < h; j++) {
        const p = j / h;
        const belly = Math.round((2.6 + 0.7 * Math.sin(time)) * Math.sin(p * Math.PI));
        const a = x - b + belly + Math.floor(p * 2),
          z = x + b + belly - Math.floor(p * 2);
        rect(a - 1, y + j, z - a + 2, 1, "725040");
        for (let k = a; k <= z; k++) {
          const u = (k - a) / (z - a);
          if (j > h - 2 && Math.abs(u - 0.5) < 0.35) continue;
          let tone = u < 0.1 ? "d09e6b" : u < 0.3 ? "f1cc94" : u < 0.76 ? "fff2c9" : "eac589";
          if (k === a + 4 || k === z - 3) tone = "e2bb83";
          if (j === 0 || j === h - 2) tone = "c48256";
          if (small && Math.floor((k - a) / 4) % 2 === 0) tone = u < 0.24 ? "ad4332" : "e36839";
          if (!small && Math.abs(k - x - belly) + Math.abs(j - h / 2) < Math.min(4, h * 0.32)) tone = accent;
          if (!small && k === x + belly && j > h / 2 - 1 && j < h / 2 + 2) tone = cream;
          rect(k, y + j, 1, 1, tone);
        }
      }
    }
    if (small) {
      mast(24, -36);
      sail(24, -28, 11, 16, "c55039");
      face(
        [
          [28, -30],
          [44, -14],
          [33, -13],
        ],
        "f9deb0",
        "915331",
      );
      sailor(9, deck - 2);
      if (night) lamp(14, deck - 4);
      box(36, deck - 6, 5, 4, "a54828", "f9ad50", "603134", 2);
    } else {
      const x = big ? 34 : 29;
      mast(x, big ? -55 : -50);
      mast(x + 21, big ? -45 : -40);
      if (big) {
        mast(12, -40);
        sail(11, -31, 7, 10, "244568");
      }
      sail(x + 21, big ? -36 : -31, 8, big ? 10 : 14, "ce3942");
      if (big) sail(x + 21, -24, 9, 10, "ce3942");
      sail(x, big ? -46 : -41, 9, big ? 12 : 10, "d55337");
      sail(x, big ? -32 : -29, 12, big ? 16 : 14, big ? "1e7795" : "b83836");
      for (let i = 0; i < 5; i++) line(x - 6 + i, deck - 2, x - 2 + i, deck - 6, rope);
      sailor(x + 12, deck - 1);
      lamp(bow - 7, deck - 5);
    }
  } else if (era === "industrial") {
    face(
      [
        [1, -10],
        [64, -10],
        [80, -14],
        [74, -4],
        [66, 0],
        [9, 0],
      ],
      "253c4a",
      ink,
    );
    rect(7, -4, 65, 3, "ab3e2d");
    line(2, -10, 68, -10, gold);
    line(68, -10, 79, -13, gold);
    for (let x = 10; x < 69; x += 5) rect(x, -8, 2, 2, night ? "#ffca59" : cream);
    box(26, -19, 36, 8, "f2d59b", cream, "965041");
    for (let x = 28; x < 61; x += 5) rect(x, -18, 3, 4, night ? "#ffd762" : "24536b");
    box(48, -28, 11, 7, "d9af76", cream, "924939");
    rect(49, -27, 9, 4, night ? "#ffb84b" : "20485b");
    rect(53, -27, 1, 4, cream);
    rect(46, -30, 16, 2, ink);
    for (const x of [29, 39]) {
      rect(x, -38, 6, 17, ink);
      rect(x + 1, -35, 4, 12, "b54029");
      rect(x + 1, -35, 1, 12, "ff8551");
      rect(x - 1, -38, 8, 2, ink);
      rect(x, -33, 6, 2, gold);
    }
    line(67, -34, 67, -11, rope);
    line(67, -33, 77, -13, rope);
    rect(60, -34, 7, 3, "ce3731");
    for (let j = -9; j <= 9; j++) {
      const b = Math.round(Math.sqrt(81 - j * j));
      rect(40 - b, -9 + j, 2 * b + 1, 1, ink);
      if (b > 1) rect(41 - b, -9 + j, 2 * b - 1, 1, "b9432e");
    }
    for (let j = 0; j < 10; j++) {
      const a = (j * Math.PI) / 5 + time / 10;
      line(40, -9, 40 + 7 * Math.cos(a), -9 + 7 * Math.sin(a), gold);
    }
    rect(38, -11, 5, 5, ink);
    rect(39, -10, 3, 3, cream);
    sailor(23, -11);
    lamp(70, -14);
  } else {
    const future = era === "future";
    const teal = future ? "#76fbfa" : "ec5940";
    face(
      [
        [1, -13],
        [9, -18],
        [w - 2, -15],
        [w - 12, -9],
        [6, -9],
      ],
      "8fa9aa",
      ink,
    );
    face(
      [
        [1, -13],
        [w - 15, -12],
        [w - 2, -15],
        [w - 12, -2],
        [w - 19, 0],
        [10, 0],
        [3, -5],
      ],
      future ? "293558" : "183c57",
      ink,
    );
    face(
      [
        [w - 15, -11],
        [w - 3, -14],
        [w - 12, -3],
        [w - 18, -2],
      ],
      "395674",
    );
    rect(6, -5, w - 22, 3, future ? "305fd2" : "ae3533");
    rect(10, -2, w - 28, 1, teal);
    line(3, -12, w - 16, -11, cream);
    line(w - 16, -11, w - 3, -14, cream);
    for (let j = 9; j < w - 15; j += 5) rect(j, -9, 2, 1, night ? "#ffeb8c" : "83c7d6");
    if (future) {
      for (let j = 0; j < 3; j++) {
        const x = 9 + j * 6,
          y = -19 - j * 5,
          b = 58 - j * 14;
        face(
          [
            [x, y + 5],
            [x + 3, y],
            [x + b, y],
            [x + b + 8, y + 5],
          ],
          "ecf3ec",
          "52688d",
        );
        rect(x + 5, y + 1, b - 4, 3, "26305e");
        for (let i = x + 6; i < x + b; i += 4) rect(i, y + 1, 3, 2, night ? "#6ce8ff" : "46acda");
        rect(x + 3, y + 4, b + 2, 1, teal);
      }
      face(
        [
          [27, -30],
          [19, -42],
          [25, -42],
          [39, -30],
        ],
        "e2eef5",
        "43518d",
      );
      line(25, -40, 35, -31, "1ea6c8");
      lamp(21, -43, true);
      for (let i = 0; i < 2; i++) {
        const x = 14 + i * 44;
        box(x, -8, 11, 6, "48568b", "a4cffa", "223969", 2);
        rect(x + 1, -7, 9, 3, "#46cdfc");
        rect(x + 2, -6, 7, 1, "#ffffff");
      }
    } else {
      // 후미 조타실, 배기 굴뚝, 세 가지 색의 컨테이너 적층.
      box(6, -25, 14, 12, "e5e1cd", "f6f8ec", "8e9ca7");
      box(4, -30, 19, 6, "f6f4eb", "fff6e2", "697e91");
      rect(4, -31, 20, 1, "c84336");
      for (let i = 6; i <= 21; i += 4) rect(i, -29, 3, 3, night ? "#ffdf7c" : "245172");
      for (let j = 0; j < 2; j++) {
        rect(7, -22 + j * 4, 12, 1, "8093a2");
        for (let i = 0; i < 3; i++) rect(8 + i * 4, -24 + j * 4, 2, 2, night ? "#ffdfa0" : "36587a");
      }
      rect(13, -40, 1, 9, ink);
      rect(10, -37, 7, 1, ink);
      lamp(13, -41);
      rect(21, -24, 5, 10, "973730");
      rect(21, -26, 5, 3, ink);
      for (let i = 0; i < 5; i++) {
        const p = (frame / 12 + i / 5) % 1;
        rect(22 - p * 12, -28 - p * 12, 2 + 3 * p, 2 + 3 * p, "#777a8990");
      }
      const crates = [
        ["ad412b", "ff9455", "722b2a"],
        ["257282", "72cabe", "244155"],
        ["cf922c", "ffe086", "985329"],
      ];
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < (i === 2 ? 2 : 1); j++) {
          const x = 28 + i * 11,
            y = -20 - 8 * j,
            col = crates[(i + j * 2) % 3];
          box(x, y, 10, 7, col[0], col[1], col[2], 2);
          for (let k = 1; k < 10; k += 3) rect(x + k, y + 1, 1, 5, col[2]);
        }
    }
    lamp(w - 10, -15, future);
  }
  return c;
}

export class Shipping {
  private cache = new Map<number, HTMLCanvasElement>();
  private key = "";
  private era = "";
  /** 항구 시계(초)와 마지막으로 맞춘 때. */
  private elapsed = 0;
  private last = 0;
  private firstFreight = Infinity;
  /** 배와 열차가 부두에 서서 쉬는 중인지. */
  resting = false;
  draw(ctx: CanvasRenderingContext2D, land: EuropeLand, frameState: Frame, closed: boolean) {
    const { hero: sheet, plan: { era, points }, right, now, light: { dark }, resting: idle, probe } = frameState;
    const restart = this.era !== era || closed || points < 9;
    if (restart) {
      this.era = era;
      this.elapsed = era === "industrial" || land.era.path === "road" ? 0 : 3;
      this.resting = false;
    } else {
      const next = harborClock(this.elapsed, (now - this.last) / 1000, idle, this.elapsed >= this.firstFreight);
      this.resting = idle && next === this.elapsed;
      this.elapsed = next;
    }
    this.last = now;
    // 선로가 완공되기 전에 이미 내린 짐은 창고로 보낸다.
    const elapsed = this.elapsed;
    const t = elapsed % voyageTime;
    if (points < railOpen || restart) this.firstFreight = Infinity;
    if (points >= railOpen && this.firstFreight === Infinity)
      this.firstFreight = t < 6 + pickup * 3 ? elapsed : elapsed + voyageTime - t;
    const { x: offset, inbound, speed, link } = voyage(t, right, land.shore);
    const x = land.shore + offset;
    const y = GY + 18 + Math.round(Math.sin(now / 820) * (1 - 0.8 * link));
    const w = lengths[era];
    const ship = { x: offset, y, width: w, inbound };
    const port = () =>
      drawPort(ctx, sheet, land, era, points, now, t, dark, closed, ship, link, elapsed >= this.firstFreight, this.resting, probe);
    if (closed) {
      port();
      return;
    }
    const night = Math.round(dark * 4) / 4;
    if (this.key !== era + night) {
      this.cache.clear();
      this.key = era + night;
    }
    const frame = era === "industrial" ? Math.round(offset * 2) % 12 : Math.floor(now / 145) % 12;
    let sprite = this.cache.get(frame);
    if (!sprite) {
      sprite = paint(era, frame, night);
      this.cache.set(frame, sprite);
    }
    ctx.save();
    ctx.translate(x + (inbound ? w : 0), y);
    if (inbound) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = false;
    // 수면에 반사되는 선체와 돛. 파도에 맞춰 가로줄마다 반사 위치가 달라진다.
    ctx.fillStyle = "#0b2a4d77";
    ctx.fillRect(3, 0, w - 9, 3);
    for (let j = 0; j < 6; j++) {
      ctx.globalAlpha = 0.46 - j * 0.057;
      const offset = Math.round(Math.sin(now / 390 + j * 2) * 3);
      ctx.drawImage(sprite, 0, waterline - 3 - j * 4, w, 3, offset, j + 1, w, 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(sprite, 0, -waterline);
    // 뒷항로의 통신선이 큰 배의 선체 뒤로 들어가면 수신·송신 표찰도 가린다.
    if (probe?.hint && inside(probe, x, y - waterline, w, sprite.height)) {
      const column = Math.floor(probe.x - x);
      const row = Math.floor(probe.y - y + waterline);
      if (pen(sprite).getImageData(inbound ? w - 1 - column : column, row, 1, 1).data[3]) probe.hint = undefined;
    }
    if (era === "industrial") {
      for (const stack of [32, 42])
        for (let i = 0; i < 6; i++) {
          const p = (now / 1800 + i / 6 + stack * 0.037) % 1;
          ctx.globalAlpha = (1 - p) * 0.72;
          ctx.fillStyle = night ? "#bcc8da" : "#666078";
          ctx.fillRect(Math.round(stack - 2 - p * 17), -39 - Math.round(p * 16), 4 + Math.round(p * 7), 3 + Math.round(p * 4));
        }
      ctx.globalAlpha = 1;
    }
    const foam = night > 0.5 ? "#a2d8f7" : "#e3ffff";
    for (let i = 0; i < Math.ceil(32 * speed); i++) {
      const p = (now / 1100 + noise(i, 1, 428)) % 1;
      const u = 8 - p * (8 + speed * 22);
      ctx.fillStyle = i % 4 ? foam : "#54b0cc";
      ctx.fillRect(Math.round(u), Math.round(1 + p * ((i % 5) - 2)), 1 + (i % 4), 1);
      if (i % 3 === 0) ctx.fillRect(w - 12 + Math.round(p * 5), -Math.round(9 * p * (1 - p) * speed), 2, 1);
    }
    ctx.restore();
    port();
  }
}

// 뒤쪽 항로의 소형선. 수신은 청록색, 송신은 주황색 화물을 싣는다.
export function freighter(
  ctx: CanvasRenderingContext2D,
  era: string,
  x: number,
  y: number,
  inbound: boolean,
  moving: boolean,
  now: number,
  dark: number,
) {
  const night = dark > 0.62;
  const modern = era === "modern" || era === "future";
  const cargo = inbound ? "#2caaaf" : "#e2753c";
  const wood = night ? "#643d3a" : "#9f522d";
  const r = (a: number, b: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(a), Math.round(b), w, h);
  };
  ctx.save();
  ctx.translate(Math.round(x) + (inbound ? 24 : 0), GY + y + Math.round(Math.sin(now / 780 + y)));
  if (inbound) ctx.scale(-1, 1);
  r(3, 0, 17, 2, "#14386188");
  r(1, -5, 21, 3, "#212635");
  r(3, -3, 17, 3, "#212635");
  r(2, -5, 19, 1, "#f7c57b");
  r(3, -4, 17, 2, modern ? "#355179" : wood);
  r(4, -2, 15, 1, cargo);
  r(21, -6, 3, 1, "#30273a");
  r(19, -5, 4, 1, wood);
  if (era === "industrial") {
    r(3, -12, 7, 7, "#eed198");
    r(4, -11, 5, 3, "#26374a");
    r(5, -18, 3, 6, "#ae4831");
    r(4, -18, 5, 2, "#30273a");
  } else if (modern) {
    r(2, -12, 8, 7, "#26374a");
    r(3, -11, 6, 6, night ? "#8c9bbd" : "#f3eee0");
    r(2, -9, 8, 2, night ? "#ffdc79" : "#1d536b");
    r(5, -15, 1, 4, "#253854");
    r(4, -16, 2, 2, era === "future" ? "#6cfeff" : "#ff5930");
  } else if (era !== "camp") {
    r(8, -19, 1, 14, "#412d2e");
    for (let j = 0; j < 10; j++) {
      r(9, -17 + j, 1 + Math.floor(j * 0.84), 1, night ? "#8597b2" : "#fff1c9");
      r(7 - Math.floor(j / 2), -17 + j, 1 + Math.floor(j / 2), 1, night ? "#ac785d" : "#e4aa64");
    }
    r(4, -19, 4, 2, cargo);
  }
  for (const a of [11, 16]) {
    r(a, -9, 4, 4, cargo);
    r(a, -9, 4, 1, "#ffdea0");
    r(a + 2, -8, 1, 3, "#45333170");
  }
  if (night) {
    r(18, -7, 2, 2, "#fff697");
    r(17, 1, 4, 1, "#ffc75a99");
  }
  if (moving)
    for (let i = 0; i < 7; i++) {
      const p = (now / 950 + noise(i, y, 872)) % 1;
      r(3 - p * 13, p * 3 + (i % 2) - 1, 2, 1, night ? "#74a2c8" : "#deffff");
    }
  ctx.restore();
}
