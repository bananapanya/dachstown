import { clamp, mix, noise, rgb, type Rgb } from "../../art";
import { facades, imperial, type Facade } from "./facades";

// 왕성의 회색 석회암과 청회색 기와의 중간색을 쓴다. 가장 밝은 테두리는 왕성에 남긴다.
const slate = ["2e324d", "384a70", "506d9e", "718fc0", "9cb0c5"].map(rgb);
const tile = ["573142", "8a4840", "bf733d", "dd9352", "e7ba73"].map(rgb);
const patina = ["243b48", "2b5459", "397e78", "5da090", "97bba3"].map(rgb);
const keep = ["36344d", "53536a", "817e8a", "a29c98", "c0b6a7", "d2c8b5"].map(rgb);
// 붉은 절벽 앞의 성벽은 차가운 잿빛으로, 흑요석 기와는 그보다 한 단계 어둡게 한다.
const basalt = ["19172c", "2b273f", "48415c", "635b77", "95889b", "b9a8ac"].map(rgb);
const iron = ["392735", "492d3e", "633b45", "824446", "ac6452"].map(rgb);
const timber = ["32253b", "53374a", "815046", "b58258", "e0af74"].map(rgb);
const lantern = rgb("e7b974");
const obsidian = ["151327", "26223f", "383558", "56557e", "9994bf"].map(rgb);
const porphyry = ["181627", "312c48", "514e6c", "817994", "b0a1b2"].map(rgb);
const brass = ["835045", "cd8955", "ffd894"].map(rgb);
const marble = ["363956", "626a85", "8993ae", "b2baca", "d5d8dd", "f8f4e9"].map(rgb);
const gold = ["805133", "ad7130", "d99d42", "f7ca6c", "ffecae"].map(rgb);
const azure = ["233961", "385896", "5686c2", "83b8e3", "bfebff"].map(rgb);
// 신전의 넓은 면은 주변 석축의 회갈색을 섞고, 일륜 중심에만 원래의 흰색을 남긴다.
const shrineHaze = rgb("766f70");
const ivory = marble.map((c) => mix(c, shrineHaze, 0.34));
const gilt = gold.map((c) => mix(c, shrineHaze, 0.24));
const enamel = azure.map((c) => mix(c, shrineHaze, 0.27));
const amethyst = rgb("9866a4");
const violet = rgb("d89af0");
const materials = (stone: Rgb[]): Record<string, Rgb> => ({
  "#": timber[0],
  "-": timber[1],
  "=": timber[2],
  "+": timber[3],
  "*": timber[4],
  a: stone[0],
  b: stone[1],
  c: stone[2],
  d: stone[3],
  e: stone[4],
  o: timber[1],
  r: tile[1],
  R: tile[2],
  "!": tile[4],
  g: patina[2],
  G: patina[4],
  B: slate[2],
  v: amethyst,
  V: violet,
});
const roofs: Partial<Record<Facade, Rgb[]>> = { barn: tile, mill: tile, inn: patina, burrow: patina };
// 가게와 관저의 측벽은 처마 폭보다 짧게 뒤로 물린다.
const sideDepth: Partial<Record<Facade, number>> = { manor: 4, tenement: 3, bazaar: 3, arsenal: 4, smelter: 2 };
const masonry = materials(keep);
const volcanic: Record<string, Rgb> = {
  ...materials(porphyry),
  "#": obsidian[0],
  "=": brass[0],
  "+": brass[1],
  "*": brass[2],
  o: rgb("ac6c51"),
  r: rgb("762c4b"),
  R: rgb("c04a4b"),
};

type Pen = (x: number, y: number, color: Rgb, light?: Rgb) => void;

/** 성벽과 집은 지면의 앞뒤 순서대로 그린다. 좌표는 건물의 바닥 중앙을 기준으로 한다. */
export class Mason {
  // 건물 앞에 선 병력과 뒤 골목을 지나는 병력을 구별하는 기준.
  foot = 0;

  constructor(
    private readonly dot: Pen,
    private readonly shadow: (x: number, y: number, width: number, depth: number) => void,
  ) {}

