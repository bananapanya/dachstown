import { noise, rgb, type Rgb } from "../../art";
import { Kind } from "../../land";

import {
  ink,
  timber as wood,
  oak,
  cream as ivory,
  white as sun,
  gold,
  iron,
  glass,
  water,
  tile,
  blue,
  copper,
  ice,
  slate,
  cloth,
  walls,
  brick,
  paving,
  pavement,
  dirt,
  hipRoof,
  type Painter,
} from "./style";
import { fountain } from "./valley";

const [shadow, stone, leaf, green, lake, pool, foam] = ["645467", "c8ae91", "366048", "80a74f", "347997", "62b4cf", "d6f1f4"].map(rgb);
const fruit = ["ed4633", "a1c745", "ffb12b"].map(rgb);

export const basin = 106;

/** 광장 바닥, 분수와 노점은 지형에 한 번만 그린다. 움직이는 물줄기는 주민과 함께 그린다. */
export function square(era: string, center: number, foot: (x: number) => number, paint: Painter) {
  const { pixel: put, glow: light, winter: snow, pane, shade } = paint;
  const camp = era === "camp",
    village = era === "village";
  const city = era === "modern" || era === "future";
  const foundry = era === "industrial",
    future = era === "future",
    royal = era === "capital";
  const slabs = city ? pavement : paving;
  const box = (x: number, y: number, w: number, h: number, color: Rgb) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(center + x + i, basin + y + j, color);
  };
  const oval = (x: number, y: number, rx: number, ry: number, color: Rgb) => {
    for (let j = -ry; j <= ry; j++) {
      const half = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.3)) ** 2));
      box(x - half, y + j, 2 * half + 1, 1, color);
    }
  };
  const earth = snow ? ["dfeaf1", "c1d5e6", "abc4d7"].map(rgb) : dirt;
  const radius = camp ? 33 : village ? 47 : 63;
  for (let y = -14; y <= 18; y++)
    for (let x = -radius; x <= radius; x++) {
      const r = Math.hypot(x / radius, (y - 2) / 16);
      if (r > 1) continue;
      const seam = (x + 128 + ((y >> 2) % 2) * 6 - Math.floor(y * 0.7)) % 12 === 0 || y % 4 === 0;
      const pale = noise((x + 90) >> 3, (y + 16) >> 2, 745) < 0.45;
      const wear = noise((x + 90) >> 1, y, 747);
      if ((camp || village) && r + wear * 0.1 > 1) continue;
      let color = slabs[seam ? 1 : pale ? 2 : 0];
      if (camp || village) color = earth[r > 0.87 || wear < 0.08 ? 2 : wear > 0.66 ? 0 : 1];
      else if (r > 0.95) color = slabs[1];
      else if (r > 0.89 || (royal && r > 0.76 && r < 0.81)) color = city ? ice[3] : sun;
      else if (r > 0.82) color = future ? copper[2] : city ? ice[1] : foundry ? slate[2] : royal ? gold : stone;
      else if (royal && (Math.abs(x) % 16 === 0 || Math.abs(y - 2) === 7)) color = ivory;
      put(center + x, basin + y, color, Kind.Floor);
    }
  if (camp) {
    oval(0, 1, 10, 3, shadow);
    for (let i = 0; i < 11; i++) {
      const a = (i * Math.PI * 2) / 11;
      const x = Math.round(10 * Math.cos(a)),
        y = Math.round(3 * Math.sin(a)) + 1;
      oval(x, y, 2, 1, paving[i % 2 ? 3 : 1]);
      box(x - 1, y - 1, 2, 1, paving[0]);
    }
    for (const x of [-20, 20]) {
      box(x - 4, 0, 10, 3, wood);
      box(x - 4, 0, 10, 1, oak);
      box(x - 4, 1, 2, 2, ivory);
    }
    oval(0, 0, 8, 2, ink);
    for (let i = -4; i <= 4; i++) box(i, -2 + (i % 2), 2, 4, i % 2 ? wood : oak);
    light(center, basin - 3, 15);
    return;
  }
  if (village) {
    oval(0, 1, 10, 3, shadow);
    box(-8, -6, 17, 7, paving[1]);
    for (const i of [-7, 6]) box(i, -17, 2, 17, wood);
    oval(0, -6, 9, 3, ivory);
    oval(0, -6, 6, 2, lake);
    box(-7, -13, 14, 2, oak);
    box(1, -12, 1, 7, ink);
    for (let i = 0; i < 7; i++) box(-4 - i, -21 + i, 9 + 2 * i, 1, i === 0 && snow ? sun : i % 3 ? cloth[0] : wood);
  } else {
    const jets = fountain(era);
    const radius = era === "medieval" ? 18 : 23;
    const rim = foundry ? copper : future ? ice : slate;
    shade(center - radius, basin + 4, radius * 2, 5);
    oval(0, 3, radius + 1, 6, rim[1]);
    oval(0, 2, radius, 6, city ? ice[2] : stone);
    oval(0, 0, radius, 6, city ? ice[3] : ivory);
    oval(0, 0, radius - 2, 5, lake);
    oval(0, 1, radius - 3, 4, pool);
    for (let i = 3 - radius; i <= radius - 4; i += 5) box(i, i % 3, 3, 1, foam);
    if (royal || foundry) {
      oval(0, 0, 7, 2, rim[0]);
      for (let j = 0; j < 12; j++) {
        const r = 2 + Math.floor(Math.abs(j - 7) / 3);
        box(-r, -j, 2 * r + 1, 1, foundry ? copper[1] : stone);
        box(-r, -j, r, 1, foundry ? copper[3] : sun);
      }
      oval(0, -8, 8, 2, royal ? stone : copper[1]);
      oval(0, -9, 8, 1, royal ? ivory : copper[3]);
    }
    for (const { spout, height } of jets) {
      if (royal && !spout && height === 9) continue;
      for (const dir of spout ? [-1, 1] : [1]) {
        const x = spout * dir;
        const w = city ? 2 : spout ? 3 : 5;
        oval(x, 0, w + 1, 1, rim[0]);
        box(x - 2, 1 - height, 5, height - 1, city ? ice[1] : foundry ? copper[1] : paving[1]);
        box(x - 2, 1 - height, 2, height - 1, foundry ? copper[3] : sun);
        oval(x, 1 - height, w, 1, royal || foundry ? gold : rim[2]);
        box(x - w + 1, -height, 2 * w - 1, 1, city ? foam : sun);
        if (city) pane(center + x, basin - height, foam, future ? copper[3] : water);
      }
    }
    if (future) {
      for (let i = -18; i <= 18; i += 3) pane(center + i, basin + 7 - Math.round((i * i) / 90), foam, copper[3]);
    }
    light(center, basin - 4, city ? 14 : 11);
  }
  for (const dir of [-1, 1]) {
    const x = dir * (village ? 32 : 43);
    // 화분과 등받이 벤치.
    for (const side of [-12, 12]) {
      box(x + side - 3, -2, 7, 5, wood);
      box(x + side - 4, -3, 9, 2, oak);
      oval(x + side, -5, 5, 3, leaf);
      oval(x + side - 1, -6, 4, 2, snow ? ivory : green);
      for (const j of [-2, 1, 3]) box(x + side + j, -7 + (j % 2), 2, 2, snow ? sun : fruit[j === 1 ? 0 : 2]);
    }
    for (const j of [-7, 6]) box(x + j, -4, 2, 7, ink);
    for (const j of [-4, -1]) {
      box(x - 8, j, 17, 2, wood);
      box(x - 8, j, 17, 1, oak);
    }
  }
  // 빵, 과일, 직물, 꽃, 책. 가게마다 다른 차양과 진열대를 둔다.
  for (const [n, x] of [-152, -114, -77, 77, 117].entries()) {
    if (village && n !== 2 && n !== 3) continue;
    const y = Math.max(-2, foot(center + x) - basin - 6);
    const dye = cloth[n];
    const left = center + x - 14,
      base = basin + y;
    const h = 16 + (n % 3);
    shade(left, base, 29, 5);
    if (!village) {
      // 점포도 주택과 같은 깊이, 처마, 창문의 빛을 쓴다.
      const wall = foundry ? brick[n % 4] : city ? ice[3] : royal ? walls[6] : walls[n];
      box(x - 14, y - h, 25, h + 1, ink);
      box(x - 13, y - h + 1, 23, h - 1, wall);
      box(x - 13, y - h + 1, 1, h - 1, sun);
      for (let i = 0; i < 5; i++) {
        box(x + 11 + i, y - h - (i >> 1), 1, h, i === 4 ? ink : foundry ? wood : city ? ice[1] : shadow);
        if (i === 1) box(x + 12, y - 10, 2, 4, iron);
      }
      if (city) {
        // 유리 상점 위에 옥상 정원과 차광판.
        for (let j = 0; j < 4; j++) box(x - 15 + j * 2, y - h - j, 26, 1, j === 0 ? iron : ice[2]);
        if (future || n % 2 === 1) {
          for (let i = 0; i < 4; i++) {
            oval(x - 8 + i * 5, y - h - 3, 4, 2, leaf);
            oval(x - 9 + i * 5, y - h - 4, 3, 1, snow ? sun : green);
          }
        }
        box(x - 14, y - h, 26, 1, future ? water : sun);
      } else if (foundry) {
        // 철골 사이로 채광창이 난 톱니 지붕.
        for (let k = 0; k < 3; k++) {
          const dx = x - 15 + k * 9;
          for (let j = 0; j < 6; j++) {
            box(dx + j * 2, y - h - j, 10 - j, 1, slate[1]);
            box(dx + j * 2, y - h - j, 2, 1, snow ? sun : copper[3]);
            if (j > 0) box(dx + 9, y - h - j, 1, 1, glass);
          }
        }
        box(x - 15, y - h, 29, 1, iron);
      } else {
        const cap = royal ? (n % 2 ? blue : slate) : [tile, copper, blue, tile, slate][n];
        hipRoof(paint, left - 1, base - h, 27, royal ? 8 : 7, cap);
        if (n % 2 === 0 || royal) {
          for (let j = 0; j < 5; j++) box(x - 7 + j, y - h + 1 - j, 11 - 2 * j, 1, j === 4 ? gold : ivory);
          box(x - 3, y - h - 1, 3, 3, ink);
          pane(center + x - 2, base - h, glass);
        }
      }
      for (let i = 0; i < 4; i++) {
        const dx = x - 11 + i * 6;
        box(dx - 1, y - h + 2, 5, 5, iron);
        for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) pane(center + dx + j, base - h + 3 + k, j === 0 && k === 0 ? water : glass);
        if (!city) box(dx + 1, y - h + 3, 1, 3, wood);
      }
      box(x - 13, y - 10, 23, 10, ink);
    }
    for (const i of [-13, 10]) box(x + i, y - 11, 2, 12, city ? iron : wood);
    if (city) {
      // 현대에는 진열창 너머로 상품이 보이고 미래에는 유리 캐노피가 빛난다.
      for (let i = 0; i < 21; i++)
        if (i % 7 !== 6) for (let j = 0; j < 6; j++) pane(center + x - 12 + i, base - 8 + j, (i + j) % 7 < 2 ? water : glass);
      for (let j = 0; j < 4; j++) {
        box(x - 13 - j, y - 12 + j, 26, 1, future ? ice[2] : dye);
        if (future) for (let i = 0; i < 5; i++) box(x - 13 - j + i * 6, y - 12 + j, 2, 1, ice[3]);
      }
      box(x - 16, y - 8, 27, 1, iron);
      box(x - 16, y - 9, 27, 1, future ? copper[3] : sun);
      if (future) for (let i = 0; i < 27; i++) pane(center + x - 16 + i, base - 9, water, copper[3]);
    } else {
      for (let i = 0; i < 9; i++) {
        const c = i % 2 ? (foundry ? stone : sun) : dye;
        for (let j = 0; j < 5; j++) box(x - 13 + i * 3 - (j >> 1), y - 13 + j, 3, 1, j === 0 ? (snow ? sun : wood) : c);
        box(x - 15 + i * 3, y - 8, 3, 1, c);
        box(x - 14 + i * 3, y - 7, 1, 1, c);
      }
    }
    box(x - 12, y - 3, 22, 4, wood);
    box(x - 13, y - 3, 24, 1, oak);
    for (let i = 0; i < 3; i++) {
      const at = x - 9 + 7 * i;
      if (n === 0) {
        oval(at, y - 5, 3, 1, gold);
        box(at - 1, y - 6, 1, 2, sun);
      } else if (n === 1 || n === 3) {
        oval(at, y - 5, 3, 2, n === 1 ? fruit[i] : leaf);
        box(at - 1, y - 7, 2, 2, n === 1 ? leaf : cloth[3 - i]);
        box(at + 1, y - 6, 1, 1, sun);
      } else {
        box(at - 2, y - 7, 5, n === 2 ? 8 : 4, cloth[(i + 3) % 5]);
        box(at - 2, y - 4, 5, 1, gold);
      }
    }
    // 나무 간판과 가게마다 다른 문양.
    box(x + 12, y - 14, 8, 1, ink);
    box(x + 17, y - 14, 1, 4, ink);
    box(x + 14, y - 11, 7, 7, wood);
    box(x + 15, y - 10, 5, 5, era === "future" ? foam : gold);
    box(x + 16, y - 9, 3, 3, dye);
    box(x + 17, y - 9 + (n % 3), 1, 1, sun);
    light(center + x, basin + y - 5, city ? 6 : 9);
  }
}
