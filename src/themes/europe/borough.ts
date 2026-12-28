/** 포도밭에서 구시가를 지나 바닷가까지. 모든 좌표는 마을 원본 도트 기준이다. */
import { mix, noise, rgb, type Rgb } from "../../art";
import { Kind } from "../../land";
import { season } from "../../season";
import { borough, coastExtension, type trails } from "./valley";

import {
  ink,
  umber,
  timber,
  oak,
  sand,
  cream,
  white,
  gold,
  iron,
  glass,
  water,
  snow,
  tile,
  slate,
  blue,
  copper,
  thatch,
  ice,
  walls,
  pavement,
  paving,
  brick,
  cloth as fascia,
  hipRoof,
  type Painter,
} from "./style";

const [rose, grape, lilac] = ["dc5360", "543860", "b381bd"].map(rgb);
const leaves = ["274442", "366048", "508149", "80a74f", "b0c969"].map(rgb);
const autumn = ["603c35", "93532f", "c87a37", "e2a84e", "f6cf71"].map(rgb);

export function drawBorough(era: string, shore: number, height: number, paths: ReturnType<typeof trails>, paint: Painter) {
  const { pixel, pane, shade, glow, winter } = paint;
  const { start, end, winery, tram } = borough(shore, era);
  const [upper, lower] = paths;
  const village = era === "village",
    medieval = era === "medieval";
  const future = era === "future";
  const vine = season === "autumn" ? autumn : leaves;
  const rect = (x: number, y: number, w: number, h: number, c: Rgb, kind = Kind.Thing) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pixel(x + i, y + j, c, kind);
  };
  const window = (x: number, y: number, w: number, h: number, modern = false) => {
    rect(x - 1, y - 1, w + 2, h + 2, ink);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) pane(x + i, y + j, j === 0 && (modern || i === 0) ? water : glass);
    if (w > 2 && !modern) rect(x + 1, y, 1, h, timber);
    rect(x - 1, y + h + 1, w + 2, 1, white);
  };
  const cypress = (x: number, y: number, h: number) => {
    shade(x - 2, y, 5, 7);
    rect(x - 1, y - 7, 2, 8, umber);
    for (let j = 0; j < h; j++) {
      const r = Math.floor(Math.min(j * 0.24, 3.3, (h - j) * 0.8) + noise(x, j, 812) * 0.85);
      for (let i = -r; i <= r; i++) {
        const t = noise(x + i, j >> 1, 813);
        pixel(x + i, y - h + j - 3, winter && t < 0.22 ? snow : leaves[i > 0 ? 0 : i === -r && t > 0.38 ? 3 : t < 0.6 ? 1 : 2]);
      }
    }
  };
  const boxFlowers = (x: number, y: number, w: number) => {
    rect(x, y, w, 2, umber);
    rect(x, y - 1, w, 2, leaves[1]);
    for (let i = 0; i < w; i += 2) {
      const hue = noise(x + i, y, 820);
      rect(x + i, y - 1 - Math.round(hue * 2), 2, 2, winter ? snow : hue < 0.27 ? white : hue < 0.6 ? rose : leaves[3]);
    }
  };

  // 등고선을 따라 돌을 쌓고 말뚝 사이에 포도 덩굴을 올린다.
  function vineyard(left: number, right: number, base: (x: number) => number, rows: number) {
    for (let n = rows - 1; n >= 0; n--) {
      for (let x = left + n * 4; x < right + n * 4; x++) {
        const y = base(x) - n * 8;
        const u = x - left - n * 4;
        const post = u % 15;
        const ridge = noise(x >> 2, n, 770);
        if (n === 0) {
          rect(x, y + 1, 1, 3, umber);
          pixel(x, y + 1, winter ? snow : cream);
          pixel(x, y + 2, u % 6 === 0 ? timber : sand);
        }
        rect(x, y - 6, 1, 7, winter ? snow : ridge < 0.3 ? sand : walls[0], Kind.Grass);
        pixel(x, y, timber);
        if (post < 2) {
          rect(x, y - 8, 1, 9, post ? umber : oak);
          pixel(x, y - 8, cream);
        } else {
          pixel(x, y - 5, timber);
          if (post === 7) rect(x, y - 5, 1, 6, timber);
        }
        if (winter) {
          pixel(x, y - 6, post % 4 ? slate[3] : timber);
          if (post === 6 || post === 8) pixel(x, y - 3, umber);
          continue;
        }
        const h = 4 + Math.round(2 * ridge);
        for (let j = 0; j < h; j++)
          pixel(x, y - j - 2, vine[Math.min(4, Math.floor(j * 0.62 + noise((x + n * 3) >> 2, j >> 1, 771) * 1.6))]);
        if ((post === 6 || (post === 12 && ridge > 0.48)) && x + 2 < right + n * 4) {
          const berry = season === "spring" ? leaves[4] : lilac;
          const dark = season === "spring" ? leaves[2] : grape;
          rect(x - 2, y - 4, 3, 3, dark);
          pixel(x - 1, y - 1, dark);
          pixel(x - 2, y - 4, berry);
          pixel(x - 1, y - 3, berry);
        }
      }
    }
  }

  function estate(cx: number, y: number) {
    const x = cx - 20;
    shade(x, y, 43, 6);
    cypress(x - 5, y - 2, 21);
    cypress(x + 43, y - 1, 26);
    cypress(x + 49, y, 17);
    rect(x, y - 14, 39, 15, umber);
    rect(x + 1, y - 13, 34, 13, walls[0]);
    rect(x + 35, y - 13, 3, 13, oak);
    hipRoof(paint, x - 1, y - 14, 37, 7, village ? thatch : tile);
    for (const i of [4, 10, 26, 31]) window(x + i, y - 9, 2, 4);
    for (let j = 0; j < 9; j++) {
      const r = Math.min(4, j + 2);
      rect(cx - r, y - 8 + j, r * 2 + 1, 1, umber);
      for (let i = 1 - r; i < r; i++) if (j > 0) pixel(cx + i, y - 8 + j, i % 3 ? timber : oak);
    }
    if (!village && !tram) {
      rect(x + 3, y - 26, 14, 11, umber);
      rect(x + 4, y - 25, 10, 10, cream);
      rect(x + 14, y - 25, 2, 10, oak);
      for (const dx of [6, 10]) window(x + dx, y - 22, 2, 4);
      hipRoof(paint, x + 2, y - 26, 13, 6, tile, 3);
    }
    boxFlowers(x + 3, y - 3, 10);
    for (const dx of [27, 33]) {
      rect(x + dx, y - 5, 5, 7, umber);
      rect(x + dx + 1, y - 5, 3, 6, oak);
      for (const dy of [-4, -1]) rect(x + dx, y + dy, 5, 1, iron);
    }
    // 포도송이 간판.
    rect(x + 35, y - 15, 13, 1, ink);
    rect(x + 44, y - 15, 1, 4, ink);
    rect(x + 39, y - 12, 11, 11, umber);
    rect(x + 40, y - 11, 9, 9, cream);
    rect(x + 42, y - 9, 5, 4, grape);
    rect(x + 43, y - 6, 3, 2, grape);
    pixel(x + 44, y - 3, grape);
    for (const dx of [42, 45]) pixel(x + dx, y - 8, lilac);
    rect(x + 43, y - 10, 4, 2, leaves[2]);
    glow(cx, y - 5, 8);
  }

  // 저층 집의 한 칸. 목조 박공, 회벽과 덧문, 벽돌, 지붕창이 시대마다 달라진다.
  function house(x: number, y: number, w: number, h: number, n: number, old: boolean) {
    const timberFrame = medieval || village || (old && n % 3 === 0);
    const factory = !old && era === "industrial";
    const greenRoof = future && !old;
    const mansard = !old && !timberFrame && !factory && !greenRoof;
    const facade = factory ? brick[n % brick.length] : greenRoof ? ice[3] : mansard && n % 2 === 1 ? walls[6] : walls[n % walls.length];
    const side = mix(facade, umber, 0.44);
    const cap = village ? thatch : timberFrame ? (n % 3 === 1 ? blue : tile) : old ? tile : factory || n % 2 === 0 ? slate : blue;
    const top = y - h,
      mid = x + (w >> 1) - 2;
    shade(x, y, w, 5);
    rect(x, top, w - 4, h + 1, ink);
    rect(x + 1, top + 1, w - 5, h - 1, facade);
    // 골목 쪽 옆벽과 모서리의 밝은 회벽.
    for (let i = 0; i < 5; i++) {
      rect(x + w - 4 + i, top - 1 - (i >> 1), 1, h + 1, i === 4 ? ink : side);
      pixel(x + w - 4 + i, y - 1 - (i >> 1), ink);
      if (i === 2) for (let j = 5; j < h; j += 8) rect(x + w - 2, top + j - 2, 1, 3, umber);
    }
    rect(x + 1, top + 1, 1, h - 1, cream);
    if (factory) for (let j = 2; j < h; j += 3) for (let i = 1 + (j % 5); i < w - 5; i += 6) rect(x + i, top + j, 3, 1, side);
    if (timberFrame) {
      for (const i of [1, w - 5, (w >> 1) - 2]) rect(x + i, top + 1, 1, h - 1, umber);
      for (let j = 0; j < 5; j++) {
        pixel(x + j + 2, top + j + 1, timber);
        pixel(x + w - 6 - j, top + j + 1, timber);
      }
    }
    const floors = Math.floor(h / 8);
    for (let floor = 0; floor < floors; floor++) {
      const level = y - Math.round((floor * h) / floors);
      const spacing = w >= 21 ? 6 : 5;
      rect(x + 1, level - 8, w - 5, 1, timberFrame ? umber : cream);
      for (let a = x + 4; a <= x + w - 7; a += spacing) {
        if (floor === 0 && a === x + 4) {
          rect(a - 2, level - 6, 5, 7, umber);
          rect(a - 1, level - 5, 3, 5, fascia[n % 5]);
          pixel(a + 1, level - 3, gold);
          pane(a, level - 6, glass);
          continue;
        }
        if (old || village) {
          for (const dx of [-2, 3]) rect(a + dx, level - 6, 1, 4, fascia[(n + 1) % 5]);
        }
        window(a, level - 6, factory ? 3 : 2, 3, greenRoof);
        if (floor && (n + floor) % 2 === 0) boxFlowers(a - 1, level - 1, 4);
      }
      if (mansard && floor === 1) {
        rect(x, level - 2, w - 3, 1, iron);
        for (let i = 1; i < w - 3; i += 2) pixel(x + i, level - 1, iron);
      }
    }
    if (mansard && era === "modern" && n % 2 === 1) {
      // 유리 돌출창과 오래된 석조 외벽이 맞닿는 리모델링 구간.
      for (let level = 1; level < floors; level++) {
        const line = y - Math.round((level * h) / floors) - 7;
        rect(x + 2, line, w - 7, 6, iron);
        for (let i = 3; i < w - 6; i++) if (i % 4 !== 2) for (let j = 1; j <= 4; j++) pane(x + i, line + j, j === 1 ? water : glass);
        rect(x + 1, line + 6, w - 5, 1, white);
      }
    }
    if (timberFrame) {
      const peak = village ? 8 : Math.min(11, (w >> 1) + 1);
      for (let j = 0; j <= peak; j++) {
        const r = Math.round((w - 4) * 0.5 * (1 - j / peak));
        const line = top - j;
        for (let i = 0; i <= 6; i++)
          rect(mid + r + i, line - ((i + 1) >> 1) - 1, 2, 2, winter && j === peak ? snow : cap[i === 6 || j % 3 === 0 ? 0 : 1]);
        rect(mid - r - 1, line - 1, r * 2 + 3, 2, cap[0]);
        rect(mid - r - 1, line - 1, r * 2 + 2, 1, winter ? snow : cap[j % 3 ? 2 : 3]);
        if (r > 1) {
          rect(mid - r + 1, line, r * 2 - 1, 1, j === 3 ? umber : facade);
          pixel(mid, line, timber);
        }
      }
      window(mid - 1, top - 5, 2, 2);
      rect(x, top, w - 3, 1, umber);
      if (!village) boxFlowers(x + 6, y - 2, w - 10);
    } else if (greenRoof) {
      for (let j = 0; j < 2; j++) {
        rect(x + 2, top + 2 + j * 8, w - 6, 5, iron);
        for (let i = 0; i < w - 7; i++)
          if (i % 4 !== 3) for (let k = 0; k < 3; k++) pane(x + 3 + i, top + 3 + j * 8 + k, k === 0 ? water : glass);
        rect(x + 1, top + 7 + j * 8, w - 4, 1, white);
      }
      rect(x - 1, top - 2, w + 2, 3, iron);
      rect(x, top - 2, w, 1, water);
      boxFlowers(x + 1, top - 4, w - 4);
      // 옥상 정원에 비스듬한 태양광 패널을 붙인다.
      for (let j = 0; j < 4; j++) {
        const dx = x + 2 + (j >> 1);
        rect(dx, top - 4 - j, 10, 1, blue[1]);
        for (let i = 0; i < 10; i += 3) pixel(dx + i, top - 4 - j, ice[2]);
        if (j === 3) rect(dx, top - 4 - j, 10, 1, winter ? snow : ice[3]);
      }
      for (let i = 1; i < w - 4; i += 4) pane(x + i, top - 2, water, copper[3]);
    } else {
      rect(x + w - 7, top - 10, 3, 8, umber);
      rect(x + w - 8, top - 10, 5, 1, cream);
      hipRoof(paint, x - 1, top, w - 2, mansard ? 8 : 6, cap);
      if (mansard)
        for (let i = 4; i < w - 4; i += 7) {
          rect(x + i - 1, top - 5, 5, 5, cream);
          rect(x + i, top - 5, 3, 3, iron);
          rect(x + i, top - 6, 3, 1, white);
          pane(x + i + 1, top - 4, glass);
        }
    }
    if (!medieval && !village && (n === 1 || n === 4 || n === 5)) {
      rect(x + 7, y - 7, w - 12, 7, ink);
      for (let i = 8; i < w - 5; i++) if (i % 4 !== 0) for (let j = 0; j < 4; j++) pane(x + i, y - 5 + j, glass);
      for (let i = 5; i < w - 3; i++) rect(x + i, y - 8, 1, 3, (i >> 1) % 2 ? white : fascia[n % 5]);
      rect(x + 5, y - 5, w - 8, 1, umber);
    }
  }

  // 종루 아래의 석조 회랑. 산업시대부터 옆에 유리 천장의 아케이드가 이어진다.
  function hall(x: number, y: number) {
    const w = 56,
      h = tram ? 14 : 13;
    const wall = future ? ice[2] : era === "modern" ? walls[6] : tram ? brick[1] : walls[1];
    shade(x, y, w, 6);
    rect(x, y - h, w, h + 1, ink);
    rect(x + 1, y - h + 1, w - 2, h - 1, wall);
    rect(x + 1, y - h + 2, w - 2, 2, cream);
    for (let j = 0; j < 5; j++) {
      const cx = x + 6 + j * 11;
      for (let k = 0; k < h - 5; k++) {
        const span = Math.min(4, 2 + k);
        rect(cx - span, y + 5 - h + k, 2 * span + 1, 1, umber);
        if (tram && k > 0) for (let i = 1 - span; i < span; i++) if (i % 3) pane(cx + i, y + 5 - h + k, glass);
      }
      rect(cx - 5, y - 7, 2, 7, cream);
      rect(cx - 6, y - 8, 4, 2, white);
      rect(cx - 6, y - 2, 4, 2, sand);
    }
    if (tram) {
      for (let i = 0; i <= w; i++) {
        const rise = Math.round(Math.sqrt(1 - ((i - w / 2) / (w / 2)) ** 2) * 8);
        for (let j = 0; j <= rise; j++)
          pixel(x + i, y - h - j, i % 5 === 0 || j === 0 ? iron : j === rise ? white : j === rise - 1 ? water : future ? copper[2] : glass);
      }
    } else hipRoof(paint, x - 1, y - h, w, 7, medieval ? tile : blue);
    if (medieval) {
      for (const dx of [6, 48]) {
        rect(x + dx - 1, y - 15, 6, 11, tile[1]);
        rect(x + dx - 1, y - 15, 1, 10, tile[3]);
        rect(x + dx + 1, y - 13, 2, 6, gold);
        rect(x + dx, y - 12, 4, 2, gold);
        pixel(x + dx + 1, y - 4, umber);
        pixel(x + dx + 2, y - 4, umber);
      }
    }
    if (tram) {
      rect(x + 22, y - 19, 13, 19, iron);
      rect(x + 23, y - 18, 11, 18, cream);
      rect(x + 25, y - 8, 7, 9, ink);
      rect(x + 26, y - 9, 5, 1, ink);
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (i * i + j * j <= 10) pixel(x + 28 + i, y - 14 + j, iron);
      rect(x + 28, y - 16, 1, 3, white);
      rect(x + 28, y - 14, 2, 1, white);
      glow(x + 28, y - 14, 7);
    }
  }

  function belfry(tower: number, y: number) {
    const top = y - (medieval ? 27 : 30);
    rect(tower - 1, top, 16, y - top + 1, umber);
    rect(tower, top, 11, y - top, cream);
    rect(tower + 11, top, 3, y - top, oak);
    for (const dx of [1, 9]) rect(tower + dx, top + 3, 1, y - top - 4, sand);
    rect(tower + 3, y - 9, 6, 10, ink);
    rect(tower + 4, y - 10, 4, 3, ink);
    for (const j of [1, 13]) {
      rect(tower - 2, top + j, 18, 2, umber);
      rect(tower - 2, top + j, 18, 1, white);
    }
    for (let i = -4; i <= 4; i++)
      for (let j = -4; j <= 4; j++) {
        const r = i * i + j * j;
        if (r <= 18) pixel(tower + 5 + i, top + 7 + j, r > 10 ? iron : white);
      }
    rect(tower + 5, top + 5, 1, 3, ink);
    rect(tower + 5, top + 7, 3, 1, ink);
    const spire = medieval ? slate : copper;
    for (let j = 0; j < 12; j++) {
      const r = Math.floor(8 * (1 - j / 12) ** 1.5);
      rect(tower + 6 - r, top - j, 2 * r + 1, 1, spire[0]);
      rect(tower + 6 - r, top - j, r + 1, 1, winter ? snow : spire[j % 4 ? 2 : 3]);
    }
    rect(tower + 6, top - 15, 1, 5, ink);
    rect(tower + 5, top - 16, 3, 3, gold);
    glow(tower + 6, top + 7, 10);
  }

  function terrace(x: number, y: number, color: Rgb) {
    shade(x - 10, y, 20, 3);
    rect(x - 1, y - 12, 2, 12, umber);
    for (let j = 0; j < 5; j++) {
      const r = 2 + j * 2;
      for (let i = -r; i <= r; i++) pixel(x + i, y - 14 + j, Math.abs(i) <= j || Math.abs(i) >= r - 1 ? color : white);
    }
    rect(x - 10, y - 9, 21, 1, umber);
    rect(x - 6, y - 4, 13, 2, cream);
    rect(x + 2, y - 6, 2, 2, rose);
    for (const sign of [-1, 1]) {
      const leg = x + sign * 8;
      rect(leg, y - 5, 1, 6, timber);
      rect(leg - 2, y - 2, 5, 1, timber);
    }
  }

  // 지중해 연안의 넓게 퍼진 소나무. 창이 넓으면 포도밭 사이에도 나무 그늘을 남긴다.
  function stonePine(x: number, y: number, h: number) {
    shade(x - 6, y, 13, 5);
    rect(x - 1, y - h, 3, h + 1, umber);
    rect(x - 1, y - h, 1, h, oak);
    for (let i = 0; i < 6; i++) {
      rect(x - i, y - h + 6 - i, 2, 1, timber);
      rect(x + i, y - h + 4 - i, 2, 1, umber);
    }
    for (const [dx, dy, r] of [
      [-5, 0, 7],
      [6, 0, 6],
      [1, -3, 9],
      [-4, -3, 6],
    ]) {
      for (let i = -r; i <= r; i++)
        for (let j = -4; j <= 4; j++) {
          const grit = noise(x + i + dx, y + j + dy, 816);
          if ((i * i) / (r * r) + (j * j) / 17 > 0.8 + grit * 0.28) continue;
          const tone = Math.max(0, Math.min(4, Math.floor(1.8 - j * 0.46 - i / 5 + grit)));
          pixel(x + i + dx, y - h + dy + j, winter && tone >= 3 ? snow : leaves[tone]);
        }
    }
  }

  function promenade() {
    // 해안 절벽 아래로 굽은 낮은 돌난간. 땅 쪽에는 가로수와 테이블을 둔다.
    for (let y = 110; y < 145; y++) {
      const edge = Math.round(coastExtension(shore, y - 84)) - 15;
      for (let i = 0; i < 13; i++) {
        const x = edge - i;
        const joint = (x + y) % 9 === 0 || y % 4 === 0;
        pixel(x, y, i < 2 ? timber : i < 4 ? white : joint ? sand : cream, Kind.Floor);
      }
      if (y % 8 === 0) {
        rect(edge - 3, y - 5, 3, 6, umber);
        rect(edge - 4, y - 6, 5, 2, white);
      }
    }
    stonePine(end + 51, 130, 13);
    stonePine(end + 70, 124, 10);
    boxFlowers(end + 33, 137, 13);
    if (!medieval) terrace(end + 26, 132, fascia[2]);
  }

  // 산과 구시가 사이가 넓어지면 포도밭의 이랑도 함께 길어진다.
  const back = (x: number) => upper.foot(x) - 6;
  const front = (x: number) => lower.foot(x) - 7;
  const plot = (left: number, right: number, level: (x: number) => number, rows: number) => {
    const count = Math.max(1, Math.round((right - left) / 108));
    for (let i = 0; i < count; i++) {
      const x = left + Math.round(((right - left) * i) / count);
      const stop = left + Math.round(((right - left) * (i + 1)) / count);
      vineyard(x, stop - (i < count - 1 ? 26 : 0), level, rows);
      if (i < count - 1) {
        stonePine(stop - 14, level(stop - 14), 14);
        boxFlowers(stop - 22, level(stop - 14) - 1, 14);
      }
    }
  };
  plot(133, winery - 33, back, 2);
  if (start - winery > 59) plot(winery + 37, start - 12, back, 2);
  estate(winery, back(winery));
  if (!village) {
    hall(start + 6, back(start + 32));
    if (!tram) {
      const x = start + 34,
        y = back(start + 32);
      // 왕도 회랑 정면에는 삼각 박공과 금빛 문장을 단다.
      for (let j = 0; j < 9; j++) {
        const r = 14 - Math.floor(j * 1.6);
        rect(x - r, y - 15 - j, r * 2 + 1, 1, cream);
        pixel(x - r, y - 15 - j, timber);
        pixel(x + r, y - 15 - j, timber);
      }
      rect(x - 3, y - 21, 7, 6, medieval ? slate[1] : tile[1]);
      rect(x - 1, y - 20, 3, 4, gold);
      for (const dx of [-12, -5, 5, 12]) rect(x + dx, y - 15, 2, 15, white);
    }
  } else {
    house(start + 11, back(start + 19), 20, 10, 0, true);
    house(start + 34, back(start + 44), 19, 12, 2, true);
  }
  if (!village) {
    // 바다를 내려다보는 좁은 집은 옛 지붕을 보존한다.
    house(end + 46, back(end + 55), 19, tram ? 10 : 18, 4, true);
    house(end + 65, back(end + 74), 18, tram ? 11 : 16, 2, true);
    cypress(end + 90, back(end + 90), tram ? 13 : 22);
  }

  if (height <= 110) return;
  plot(137, start - 25, front, village ? 2 : 3);
  if (!village) promenade();
  if (height <= 130) return;
  // 주택 사이 골목에는 길과 같은 돌을 깔고 가장자리는 화단으로 마감한다.
  if (!village) {
    const slabs = era === "modern" || future ? pavement : paving;
    const court = winter ? snow : medieval ? sand : slabs[2];
    const joint = mix(court, medieval ? oak : slabs[1], 0.5);
    for (let x = start; x < end - 10; x++) {
      const y = front(x);
      if (x >= start + 195 && x <= start + 271) continue;
      const h = Math.max(0, y - upper.foot(x) - 6);
      for (let j = 0; j < h; j++) {
        const row = y - j;
        const seam = row % 5 === 0 || (x - (row >> 1) + ((row >> 2) % 2) * 6) % 14 === 0;
        pixel(x, row, seam ? joint : court, Kind.Floor);
      }
    }
    for (const dx of [8, 38, 71, 123, 154, 175, 280, 310]) {
      const x = start + dx;
      boxFlowers(x, upper.foot(x) + 10, 15);
    }
  }
  for (const x of [start - 16, start - 8, start + 103, start + 210, end + 4]) cypress(x, front(x), 17 + Math.round(noise(x, 0, 739) * 9));
  // 세 블록 사이에 광장으로 오르는 길과 카페 테라스를 남긴다.
  const lots = [
    [0, 20, 0],
    [20, 19, 3],
    [39, 22, 1],
    [66, 19, 2],
    [85, 16, 4],
    [111, 20, 3],
    [131, 22, 1],
    [153, 19, 5],
    [172, 20, 4],
    [274, 21, 2],
    [295, 18, 5],
    [313, 22, 1],
  ];
  for (const [i, [offset, w, tint]] of lots.entries()) {
    if ((village && i % 2) || (medieval && (i === 2 || i === 7 || i === 10))) continue;
    const x = start + offset;
    const preserve = i === 0 || i === 1 || i === 3 || i === 9;
    const floors = village ? 10 : medieval ? 16 : preserve ? 18 : tram ? 24 : 19;
    const h = floors + ((i * 7) % 5);
    house(x, front(x + (w >> 1)), w, h, tint, preserve);
  }
  if (village) {
    // 집 사이에 남은 텃밭은 집이 늘면서 골목으로 바뀐다.
    for (const [offset, w] of [
      [21, 14],
      [63, 18],
      [105, 18],
      [155, 14],
      [279, 12],
    ]) {
      const x = start + offset,
        y = front(x) - 1;
      shade(x, y, w, 4);
      for (let j = 0; j < 3; j++) {
        rect(x + j * 2, y - 4 - j * 4, w, 4, winter ? snow : sand, Kind.Grass);
        for (let i = 1; i < w; i += 4) {
          const left = x + j * 2 + i,
            top = y - 4 - j * 4;
          rect(left, top, 3, 3, winter ? ice[2] : leaves[1]);
          rect(left, top - 1, 2, 2, winter ? snow : leaves[3]);
          if (!winter && (i + j) % 3 === 0) pixel(left + 1, top + 1, thatch[2]);
        }
      }
      for (const dy of [-3, -1]) rect(x, y + dy, w, 1, timber);
      for (let i = 0; i < w; i += 6) {
        rect(x + i, y - 5, 2, 6, oak);
        rect(x + i, y - 5, 2, 1, winter ? snow : cream);
      }
    }
  }
  if (village || medieval) {
    for (const dx of village ? [27, 139, 286] : [49, 161, 304]) stonePine(start + dx, front(start + dx), 13);
  }
  if (!village) {
    belfry(start + 99, front(start + 106) + 1);
    terrace(start + 220, front(start + 220), fascia[0]);
    terrace(start + 262, front(start + 262), fascia[1]);
  }
  // 가로등과 라벤더 화단.
  const lavender = rgb("9773d4");
  for (let x = 142; x < start - 21; x += 2) {
    const y = lower.foot(x) + 10 + Math.floor(1.5 * Math.sin(x / 4));
    const h = 1 + Math.floor(4 * noise(x, 1, 814));
    rect(x, y - h, 2, h, leaves[1]);
    rect(x, y - h - 1, 2, 2, winter ? snow : x % 4 ? lilac : lavender);
  }
  if (!village)
    for (const dx of [63, 197, 285, 339]) {
      const x = start + dx;
      const y = lower.foot(x) - 5;
      rect(x, y - 13, 1, 13, iron);
      rect(x - 1, y - 2, 3, 3, ink);
      if (era === "modern" || future) {
        rect(x - 1, y - 15, 7, 2, iron);
        for (let j = 1; j <= 5; j++) pane(x + j, y - 13, ice[3], future ? copper[3] : white);
      } else {
        rect(x - 2, y - 14, 5, 2, iron);
        rect(x - 1, y - 15, 3, 6, ink);
        for (let j = 0; j < 3; j++) pane(x, y - 13 + j, gold, gold);
        if (!medieval) {
          pixel(x, y - 16, gold);
          rect(x - 1, y - 9, 3, 1, oak);
        }
      }
      glow(x, y - 12, 10);
    }
  if (tram) {
    for (let x = start; x <= end; x++) {
      const y = lower.foot(x);
      for (const j of [-4, 0]) {
        pixel(x, y + j, iron, Kind.Floor);
        pixel(x, y + j + 1, future ? water : cream, Kind.Floor);
      }
    }
    for (const at of [start + 5, end - 4]) {
      rect(at, lower.foot(at) - 15, 2, 11, iron);
      rect(at - 2, lower.foot(at) - 16, 6, 5, ink);
      rect(at - 1, lower.foot(at) - 15, 4, 3, gold);
    }
  }
}