  private box(x: number, y: number, w: number, h: number, color: Rgb, light?: Rgb) {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) this.dot(x + i, y + j, color, light);
  }

  private window(x: number, y: number, h: number, glow: Rgb) {
    this.box(x, y - h, 2, h, keep[0], glow);
    this.dot(x, y, keep[3]);
  }

  facade(name: Facade, x: number, y: number, mirrored = false) {
    this.foot = y;
    const art = facades[name];
    const w = Math.max(...art.map((row) => row.length));
    const left = x - (w >> 1);
    const enemy = name in imperial;
    const stone = enemy ? volcanic : masonry;
    const roof = enemy ? obsidian : (roofs[name] ?? slate);
    const side = sideDepth[name] ?? 0;
    this.shadow(left, y, w + side, enemy ? 7 : w < 14 ? 2 : 4);
    // 보이는 면에서 오른쪽 뒤로 처마와 벽체를 잇는다. 좌우를 뒤집어도 광원은 왼쪽에 둔다.
    for (let k = side; k > 0; k--) {
      for (const [j, row] of art.entries()) {
        for (let i = 0; i < row.length; i++) {
          const key = row[i];
          if (key === "." || key === "+") continue;
          const eave = key === "1" || j === art.length - 1;
          const shade = eave || k === side ? obsidian[0] : key >= "2" && key <= "5" ? obsidian[2] : porphyry[1];
          const at = mirrored ? w - 1 - i : i;
          this.dot(left + at + k, y - art.length + j - (k >> 1), shade);
        }
      }
    }
    for (const [j, row] of art.entries()) {
      for (let i = 0; i < row.length; i++) {
        const key = row[i];
        if (key === ".") continue;
        let color = stone[key] ?? roof[Number(key) - 1];
        if (enemy) {
          // 지붕과 석재의 윗면에만 빛이 닿고 처마 바로 아래에는 한 줄 그늘이 진다.
          const above = art[j - 1]?.[i] ?? ".";
          const leftKey = row[mirrored ? i + 1 : i - 1] ?? ".";
          const rightKey = row[mirrored ? i - 1 : i + 1] ?? ".";
          if (key >= "a" && key <= "e") {
            if (above === ".") color = porphyry[key === "a" ? 2 : 4];
            else if (above === "1" && key !== "a") color = porphyry[1];
            else if (leftKey === "." && key !== "a") color = porphyry[3];
            else if (rightKey === "." || j === art.length - 1) color = porphyry[0];
          } else if (key >= "2" && key <= "5" && above === ".") {
            color = obsidian[key === "2" ? 3 : 4];
          } else if (key === "3" && (leftKey === "4" || leftKey === "5")) color = obsidian[3];
        }
        const hot = (name === "smithy" || name === "smelter") && (key === "R" || key === "!");
        const light =
          key === "v" || key === "V" ? violet : key === "o" || (hot && key === "!") ? lantern : hot ? tile[3] : undefined;
        if (name === "smelter" && hot) color = key === "!" ? brass[2] : tile[3];
        this.dot(left + (mirrored ? w - i - 1 : i), y - art.length + j, color, light);
      }
    }
  }

  /** 왕성보다 낮은 처마. 층은 창과 들보로 구분하고, 벽은 한 색면으로 남긴다. */
  house(x: number, y: number, floors: number, style: number, shop: boolean, evil: boolean) {
    this.foot = y;
    const roof = evil ? obsidian : [tile, slate, patina, tile][style % 4];
    const face = evil ? basalt : timber;
    const lit = evil ? tile[3] : lantern;
    const w = 6 + (style % 2);
    const side = 5 + style;
    const top = y - 6 * floors - 2;
    const gable = x - (side >> 1),
      left = gable - w,
      right = gable + w;
    this.shadow(left, y, w * 2 + side, 3 + floors);
    this.box(left, top, w * 2 + 1, y - top, face[1]);
    this.box(left + 1, top, w * 2 - 1, y - top - 1, face[3]);
    for (let i = 1; i <= side; i++) {
      const at = right + i,
        lift = Math.floor(i / 3);
      this.box(at, top - lift, 1, y - top, i === side ? face[1] : face[2]);
      if (i % 4 === 2) this.box(at, top + 3 - lift, 1, 3, face[1], lit);
    }
    for (let j = 1; j < floors; j++) {
      const base = y - j * 6;
      this.box(left, base - 1, w * 2 + 1, 1, face[2]);
      for (const dx of [-3, 2]) {
        this.box(gable + dx, base - 5, 2, 3, face[1], lit);
        this.dot(gable + dx, base - 2, face[4]);
      }
    }
    this.box(gable - 2, y - 4, 5, 4, face[1]);
    this.box(gable - 1, y - 5, 3, 5, face[0]);
    this.box(left + 1, top + 1, 1, y - top - 2, face[4]);
    this.box(gable + 3, y - 5, 2, 3, face[1], lit);
    const rise = 6 + (style % 3);
    if (style % 2) this.box(right + 1, top - rise - 2, 2, 6, keep[2]);
    // 왕성의 슬레이트 지붕처럼 긴 용마루에서 양쪽으로 내려온다.
    for (let j = 0; j <= rise; j++) {
      const r = Math.round(((w + 1) * j) / rise);
      for (let i = -r; i <= r + side; i++) {
        const edge = i === -r || i === r + side;
        const tone = j === rise ? 0 : edge || !j ? 4 : i > r ? 1 : j % 3 === 0 ? 3 : 2;
        this.dot(gable + i, top + j - rise, roof[tone]);
      }
    }
    if (!shop) {
      this.box(left - 1, top + 1, w * 2 + 3, 1, face[2]);
      // 2층 집은 문 위 작은 차양과 돌계단으로 골목에 잇는다.
      if (floors > 1) {
        this.box(gable - 3, y - 6, 7, 1, roof[2]);
        this.box(gable - 2, y - 7, 5, 1, roof[3]);
        this.box(gable - 2, y, 5, 1, keep[2]);
        this.box(gable - 3, y + 1, 7, 1, keep[3]);
      }
      return;
    }
    for (let i = -w; i <= w; i++) {
      const color = Math.floor((i + w) / 3) % 2 ? roof : timber;
      this.box(gable + i, y - 7, 1, 2, color[3]);
      this.dot(gable + i, y - 5, color[2]);
      if (Math.abs(i) === w) this.box(gable + i, y - 5, 1, 5, timber[1]);
    }
  }

  /** 단면이 드러나는 석축. 꺾이는 모서리에는 부벽이 서고 오목한 면에 그늘이 진다. */
  wall(left: number, right: number, y0: number, y1: number, h: number, evil: boolean) {
    const rock = evil ? basalt : keep;
    for (let x = left; x < right; x++) {
      const base = Math.round(y0 + ((y1 - y0) * (x - left)) / (right - left));
      this.foot = base;
      const column = (x - left) % 24;
      const lit = y0 < y1 ? 1 : 0;
      this.shadow(x, base, 1, 5);
      for (let j = 0; j <= h + 3; j++) {
        const seam = (x + (j >> 2) * 3) % 7 === 0 && j % 4 < 2;
        const shade = noise(x >> 2, j >> 2, left) > 0.76 ? 1 : 0;
        let c = 1 + lit + shade + Number(!seam);
        if (column < 3) c = column === 0 ? 3 : column === 2 ? 1 : 2;
        if (j < 2) c = 1;
        if (j === h - 2) c = 1;
        if (j === h - 1) c = 4;
        if (j > h && x % 6 > 2) continue;
        if (j === h + 3) c = 4;
        this.dot(x, base - j, rock[c]);
      }
      if (column === 10) this.box(x, base - h + 4, 1, 3, rock[1]);
    }
  }

  tower(x: number, y: number, h: number, r: number, evil: boolean, steeple = false) {
    this.foot = y;
    const shrine = steeple && !evil;
    const rock = evil ? basalt : shrine ? ivory : keep;
    const roof = evil ? obsidian : shrine ? enamel : slate;
    const glow = evil ? tile[3] : shrine ? enamel[4] : lantern;
    const eave = y - h;
    this.shadow(x - r, y, r * 2, 10);
    for (let i = -r; i <= r; i++) {
      const bevel = Math.floor(Math.abs(i) / 4);
      for (let j = 0; j < h; j++) {
        const joint = (i + r + (j >> 2) * 3) % 6 === 0 || j % 4 === 0;
        const facet = Math.abs(i) === r ? 0 : i < -r / 2 ? 2 : i < 2 ? 4 : i < r - 2 ? 3 : 1;
        const band = j === h - 2 || j === 3 || j === h - 12;
        const c = band ? 1 : clamp(facet - Number(joint), 0, 5);
        const stone = shrine && facet > 0 ? ivory[facet + Number(!joint)] : rock[c];
        this.dot(x + i, y - j - bevel, shrine && band ? gilt[facet > 2 ? 3 : 1] : stone);
      }
    }
    for (let j = 0; j < h - 7; j += 10) {
      for (const i of [-3, 1]) {
        this.window(x + i, eave + 7 + j, steeple ? 4 : 3, glow);
        if (shrine) this.box(x + i, eave + 7 + j, 2, 1, gilt[2]);
      }
    }
    if (evil && !steeple) {
      for (let i = -r - 2; i <= r + 2; i++) {
        const spike = Math.abs(i) > r - 2 ? Math.abs(i) - r + 10 : i % 4 ? 0 : 5;
        this.box(x + i, eave - spike, 1, spike + 3, rock[i % 4 === 0 ? 4 : i < 0 ? 2 : 1]);
        if (spike) this.dot(x + i, eave - spike, tile[3], lantern);
      }
      this.box(x - r - 2, eave + 2, 2 * r + 5, 2, rock[0]);
      this.box(x - 2, eave - 1, 5, 11, volcanic.r);
      this.box(x - 1, eave + 2, 3, 3, tile[4], tile[3]);
      return;
    }
    const rise = steeple ? 12 : r + 4;
    for (let j = 0; j <= rise; j++) {
      const w = Math.floor((r + 3) * (j / rise) ** 1.38);
      for (let i = -w; i <= w; i++) {
        const c = j === rise ? 0 : i === -w ? 4 : i > w * 0.6 ? 1 : i < -w * 0.22 ? 3 : 2;
        const shingle = roof[j % 5 === 4 ? Math.max(0, c - 1) : c];
        const trim = j === rise - 1 || (j < 5 && Math.abs(i) === w);
        this.dot(x + i, eave + j - rise - (Math.abs(i) >> 2), shrine && trim ? gilt[i <= 0 ? 3 : 1] : shingle);
      }
    }
    this.box(x, eave - rise - 3, 1, 5, shrine ? gilt[2] : timber[1]);
    this.dot(x, eave - rise - 4, shrine ? gilt[4] : lantern, glow);
  }

  /** 연합이 수복한 신전의 흰 돔을 금빛 늑재로 나눈다. */
  hall(x: number, y: number, evil: boolean) {
    this.foot = y;
    const stone = evil ? basalt : ivory;
    this.shadow(x - 14, y, 29, 6);
    for (let i = -14; i <= 14; i++) {
      const side = Math.abs(i);
      const rise = Math.round(11 * Math.sqrt(1 - (i / 14) ** 2));
      const shade = i < -8 ? 3 : i > 7 ? 2 : 4;
      this.box(x + i, y - 16, 1, 16, stone[shade]);
      this.box(x + i, y - 2, 1, 2, stone[2]);
      for (let j = 0; j <= rise; j++) {
        const span = Math.sqrt(1 - (j / 11) ** 2);
        const rib = side === Math.round(7 * span);
        const rim = j === rise || j <= 1 || rib;
        const face = i > 7 * span ? 2 : i > 2 ? 3 : i < -9 * span || i >= 0 || j < 4 ? 4 : 5;
        const color = evil ? obsidian[rim ? 3 : face - 2] : rim ? gilt[j === 0 ? 0 : i > 4 ? 2 : 3] : ivory[face];
        this.dot(x + i, y - 16 - j, color);
      }
    }
    for (const dx of [-9, -5, 4, 8]) this.window(x + dx, y - 4, 7, evil ? tile[3] : enamel[4]);
    this.box(x - 2, y - 9, 5, 9, stone[1]);
    this.box(x - 1, y - 11, 3, 11, stone[0]);
    this.box(x - 2, y - 30, 5, 4, evil ? iron[1] : gilt[2]);
    this.box(x, y - 33, 1, 4, evil ? timber[4] : gilt[3]);
    if (!evil) this.portico(x, y);
  }

  /** 연합 신전의 돔 전면에 금빛 일륜과 돌기둥 회랑을 세운다. */
  private portico(x: number, y: number) {
    for (let i = -13; i <= 13; i++) {
      const rise = Math.round((13 - Math.abs(i)) * 0.5);
      this.box(x + i, y - 13 - rise, 1, rise + 2, enamel[i < 0 ? 2 : 1]);
      this.dot(x + i, y - 13 - rise, gilt[3]);
      this.dot(x + i, y - 12 - rise, ivory[5]);
      this.dot(x + i, y - 11, gilt[2]);
    }
    for (const dx of [-11, -6, 6, 11]) {
      this.box(x + dx - 1, y - 10, 3, 10, ivory[2]);
      this.box(x + dx - 1, y - 10, 2, 10, ivory[4]);
      this.box(x + dx - 1, y - 8, 1, 6, ivory[5]);
      for (const j of [-10, -2]) {
        this.box(x + dx - 2, y + j, 5, 2, ivory[4]);
        this.box(x + dx - 2, y + j, 5, 1, gilt[3]);
      }
    }
    for (let j = 0; j < 5; j++) this.box(x - 12 - j, y + j, 25 + 2 * j, 1, ivory[j % 2 ? 2 : 4]);
    this.box(x - 1, y - 8, 3, 8, enamel[1]);
    this.box(x, y - 7, 1, 7, enamel[3], enamel[4]);
    for (let i = -3; i <= 3; i++) {
      const h = Math.round(Math.sqrt(9 - i * i));
      for (const sign of [-1, 1]) {
        this.dot(x + i, y - 32 + sign * h, gilt[3], gilt[4]);
        this.dot(x + sign * h, y - 32 + i, gilt[3], gilt[4]);
      }
      const ray = i === 0 ? 2 : Math.abs(i) === 1 ? 1 : 0;
      this.box(x + i, y - 15 - ray, 1, 1 + 2 * ray, gilt[3], gilt[3]);
    }
    this.dot(x, y - 15, ivory[5], gilt[4]);
    this.box(x - 1, y - 33, 3, 3, enamel[3], enamel[4]);
    this.dot(x, y - 32, marble[5], gold[4]);
  }

  /** 흑요석 신전. 위로 휘어진 두 뿔 사이에 자수정이 떠 있고 양옆 제단에는 깃발이 걸린다. */
  eclipse(x: number, y: number) {
    this.foot = y;
    this.shadow(x - 20, y, 41, 8);
    for (let i = -20; i <= 20; i++) {
      const d = Math.abs(i);
      const h = d < 10 ? 25 - d : 14 + Math.round(4 * ((d - 10) / 10) ** 2);
      const face = i < -10 ? 3 : i > 10 ? 1 : 2;
      for (let j = 0; j <= h; j++) {
        const opening = d < 5 && j < 15 - d;
        const border = d < 6 && j < 17 - d;
        const c = opening ? 0 : border ? 4 : j % 5 ? face : face - 1;
        const color = j === h ? brass[1] : j >= h - 3 ? obsidian[j === h - 3 ? 0 : i < 0 ? 3 : 1] : porphyry[c];
        this.dot(x + i, y - j, color);
      }
    }
    for (const side of [-1, 1]) {
      // 검은 아치의 안쪽에만 금박을 두르고 양 끝에 푸른 봉헌석을 끼운다.
      for (let i = 0; i <= 5; i++) this.dot(x + side * i, y - 16 + i, gold[side < 0 ? 3 : 2]);
      this.box(x + side * 5, y - 10, 1, 8, marble[3]);
      this.box(x + side * 5 - 1, y - 11, 3, 2, gold[2]);
      this.dot(x + side * 5, y - 11, azure[4], azure[4]);
      // 외벽 끝의 작은 첨탑은 측랑보다 높고, 가운데 성물보다 낮다.
      for (const d of [7, 17]) {
        const col = x + side * d;
        const h = d === 7 ? 17 : 19;
        this.box(col - 2, y - h, 5, h, porphyry[0]);
        this.box(col - 1, y - h, 2, h, porphyry[2]);
        this.box(col - 1, y - h + 1, 1, h - 3, porphyry[4]);
        for (let j = 0; j < 7; j++) {
          const r = Math.floor((6 - j) / 2);
          this.box(col - r, y - h - j, 2 * r + 1, 1, obsidian[1]);
          this.dot(col - r, y - h - j, obsidian[4]);
        }
        for (const j of [2, h]) this.box(col - 2, y - j, 5, 1, brass[1]);
        this.box(col, y - h + 3, 1, 5, amethyst, violet);
      }
      const flag = x + side * 12;
      this.box(flag - 2, y - 11, 5, 8, iron[3]);
      for (let j = -2; j <= 2; j++) {
        const dx = Math.min(1, 2 - Math.abs(j));
        this.dot(flag - dx, y - 8 + j, timber[4]);
        this.dot(flag + dx, y - 8 + j, timber[4]);
      }
      this.box(flag - 1, y - 3, 3, 1, iron[3]);
      this.dot(flag, y - 2, iron[3]);
      for (let j = 0; j <= 12; j++) {
        const at = x + side * Math.round(3 + 7 * Math.sin(j / 8));
        const r = Math.floor((12 - j) / 5);
        this.box(at - r, y - 21 - j, 2 * r + 1, 1, obsidian[1]);
        this.dot(at - side * r, y - 21 - j, j > 8 ? gold[3] : marble[3]);
      }
    }
    // 문 안쪽으로 들어갈수록 좁아지는 제단과 봉헌석.
    this.box(x - 4, y - 2, 9, 2, porphyry[2]);
    this.box(x - 3, y - 3, 7, 1, porphyry[3]);
    this.box(x - 1, y - 6, 3, 3, porphyry[1]);
    this.box(x - 2, y - 7, 5, 1, gold[3]);
    this.box(x, y - 10, 1, 3, azure[4], azure[4]);
    for (let j = -4; j <= 4; j++) {
      const w = Math.floor((5 - Math.abs(j)) * 0.65);
      this.box(x - w, y - 29 + j, 2 * w + 1, 1, amethyst, violet);
      this.dot(x - (w >> 1), y - 29 + j, violet, azure[4]);
    }
    for (let j = 0; j < 4; j++) this.box(x - 19 - j, y + j, 39 + 2 * j, 1, porphyry[j % 2 ? 1 : 3]);
  }

  clock(x: number, y: number, evil: boolean) {
    this.tower(x, y, 22, 6, evil);
    const rock = evil ? basalt : keep;
    const cy = y - 16;
    for (let j = -4; j <= 4; j++) {
      for (let i = -4; i <= 4; i++) {
        const r = i * i + j * j;
        if (r > 18) continue;
        if (r > 12) this.dot(x + i, cy + j, rock[1]);
        else this.dot(x + i, cy + j, evil ? tile[2] : keep[5], evil ? tile[3] : lantern);
      }
    }
    this.box(x, cy - 3, 1, 4, rock[0]);
    for (let i = 0; i <= 2; i++) this.dot(x + i, cy + (i >> 1), rock[0]);
  }

  gate(x: number, y: number, evil: boolean) {
    this.foot = y;
    const rock = evil ? basalt : keep;
    for (let i = -10; i <= 10; i++) {
      const arch = Math.round(Math.sqrt(Math.max(0, 49 - i * i)));
      for (let j = 0; j < 15; j++) {
        const opening = Math.abs(i) <= 5 && j < 4 + arch;
        const ring = Math.abs(i) <= 7 && j < 6 + arch;
        const c = opening ? 0 : ring ? ((i + j) % 4 === 0 ? 2 : 4) : j % 4 ? 2 : 1;
        this.dot(x + i, y - j, rock[c]);
      }
      if (i % 3 === 0 && Math.abs(i) < 7) this.box(x + i, y - 10, 1, 3, rock[2]);
    }
    this.box(x - 11, y - 15, 23, 2, rock[3]);
    this.box(x - 1, y - 16, 3, 4, evil ? tile[2] : slate[2]);
    this.dot(x, y - 14, lantern, lantern);
  }
}
