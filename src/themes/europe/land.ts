/** 유럽 문명의 땅. 왼쪽 산에서 길이 내려와 마을을 지나고, 오른쪽 바다와 항구로 이어진다. */
import { BAYER, GY, H, RISE, clamp, mix, noise, rgb, type Art, type Box, type Drawn, type Piece, type Rgb } from "../../art";
import { Kind, Land, NEAR, SEA, smooth, type Plan, type Standing } from "../../land";
import { season } from "../../season";
import { theme } from "../../theme";
import { drawBorough } from "./borough";
import { hillside } from "./hillside";
import { portEquipment } from "./freight";
import { sea, paving as stonePaving, pavement, dirt as trail, type Painter } from "./style";
import { square } from "./square";
import { coastExtension, squareX, stream, streets, trails, walk } from "./valley";

/** 이 땅에만 있는 그림. */
export type Scenery = {
  mountain: Pick<Piece, "x" | "y" | "w" | "h" | "src">;
  ridges: { base: number; amp: number; scale: number; phase: number[]; color: string; lit: string }[];
  trees: Record<string, Box>;
};
export type EuropeDrawn = Drawn & Scenery;

export const RAIL = { mouth: 109, level: -8, stop: 112, end: 180 };
/** 마을 한가운데를 지나는 길이 땅에서 앞으로 나온 도트. */
const ROAD = 12.5;

/** 건물마다 땅에서 앞으로 나온 도트. */
export function lane(p: Piece) {
  if (/^back\d|^tent[456]$/.test(p.name)) return -9 - Math.round(4 * Math.sin(p.x / 47) ** 2);
  if (p.name === "wall") return -14;
  if (/^(castle|palace|abbey|library|university|campus|dome)$/.test(p.name)) return -6;
  if (/^(office[13]|flat[23]|arc[13]|house[24]|mansion[24]|hut[34]|tent3)$/.test(p.name)) return -3;
  if (/^(hut[15]|house[15]|mansion[13])$/.test(p.name)) return 10;
  return p.lane;
}

/** 산과 나무도 건물과 같은 지면에 앉힌다. */
export function settle<T extends Scenery>(drawn: T) {
  drawn.mountain.y += RISE;
  for (const box of Object.values(drawn.trees)) box[5] += RISE;
  return drawn;
}

export class EuropeLand extends Land<Art & Scenery> {
  paths!: ReturnType<typeof trails>;
  mill = false;
  streets!: ReturnType<typeof streets>;

  override dogRoad(index: number, count: number) {
    return walk(this.paths, this.height, index, count);
  }

  get hasSquare() {
    return this.ruin < 0.5 && (this.streets.square !== "camp" || this.standing.length >= 3);
  }

  port = portEquipment(0, 0);

  protected beach() {
    return 727 + this.gap;
  }

  protected paint(plan: Plan, layers: Standing[]) {
    const { mountain } = this.art;
    this.port = portEquipment(theme.eras.findIndex((age) => age.id === plan.era), plan.points);
    this.snowCaps = season === "winter";
    this.streets = streets(plan.era, (name) => this.standing.some((s) => s.piece.name === name));
    this.paths = trails(this.shore, this.streets.district);
    this.mill = false;
    this.ridges();
    for (const s of this.standing) if (s.piece.back) this.piece({ ...s, piece: { ...s.piece, y: s.piece.y - 7 } });
    this.horizon();
    this.fields(plan.era);
    this.blit(mountain, mountain.x);
    this.ground(plan.era, plan.points);
    this.uplands();
    hillside((x, y, c, depth) => this.put(x, y, c, depth), this.x(350), this.port.tier, plan.ruin >= 0.45, this.snowCaps);
    this.trees(plan.era);
    this.yard(plan.era);
    this.foothills();
    for (const s of layers) {
      if (s.piece.back) continue;
      if (s.piece.name === "tunnel" && s.up === 1 && !s.ruined) this.station();
      else {
        this.foundation(s);
        this.piece(s);
      }
    }
    if (this.height > H) this.valley(this.streets.district);
    this.foreground();
    this.streetTrees();
  }

  /** 땅에서 `d`도트 앞의 물가. 가까울수록 오른쪽으로 벌어진다. */
  coast(d: number) {
    if (d >= NEAR) {
      return coastExtension(this.shore, d - NEAR);
    }
    return this.shore + 1.2 * Math.sin(d * 1.7) + d * 1.1 + (d > 0 ? d * d * 0.035 : 0);
  }

  /** 산 어귀에서 내려와 마을을 지나 다리로 올라가는 길. 가운데가 땅에서 앞으로 나온 도트와 반폭이다. */
  road(x: number): [number, number] {
    const town = this.x(this.era.city[0]);
    const bend = smooth((town + 35 - x) / 75);
    const curve = (3.7 * Math.sin((x - 164) / 51) + 1.4 * Math.sin(x / 22)) * bend + (1 - bend) * (1.6 * Math.cos((x - town) / 46) + 0.6);
    const mid = (ROAD + curve) * smooth((x - 104) / 62) * (1 - smooth((x - this.shore + 42) / 38));
    return [mid, 1.1 + mid * 0.21];
  }

  /** 다리가 서 있으면 오른쪽 끝. 짐과 차가 항구까지 건너간다. */
  get bridgeEnd() {
    const bridge = this.standing.find((s) => s.piece.name.endsWith("bridge") && s.up === 1);
    return bridge ? bridge.x + bridge.piece.w - 4 : null;
  }

  /** 길 위를 다니는 것이 설 자리. 다리에서는 상판을 따라 올라간다. */
  deck(x: number) {
    const bridge = this.standing.find((s) => s.piece.name.endsWith("bridge"));
    const [mid] = this.road(x);
    if (!bridge || x < bridge.x) return mid;
    const t = clamp((x - bridge.x) / bridge.piece.w);
    return Math.min(mid, this.era.path === "road" ? -4 : -4 - 4 * Math.sin(Math.PI * t));
  }

  /** 겹겹의 산. 멀수록 높고 옅으며, 발치에는 안개가 낀다. */
  private ridges() {
    const end = 640 + this.gap;
    const mist = rgb("d9e8ef");
    const [far, hill] = this.art.ridges;
    // 봉우리마다 햇빛 받는 사면, 눈이 남은 골, 그늘진 암벽을 한 실루엣에 잇는다.
    const peaks = [
      [0.04, 49, 0.38, 0.24], [0.16, 54, 0.48, 0.33], [0.23, 47, 0.37, 0.24],
      [0.39, 44, 0.31, 0.40], [0.48, 51, 0.47, 0.31], [0.53, 46, 0.43, 0.35],
      [0.69, 36, 0.26, 0.27], [0.80, 32, 0.4, 0.22], [0.90, 21, 0.26, 0.25],
    ];
    const [sun, face, rock, shade, snow, blueSnow] = ["c4c8bb", "a4b4b8", "879aab", "72889c", "f0f0df", "c4d6de"].map(rgb);
    const snowline = season === "winter" ? 30 : season === "spring" ? 36 : 41;
    for (let x = 0; x < this.shore + 55; x++) {
      let summit = 0, height = 0, dx = 0;
      for (const [position, top, left, right] of peaks) {
        const run = x - position * this.shore;
        const h = top - Math.abs(run) * (run < 0 ? left : right);
        if (h > height) { height = h; summit = top; dx = run; }
      }
      height = Math.round(height + 1.7 * Math.sin(x / 6) + 0.7 * Math.sin(x / 2.5));
      for (let z = height; z > 5; z--) {
        const down = height - z;
        const drop = Math.max(1, summit - z);
        const facet = (dx + Math.sin(z * 0.47 + x / 25)) / drop;
        const lit = facet < -0.66 || (facet > 0.15 && facet < 0.73);
        const gully = Math.abs(facet + 0.47) < 0.19 || Math.abs(facet - 1.24) < 0.13;
        const ledge = (Math.floor(x * 0.34) + z) % 9 === 0 && down > 2;
        const snowy = z > snowline && down < 2 + (z - snowline) * (lit ? 0.68 : 0.31) || gully && z > snowline - 7;
        const c = snowy ? (lit ? snow : blueSnow) : lit ? (ledge || facet < -1.5 ? sun : face) : ledge || facet > 1.4 ? rock : shade;
        this.put(x, GY - z, c, Kind.Far);
      }
    }
    const ranges = [
      { ...far, base: 23 },
      { ...hill, base: 19 },
    ];
    for (const { base, amp, scale, phase, color, lit } of ranges) {
      const [dark, light] = [rgb(color), rgb(lit)];
      const height = (x: number) =>
        base +
        amp *
          (0.55 * Math.sin(x / scale + phase[0]) +
            0.28 * Math.sin((x / scale) * 2.3 + phase[1]) +
            0.14 * Math.sin((x / scale) * 5.1 + phase[2]) +
            0.08 * Math.sin((x / scale) * 11 + phase[3]));
      const shades = [0, 1, 2, 3, 4].map((v) => mix(dark, mist, v * 0.15));
      for (let x = 0; x < this.width; x++) {
        const h = Math.floor(height(x) * (x < end ? 1 : Math.max(0, 1 - (x - end) / 190)));
        const edge = height(x + 2) - height(x) > -0.1;
        for (let y = GY - h; y < GY; y++) {
          const down = Math.floor(((y - GY + h) / base) * 4 + BAYER[(y % 4) * 4 + (x % 4)] * 0.9);
          this.put(x, y, y < GY - h + 2 && edge ? light : shades[Math.min(4, down)], 1);
        }
      }
    }
  }

  /** 땅보다 높이 있는 수평선까지 이어지는 먼바다. */
  private horizon() {
    const [line, far, spark] = ["d3ebef", "8fcbdc", "b9e2ea"].map(rgb);
    for (let y = GY - SEA; y < GY; y++)
      for (let x = Math.floor(this.shore - 20); x < this.width; x++)
        this.put(x, y, y === GY - SEA ? line : noise(x >> 1, y, 415) < 0.12 ? spark : far, 1);
    // 해협 건너 석회암 곶. 층리와 반사가 앞바다의 수평선에서 만난다.
    const [grass, heath, chalk, ledge, shadow] = ["879f89", "a3b197", "d9d2bc", "b6b8b0", "91a7aa"].map(rgb);
    const tide = GY - SEA;
    const headland = (x: number, span: number, rise: number) => {
      for (let i = 0; i < span; i++) {
        const u = i / span;
        const top = Math.floor(rise * Math.sin(Math.PI * u) ** 0.65 * (0.68 + 0.32 * Math.cos(u * 9)) + noise(i >> 2, 1, 863));
        for (let h = 0; h < top; h++) {
          const edge = top - h;
          const split = Math.floor(i + h * 0.5) % 17 < 3;
          const c = edge < 3 ? (edge === 1 ? heath : grass) : split || h < 2 ? shadow : (h + (i >> 4)) % 5 === 1 ? ledge : chalk;
          this.put(x + i, tide - h - 1, c, Kind.Far);
        }
        if (top > 2 && (i >> 2) % 4 !== 1) this.put(x + i, tide, chalk, Kind.Far);
      }
    };
    headland(this.shore + 99, 78, 11);
    headland(this.shore + 181, 15, 7);
    headland(this.shore + 202, 8, 5);
  }

  /** 마을 뒤로 물러나는 들판. 작은 나무와 집이 흩어져 있다. */
  private fields(id: string) {
    const green = this.turf()
      .slice(0, 4)
      .map((c) => mix(c, rgb("c6dce2"), 0.47));
    const [leaf, shade] = green.slice(1, 3);
    const [wall, side, window] = ["e3dccb", "c4bba9", "ffd98a"].map(rgb);
    const roofs = ["b98577", "8e99ad", "b59a74"].map(rgb);
    const height = (x: number) => (9 + 2.5 * Math.sin(x / 67 + 1) + 1.2 * Math.sin(x / 23)) * clamp((this.shore + 12 - x) / 70);
    for (let x = 0; x < this.shore + 12; x++) {
      const h = Math.floor(height(x));
      for (let y = GY - h; y < GY; y++) {
        // 들판의 결은 완만하게 비스듬하다.
        const tone = Math.floor(((y - GY + h) / 10) * 3.2 + noise(Math.floor((x + y * 9) / 34), Math.floor((y - GY + h) / 3), 416) * 1.3);
        this.put(x, y, green[Math.min(3, tone)], 1);
      }
    }
    const homes = { camp: 0, village: 0.12, medieval: 0.25, capital: 0.4 }[id] ?? 0.4;
    for (let n = 0; n * 9 < this.shore - 12; n++) {
      const x = n * 9 + Math.floor(noise(n, 1, 417) * 8);
      const h = Math.floor(height(x));
      const foot = GY - Math.floor(h * (0.35 + 0.6 * noise(n, 2, 417)));
      const kind = noise(n, 3, 417);
      if (kind < homes) {
        const roof = roofs[Math.floor(noise(n, 4, 417) * 2.99)];
        for (let i = 0; i < 6; i++) {
          for (let j = 1; j <= 3; j++) this.put(x + i, foot - j, i < 4 ? wall : side, 1);
          if (i > 0 && i < 5) this.put(x + i, foot - 5, roof, 1);
          this.put(x + i, foot - 4, roof, 1);
        }
        const at = (foot - 2) * this.width + x + 2;
        this.lit.set(window, at * 3);
        this.when[at] = 0.45 + 0.3 * noise(n, 5, 417);
      } else if (kind < homes + 0.42) {
        const tall = 3 + Math.floor(noise(n, 4, 417) * 2.99);
        for (let j = 0; j < tall; j++)
          for (let i = -1; i <= 1; i++)
            if (i === 0 || (j > 0 && j < tall - 1)) this.put(x + i, foot - 1 - j, i > 0 || j < 2 ? shade : leaf, 1);
      }
    }
  }

  /** 산길 굽이에 장작 더미와 별채, 짐이 모인 작업장을 묶어 둔다. */
  private foothills() {
    if (this.ruin > 0.45 || this.standing.length < 4) return;
    const plank = ["74452f", "a25f38", "ecaf63", "ffe5a1"].map(rgb);
    const bins = (x: number, d: number) => {
      for (let k = 0; k < 3; k++) {
        const left = x + k * 7,
          top = GY + d - 4 - (k % 2) * 3;
        for (let i = 0; i < 7; i++)
          for (let y = top; y <= GY + d; y++) {
            const tone = i === 6 || y === GY + d ? 0 : y === top ? 3 : i === 1 || i === 4 ? 1 : 2;
            this.put(left + i, y, plank[tone]);
          }
      }
    };
    bins(75, 5);
    if (this.era.path !== "road" && this.era.path !== "stone") return;
    const lots = this.era.pieces.filter((p) => /^(back[1-9]|row[0-9]|tent[23]|stall[12]|cafe1)$/.test(p.name));
    const end = this.x(this.era.city[0]) - 22;
    const begin = this.era.path === "road" ? 286 : 280;
    for (let x = begin, n = 0; x + 40 < end; x += 85, n++) {
      const p = lots[(n * 3 + 1) % lots.length];
      if (x + p.w + 25 > end) break;
      const lane = -3 - (n % 3);
      const dy = lane - (p.lane ?? 0);
      const piece = { ...p, x, y: p.y + dy, lane, glows: undefined };
      const house = { piece, x, up: 1, ruined: false };
      this.foundation(house);
      this.piece(house);
      bins(x + p.w + 4, 4);
      const door = x + (p.w >> 1);
      const road = this.road(door)[0];
      for (let j = lane + 1; j < road; j++)
        for (let i = -1; i <= 1 + Math.floor(j / 6); i++)
          this.put(door + i + Math.floor(j * 0.7), GY + j, plank[i === -1 ? 1 : 2], Kind.Floor);
    }
  }
  /** 산 위 철도와 아래 차도를 분리한다. 열차가 지나가는 높이는 main과 공유한다. */
  private station() {
    const y = GY + RAIL.level;
    const [ink, dark, slate, block, trim, gold, roof, edge, glass] = [
      "191f33",
      "30394c",
      "535e70",
      "85919c",
      "c7c5b6",
      "ffc34c",
      "a33f36",
      "ec7946",
      "77adbd",
    ].map(rgb);
    const rect = (x: number, top: number, w: number, h: number, c: Rgb) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + top + j, c);
    };
    // 층암과 터널의 석조 아치.
    for (let i = -18; i <= 17; i++) {
      const h = Math.round(27 - Math.abs(i) * 0.92 + 3 * noise(i >> 2, 2, 521));
      for (let j = 0; j < h; j++) {
        const shade = noise((i + (j >> 1)) >> 2, j >> 2, 525);
        rect(99 + i, 8 - j, 1, 1, j >= h - 2 ? rgb("496d48") : shade < 0.3 ? dark : shade < 0.8 ? slate : block);
      }
    }
    for (let i = -11; i <= 11; i++) {
      for (let j = 0; j < 17; j++) {
        const r = Math.hypot(i, Math.max(0, j - 5));
        if (r < 11.5) rect(101 + i, -j, 1, 1, r < 8.4 ? ink : r < 9.5 ? dark : (i + j) % 5 ? block : trim);
      }
    }
    rect(99, -16, 5, 3, trim);
    rect(101, -15, 1, 1, gold);
    // 승강장 지붕, 기둥과 대합실.
    rect(140, -13, 34, 13, dark);
    for (let i = 142; i < 173; i += 5) {
      rect(i, -12, 4, 5, glass);
      rect(i, -12, 3, 1, trim);
    }
    for (const i of [130, 145, 161, 175]) rect(i, -14, 2, 14, slate);
    rect(126, -15, 53, 2, roof);
    rect(128, -16, 49, 1, edge);
    rect(131, -17, 43, 1, trim);
    rect(126, -13, 53, 1, dark);
    rect(151, -15, 6, 6, ink);
    rect(152, -14, 4, 4, trim);
    rect(153, -13, 1, 2, dark);
    rect(154, -12, 1, 1, dark);
    rect(109, 0, 71, 8, slate);
    for (let i = 109; i < 180; i++) {
      rect(i, -1, 1, 1, i % 4 ? dark : block);
      rect(i, 0, 1, 1, i % 6 < 4 ? gold : dark);
      rect(i, 3, 1, 1, block);
      if (i % 12 < 2) rect(i, 4, 1, 4, dark);
    }
    rect(109, 1, 71, 1, ink);
    rect(109, 2, 71, 1, trim);
    rect(176, -5, 2, 5, ink);
    rect(176, -5, 2, 1, edge);
    for (let j = 0; j < 7; j++) {
      rect(168 + j, 2 + j, 6, 1, j % 2 ? slate : trim);
      rect(167 + j, 2 + j, 1, 1, dark);
    }
    // 하단 차도 입구.
    rect(97, 2, 16, 7, dark);
    rect(99, 3, 12, 6, ink);
    rect(101, 2, 8, 1, trim);
    for (const i of [97, 112]) for (let j = 4; j < 9; j++) rect(i, j, 1, 1, j % 2 ? gold : dark);
  }

  /** 능선 아래에 겹쳐지는 침엽수림과 마을 뒤편의 구릉. */
  private uplands() {
    const woods = ["77999a", "648586", "527777", "3f6864", "325553"].map(rgb);
    const meadows = this.turf()
      .slice(1)
      .map((c) => mix(c, woods[1], 0.24));
    const start = this.x(this.era.city[0]);
    for (let layer = 0; layer < 2; layer++) {
      const step = layer ? 7 : 4;
      for (let x = 78; x < this.shore - 10; x += step) {
        const city = smooth((x - start + 40) / 85);
        const swell = Math.sin(x / 38 + layer * 3) + 0.65 * Math.cos(x / 17);
        const y = GY - Math.round(8 + 4 * swell + 4 * city - layer * 5);
        if (noise(x, layer, 515) > 0.68 - city * 0.42 + swell * 0.18) continue;
        const h = 4 + Math.floor(noise(x, layer, 516) * (layer ? 17 : 9));
        for (let j = 0; j < h; j++) {
          const w = Math.floor(j * 0.24 + (j % 4) * 0.43);
          for (let i = -w; i <= w; i++) {
            if (Math.abs(i) === w && j > 4 && noise(x + i, j, 517) < 0.25) continue;
            const tone = layer * 2 + (i > 0 ? 1 : 0) + (j % 4 === 0 ? 1 : 0);
            this.put(x + i, y - h + j, woods[tone], layer ? Kind.Thing : Kind.Far);
          }
        }
      }
      for (let x = 78; x < this.shore - 10; x++) {
        const h = Math.round(
          (8 + 4 * (Math.sin(x / 38 + layer * 3) + 0.65 * Math.cos(x / 17)) + 4 * smooth((x - start + 40) / 85) - layer * 5) *
            smooth((this.shore - 10 - x) / 40),
        );
        for (let j = 0; j < h; j++) {
          const grain = noise(x >> 2, j >> 1, 518);
          const tone = Math.min(4, layer + Math.floor((j + grain * 3) / 4));
          this.put(x, GY - h + j, meadows[tone], Kind.Grass);
        }
      }
    }
  }

  /** 언덕의 집은 풀 둔덕에, 큰 건물은 계단이 있는 석축에 앉힌다. */
  private foundation({ piece: p, x }: Standing) {
    const rise = -(p.lane ?? 0);
    if (rise <= 0 || p.name === "wall") return;
    const stone = rise === 6;
    const colors = stone ? ["ece1c9", "b5aa9b", "928986", "6e6970", "524f59"].map(rgb) : this.turf().slice(1);
    for (let d = 0; d < rise + 2; d++) {
      const spread = 2 + Math.floor(d * (stone ? 0.55 : 1.5));
      for (let i = -spread; i < p.w + spread; i++) {
        const stair = stone && Math.abs(i - p.w / 2) < 5 + d * 0.85;
        const seam = (i + 60 + (d >> 1) * 3) % 7 === 0;
        let tone = d === 0 ? 4 : d === 1 ? 0 : d === rise + 1 ? 4 : seam ? 3 : d % 2 ? 2 : 1;
        if (stair) tone = d % 2 ? 2 : 0;
        if (!stone) tone = Math.min(4, Math.floor(d / 4 + noise((x + i) >> 2, d >> 1, 519) * 2) + (d < 2 ? 2 : 0));
        this.put(x + i, GY - rise + d, colors[tone], stone ? Kind.Thing : Kind.Grass);
      }
    }
  }

  /** 마을에서 보는 사람 쪽으로 나오는 길의 가운데와 반폭. 가까울수록 넓다. */
  private avenue(d: number): [number, number] {
    const landmark = this.standing.find(({ piece }) => piece.name === "palace" || piece.name === "castle");
    const center = landmark ? landmark.x + landmark.piece.w / 2 : this.x(this.era.spots.plaza) + 8;
    return [center + d * (landmark ? -0.84 : 1.3), (this.era.path ? 3 : 1.5) + d * (this.era.path ? 0.95 : 0.6)];
  }

  private turf() {
    const colors = {
      spring: ["c5dd7c", "add569", "94c35d", "7eb650", "62a14c", "4d8848"],
      summer: ["a4d272", "92c960", "7fbd54", "6cad4b", "5a9b45", "4b883f"],
      autumn: ["ecce78", "d9b966", "c5a254", "b99349", "a47e3c", "8a6a3b"],
      winter: ["f4fcff", "e5f3f7", "d7e7ee", "c8dae7", "b4ccdf", "a6bdd4"],
    };
    return (colors[season as keyof typeof colors] ?? colors.summer).map(rgb);
  }

  private ground(id: string, points: number) {
    const { era, width } = this;
    const [from, to] = [this.x(era.city[0]), this.x(era.city[1])];
    const c = (hex: string) => rgb(hex);
    const [foam, spark, dim] = ["d6f1f4", "b9e6ee", "5fb0cb"].map(c);
    const [sand, wetSand] = ["ecd9a3", "d6bf85"].map(c);
    const grass = this.turf();
    const quay = ["d9d6cf", "bdb9b1", "a19d97", "8d8983"].map(c);
    const dirt = trail;
    const stone = stonePaving;
    const road = ["d5d9de", "b4bac3", "8b929e", "e9e4cf", "4b5160", "3e4350"].map(c);
    const flowers = ["f7f3ea", "f2a7b8", "f7d358", "c79be0"].map(c);
    const start = theme.eras.find((e) => e.id === id)!.at;
    const roadEnd =
      104 + (this.shore - 104) * clamp((points - start) / ({ 0: 14, 30: 30, 180: 45, 330: 140, 840: 1, 1200: 60, 1600: 1 }[start] ?? 1));
    const harbour = era.path === "stone" || era.path === "road";
    // 돌바닥은 앞으로 올수록 한 줄이 두껍고 돌이 넓다.
    const row = [0, 1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 7];
    const paving = (x: number, d: number): Rgb => {
      const n = row[Math.min(d, row.length - 1)];
      const wide = 4 + n * 2;
      const at = x + (n % 2) * (wide >> 1) - Math.floor(d * 0.7);
      if (at % wide === 0 || (d > 1 && row[d - 1] !== n)) return stone[1];
      return stone[[0, 2, 3, 2][Math.floor(noise(Math.floor(at / wide), n, 418) * 3.99)]];
    };
    const avenues = Array.from({ length: NEAR }, (_, d) => this.avenue(d));
    for (let x = 0; x < width; x++) {
      const [mid, half] = this.road(x);
      for (let d = 0; d < NEAR; d++) {
        const y = GY + d;
        const t = d / (NEAR - 1);
        const edge = this.coast(d);
        const dither = BAYER[(y % 4) * 4 + (x % 4)];
        let p: Rgb;
        let depth: number = Kind.Thing;
        if (x > edge) {
          depth = Kind.Water;
          p = sea[Math.min(5, Math.floor(t * 5.2 + dither * 0.9))];
          if (noise(Math.floor(x / (3 + d / 3)), y, 5) < 0.1) p = d < 7 ? spark : dim;
          if (x < edge + 1.5 + d * 0.06) p = foam;
        } else {
          depth = Kind.Grass;
          const blade = noise(Math.floor(x / (1 + d / 7)), Math.floor(d / (1 + d / 12)), 419);
          p = grass[clamp(Math.floor(t * 5 + dither * 0.9) + (blade < 0.1 ? 1 : blade > 0.93 ? -1 : 0), 0, 5)];
          if (harbour && x > edge - 5 - d * 0.35)
            [p, depth] = [(x - Math.floor(edge)) % (6 + (d >> 2)) ? quay[Math.min(2, d >> 2)] : quay[3], Kind.Floor];
          else if (x > edge - 10 - d * 0.9) p = x > edge - 2 - d * 0.1 || (x + y * 3) % 7 === 0 ? wetSand : sand;
          const inCity = x > from && x < to;
          const away = Math.abs(d - mid);
          const onRoad = x > 104 && x < this.shore + 2;
          const [middle, wide] = avenues[d];
          const off = Math.abs(x - middle);
          const wobble = noise(x >> 2, d >> 1, 421);
          // 광장은 길에 걸쳐 앉은 타원이다. 마을은 이 둘레로 모인다.
          const plaza = ((x - middle) / 44) ** 2 + ((d - 8) / 8.5) ** 2 < 1 - wobble * 0.12;
          if (era.path === "road") {
            if (inCity && d < mid + half + 4) [p, depth] = [(x - d) % (d < 8 ? 7 : 11) === 0 ? road[1] : road[0], Kind.Floor];
            if (d > mid && off < wide) [p, depth] = [(x - d) % 11 === 0 ? road[1] : road[0], Kind.Floor];
            if (onRoad && away < half) {
              depth = Kind.Floor;
              p = away > half - 1 ? road[2] : away < 0.6 && x % 18 < 9 ? road[3] : d < mid + 2 ? road[4] : road[5];
              // 광장 앞 횡단보도.
              if (off < 12 + d * 0.4 && away < half - 1 && Math.floor((x - d * 1.3) / 4) % 2 === 0) p = road[3];
            }
          } else if (era.path === "stone") {
            if ((inCity && d < mid + half) || (d > mid && off < wide)) [p, depth] = [paving(x, d), Kind.Floor];
            else if ((inCity && d < mid + half + 1) || (d > mid && off < wide + 1.5)) [p, depth] = [stone[1], Kind.Floor];
            if (onRoad && away < half) [p, depth] = [mix(paving(x, d), dirt[2], inCity ? 0.18 : 0.4), Kind.Floor];
            if (off < wide + 2) {
              depth = Kind.Floor;
              p = off >= wide ? stone[1] : off >= wide - 2 ? stone[0] : mix(paving(x, d), stone[0], 0.26);
            }
          } else if (
            (onRoad && away < half * (era.path ? 1 : 0.62) - wobble) ||
            (d > mid && off < wide - wobble * 1.5) ||
            (era.path && plaza)
          ) {
            const worn = noise(Math.floor(x / (2 + d / 5)), d, 422);
            [p, depth] = [worn < 0.12 ? dirt[2] : worn > 0.85 ? dirt[0] : dirt[1], Kind.Floor];
          }
          if (onRoad && x > roadEnd && away < half && start !== 1600) {
            if (start === 0) {
              p = grass[Math.floor(t * 5)];
              depth = Kind.Grass;
            } else {
              depth = Kind.Floor;
              p = start === 1200 ? paving(x, d) : dirt[wobble < 0.2 ? 2 : 1];
            }
          }
        }
        this.put(x, y, p, depth);
      }
      const paved = harbour && x > from && x < to;
      if (x > 150 && x < this.shore - 12 && !paved && noise(x, 0, 412) < 0.25) {
        this.put(x, GY - 1, grass[x % 3 ? 0 : 1]);
        if (noise(x, 1, 412) < 0.35) this.put(x, GY - 2, flowers[Math.floor(noise(x, 2, 412) * 3.99)]);
      }
    }
    this.alleys(dirt);
  }

  /** 집집마다 문 앞에서 큰길까지 이어지는 골목. 뒷줄 집은 들판을 가로질러 내려온다. */
  private alleys(dirt: Rgb[]) {
    const paved = this.era.path === "stone" || this.era.path === "road";
    const plaza = this.x(this.era.spots.plaza) + 8;
    for (const { piece: p, x, up } of this.standing) {
      const lane = p.lane ?? 0;
      if (up < 1 || p.back || p.w > 34 || lane > 6 || p.x < 200 || p.x > 705 || p.name === "bell" || p.name === "tree") continue;
      const door = x + p.w / 2;
      const end = paved && p.x > this.era.city[0] ? 0 : this.road(door)[0];
      for (let d = lane; d < end; d++) {
        const middle = door + clamp((plaza - door) / 60, -1, 1) * (d - lane) * 0.7 + Math.sin(d * 0.8 + p.x) * 0.6;
        const half = 0.8 + (d + 4) * 0.13;
        for (let i = Math.ceil(middle - half); i <= middle + half; i++)
          this.put(i, GY + d, dirt[noise(i >> 1, d, 422) < 0.2 ? 2 : 1], Kind.Floor);
      }
    }
  }

  /** 늘 보이는 앞쪽 땅을 채우는 폭포 아래 연못, 밭, 울타리. 닥스는 그 앞을 다닌다. */
  private yard(id: string) {
    const [from, to] = [this.x(this.era.city[0]), this.x(this.era.city[1])];
    const [middle] = this.avenue(14);
    const [bank, shallow, water, shine] = ["c9b27c", "8fd0de", "5fb0cb", "d3eef3"].map(rgb);
    const [cx, cy, rx, ry] = [58, 14, 30, 6];
    for (let d = 0; d < cy - ry + 1; d++)
      for (let i = -1; i < 5; i++)
        this.put(
          65 + i - (d >> 2),
          GY + d,
          i < 0 || i > 3 ? bank : (i + d) % 3 ? shallow : shine,
          i < 0 || i > 3 ? Kind.Grass : Kind.Water,
        );
    for (let y = -ry - 1; y <= ry + 1; y++)
      for (let x = -rx - 4; x <= rx + 4; x++) {
        const far = (x / rx) ** 2 + (y / ry) ** 2 + (noise((x + 60) >> 2, y + 9, 426) - 0.5) * 0.18;
        if (far > 1.28) continue;
        this.put(
          cx + x,
          GY + cy + y,
          far > 1 ? bank : noise((x + 60) >> 2, y + 9, 427) < 0.1 ? shine : far > 0.6 || y < -2 ? shallow : water,
          far > 1 ? Kind.Grass : Kind.Water,
        );
      }
    if (this.height > H) {
      for (let y = GY + 18; y < H; y++)
        for (let i = -7; i <= 7; i++) this.put(stream(y) + i, y, Math.abs(i) === 7 ? bank : (i + y) % 8 ? water : shallow, Kind.Water);
    }
    if (id === "camp" || this.era.path === "road") return;

    const [soil, furrow, leaf, tip] = ["9a7048", "7d5939", "4f9440", "a9d868"].map(rgb);
    const crops = [
      ["f0c850", 4, 3],
      ["e8853a", 6, 2],
    ] as const;
    crops.forEach(([color, gap, tall], n) => {
      const fruit = rgb(color);
      const left = from + 26 + n * 50;
      for (let d = 18; d < 25; d++)
        for (let i = 0; i < 42; i++) this.put(left + i - (d >> 1), GY + d, (d - 18) % 4 === 3 ? furrow : soil, Kind.Grass);
      for (let row = 0; row < 2; row++)
        for (let i = 2 + (row % 2) * 2; i < 40; i += gap) {
          const [x, y] = [left + i - ((19 + row * 4) >> 1), GY + 20 + row * 4];
          for (let j = 0; j < tall; j++) for (let k = -1; k <= 1; k++) if (k === 0 || j === 0) this.put(x + k, y - j, k > 0 ? leaf : tip);
          this.put(x, y - tall + (n ? 1 : 0), fruit);
          if (n) this.put(x + 1, y - tall + 1, fruit);
        }
    });
    const [post, rail, dark] = ["b98a58", "d6ab74", "80593a"].map(rgb);
    const runs: number[][] = [];
    // 돌로 포장한 거리에는 울타리를 치지 않는다.
    if (this.era.path === "dirt") runs.push([middle + 34, to - 30, 17]);
    for (const [a, b, top] of runs) {
      for (let x = Math.floor(a); x < b; x++) {
        const n = (x - Math.floor(a)) % 9;
        // 눈이 위쪽을 덮어도 보이게 두 줄로 그린다.
        for (const d of [2, 5]) {
          this.put(x, GY + top + d, rail);
          this.put(x, GY + top + d + 1, dark);
        }
        if (n < 2) for (let d = 0; d < 8; d++) this.put(x, GY + top + d, n ? dark : post);
      }
    }
  }

  /** 길 가장자리에 큰 수관을 불규칙하게 겹쳐 전경과 원경의 크기 차이를 만든다. */
  private streetTrees() {
    const city = this.x(this.era.city[0]);
    const trees = [
      [14, 24, 32],
      [81, 22, 17],
      [194, 22, 23],
      [city - 13, 21, 31],
      [city + 6, 18, 16],
      [this.shore - 80, 21, 18],
      [this.shore - 17, 20, 26],
    ];
    if (city > 342) trees.push([Math.round((city + 200) / 2), 22, 26]);
    if (!this.era.path) trees.push([339, 19, 33], [370, 20, 21]);
    this.grove(trees);
  }

  private grove(trees: number[][]) {
    const greens = (
      season === "winter"
        ? ["f1fbff", "dceefa", "b7d3e6", "91b3cb", "527788", "304d62"]
        : season === "autumn"
          ? ["ffdb69", "ffa035", "ea6332", "bd4230", "8a2d2c", "512538"]
          : season === "spring"
            ? ["fff2e5", "ffc5da", "fa98ba", "d96b93", "994e78", "643453"]
            : ["c7dc64", "95c34e", "6aa443", "448342", "2d6343", "214838"]
    ).map(rgb);
    const trunk = ["ac7744", "705037", "423434"].map(rgb);
    for (const [x, d, h] of trees) {
      if (noise(x, 0, 531) < this.ruin) continue;
      const foot = GY + d;
      this.groundShadow(x - 4, foot, 9, 5);
      const draw = (u: number, v: number, color: Rgb) => this.put(u, v, color, Kind.Canopy);
      for (let j = 0; j < h * 0.68; j++) {
        for (let i = -1; i <= 2; i++) draw(x + i, foot - j, trunk[i < 0 ? 0 : i === 0 ? 1 : 2]);
        if (j > h * 0.25) {
          const fork = Math.floor(j - h * 0.25);
          draw(x - fork, foot - j, trunk[1]);
          draw(x + fork, foot - j, trunk[2]);
        }
      }
      for (const [dx, dy, size] of [
        [0, 0.54, 0.29],
        [-0.23, 0.62, 0.21],
        [0.22, 0.63, 0.23],
        [0.04, 0.8, 0.24],
        [-0.12, 0.76, 0.18],
      ]) {
        const r = Math.round(h * size);
        const cx = x + Math.round(dx * h),
          cy = foot - Math.round(dy * h);
        for (let i = -r; i <= r; i++)
          for (let j = -r; j <= r; j++) {
            const patch = noise((cx + i) >> 1, (cy + j) >> 1, 530);
            if (i * i + j * j > r * r * (0.75 + patch * 0.42)) continue;
            const tone = Math.floor(2.5 + (0.9 * i + 1.8 * j) / r + patch * 1.7 - dy);
            draw(cx + i, cy + j, greens[clamp(tone, 0, 5)]);
          }
      }
      for (let i = -7; i <= 7; i++) {
        const blades = 1 + Math.floor(noise(x + i, 0, 532) * 4);
        for (let j = 0; j < blades; j++) draw(x + i, foot + 1 - j, greens[j === blades - 1 ? 2 : 4]);
      }
    }
  }

  private squareLane(center: number, y: number) {
    return center + (squareX(this.shore) - center) * smooth((y - H) / 24) - 12 * Math.sin((y - H) / 18);
  }

  /** 연못의 물을 두 다리 밑으로 보내고, 광장의 계단을 해안 산책로까지 잇는다. */
  private valley(id: string) {
    const surface = this.art.eras[id].path;
    const paved = surface === "stone" || surface === "road";
    const wild = id === "camp";
    const winter = season === "winter";
    const grass = this.turf();
    const foam = rgb("d6f1f4");
    const slabs = surface === "road" ? pavement : stonePaving;
    const sand = ["b2976b", "d9b77b", "f0d497", "fae7b3"].map(rgb);
    const wall = ["524b50", "766664", "968579", "b9a68e", "eddbb8"].map(rgb);
    const wood = ["603f33", "9a5a34", "c88a50", "eebf79"].map(rgb);
    const dirt = winter ? ["e5eff6", "cedde4", "afbece"].map(rgb) : trail;
    const [center, half] = this.avenue(NEAR - 1);
    const [upper, lower] = this.paths;
    const end = this.shore;
    const aisle = (y: number) => this.squareLane(center, y);
    const stone = (x: number, y: number) => {
      const row = Math.floor(y / 5);
      const at = x + (row % 2) * 7 - Math.floor(y * 0.7);
      if (y % 5 === 0 || at % 15 === 0) return slabs[1];
      return slabs[[0, 2, 3, 2][Math.floor(noise(Math.floor(at / 15), row, 418) * 3.99)]];
    };
    const masonry = (x: number, y: number) => {
      const row = Math.floor(y / 3);
      const at = x + (row % 2) * 4;
      return wall[y % 3 === 0 || at % 9 === 0 ? 1 : noise(Math.floor(at / 9), row, 710) < 0.5 ? 2 : 3];
    };
    // 계단과 골목은 비탈을 비스듬히 내려간다. 개울가에는 작은 자갈톱이 드러난다.
    for (let y = H; y < this.height; y++) {
      const coast = this.coast(y - GY);
      const brook = stream(y);
      const bank = 6 + (y - H) / 10 + 2 * Math.sin(y / 5);
      const step = y - H;
      const plaza = aisle(y);
      const span = half * (1 - smooth(step / 29)) + 6 * smooth(step / 29);
      for (let x = 0; x < this.width; x++) {
        const grain = noise(x >> 2, y >> 1, 701);
        const surf = x - coast;
        const water = Math.abs(x - brook) - bank + (grain - 0.5) * 3;
        if (surf >= 0 || water < 0) {
          const ripple = noise((x + y * 3) >> 3, y, 702);
          const dist = surf >= 0 ? surf : -water;
          // 기본형 마지막 물빛에서 시작해 먼바다와 가까운 파도를 따로 깊게 한다.
          const depth = surf >= 0 ? 5 + step / 38 - Math.max(0, 5 - dist / 10) * smooth(step / 12) : 1 + dist / 4;
          const tone = clamp(Math.floor(depth + BAYER[(y % 4) * 4 + (x % 4)]) - (ripple < 0.075 ? 2 : 0), 0, 7);
          this.put(x, y, dist < 1.7 ? foam : sea[tone], Kind.Water);
          continue;
        }
        if (water < 3 || surf > -13 - grain * 4) {
          const edge = surf > -20 ? -surf / 4 : water;
          this.put(x, y, sand[clamp(Math.floor(edge + grain * 2), 0, 3)], Kind.Floor);
          continue;
        }
        const off = Math.abs(x - plaza);
        const side = Math.abs(x - end + 58 + step * 1.03 - 10 * Math.sin(step / 13));
        const lane = Math.abs(x - this.x(324) + 0.65 * step);
        const cross = Math.min(off - (wild ? Math.max(3, span - step) : span), side - (wild ? 2 : 4), lane - (wild ? 1 : 3));
        const ledge = step - Math.round(2 * Math.sin(x / 28) + 1);
        if (cross < (paved ? 1 : grain * 2 - 1)) {
          const stairs = paved && off <= span && step < 15;
          const color = stairs
            ? wall[step % 3 === 0 ? 1 : step % 3 === 1 ? 4 : 3]
            : paved
              ? cross > 0
                ? wall[4]
                : stone(x, y)
              : dirt[grain < 0.18 ? 2 : grain > 0.9 ? 0 : 1];
          this.put(x, y, color, Kind.Floor);
        } else if (paved && ledge >= 0 && ledge < 7 && x > 136) {
          this.put(x, y, ledge === 0 ? wall[4] : ledge === 6 ? wall[0] : masonry(x, ledge), Kind.Thing);
        } else {
          const patch = noise(x >> 4, (y + (x >> 3)) >> 3, 703);
          const tone = Math.floor(1.5 + 1.8 * patch + grain * 1.3 + Math.sin(y / 7 + x / 33) + 2.2 * (1 - smooth(step / 12)));
          this.put(x, y, grass[clamp(tone, 0, 5)], Kind.Grass);
        }
      }
    }

    // 산책로 위에 건널목을 놓는다. 야영지의 징검돌은 나무다리와 석교로 바뀐다.
    for (const path of this.paths) {
      for (let x = 0; x < end + 18; x++) {
        const y = path.foot(x);
        const reach = x - this.coast(y - GY) + 16;
        if (reach > 0) continue;
        const bridge = Math.abs(x - stream(y)) < (y < 130 ? 19 : 24);
        const w = wild ? 3 : path === lower ? 6 : 5;
        for (let j = -w; j <= w; j++) {
          if (x > this.coast(y + j - GY) - 7) continue;
          const rim = Math.abs(j) === w;
          const patch = noise(x >> 2, y + j, 709);
          if (bridge && !paved) {
            if (wild && (x % 6 === 0 || rim)) continue;
            this.put(x, y + j, wild ? wall[patch < 0.3 ? 2 : 3] : wood[rim || x % 4 === 0 ? 0 : x % 4 === 1 ? 3 : 2], Kind.Floor);
          } else if (paved) {
            this.put(x, y + j, rim ? slabs[0] : stone(x, y + j), Kind.Floor);
          } else if ((!rim || patch > 0.4) && (!wild || Math.abs(j) < 1.6 + patch * 1.9)) {
            this.put(x, y + j, dirt[rim || patch < 0.1 ? 2 : patch > 0.87 ? 0 : 1], Kind.Floor);
          }
        }
        if (bridge && !wild) {
          const post = x % 8 < 2;
          const material = paved ? wall : wood;
          for (let j = 0; j < (post ? 6 : 2); j++) {
            this.put(x, y - w - 4 + j, material[j ? 1 : 3]);
            this.put(x, y + w + j, material[j ? 0 : 2]);
          }
        }
      }
    }
    this.district(id, aisle);
    const lamps = (
      id === "future" ? ["a6f5ff", "ffdc95", "83daff"] : id === "modern" ? ["ffcc68", "ffe79c", "c4ebff"] : ["ffcc68", "ffe79c", "ffae51"]
    ).map(rgb);
    const paint: Painter = {
      winter,
      pixel: (x, y, color, kind) => this.put(x, y, color, kind),
      pane: (x, y, color, lamp) => {
        if (y < 0 || y >= this.height || x < 0 || x >= this.width) return;
        this.put(x, y, color);
        const at = y * this.width + x;
        this.lit.set(lamp ?? lamps[Math.floor(noise(x >> 2, y >> 3, 767) * 2.99)], at * 3);
        this.when[at] = 0.45 + 0.43 * noise(x >> 2, y >> 3, 766);
      },
      glow: (x, y, radius) => this.addGlow(x, y, radius),
      shade: (x, y, w, length) => this.groundShadow(x, y, w, length),
    };
    if (!wild && this.ruin < 0.5) {
      drawBorough(id, end, this.height, this.paths, paint);
      const x = upper.right,
        y = upper.foot(x);
      for (let i = 0; i < 46; i++) {
        for (let j = -4; j <= 3; j++) this.put(x + i, y + j, wood[j === 3 ? 0 : i % 4 === 0 ? 1 : j === -4 ? 3 : 2], Kind.Floor);
        if (i % 10 < 2) {
          for (let j = -8; j < -3; j++) this.put(x + i, y + j, wood[j === -8 ? 3 : 0]);
          for (let j = 3; j < 9; j++) this.put(x + i, y + j, wood[0]);
        }
      }
    }
    if (this.hasSquare) square(this.streets.square, squareX(end), upper.foot, paint);
  }

  /** 개울가 물레방아와 야영지, 숲. */
  private district(id: string, aisle: (y: number) => number) {
    const [, lower] = this.paths;
    const plant = (name: string, center: number, y: number) => {
      const house = this.standing.find((s) => s.piece.name === name);
      // 전 시대의 주택가를 남겨 둔 동안에는 물레방아와 야영지도 함께 남긴다.
      const p = this.art.eras[id] === this.era ? house?.piece : this.art.eras[id].pieces.find((piece) => piece.name === name);
      if (!p || house?.ruined || y >= this.height + 8) return false;
      const x = center - (p.w >> 1);
      const lane = y - GY;
      const piece = { ...p, lane, back: undefined, glows: undefined, y: p.y + lane - (p.lane ?? 0) };
      this.groundShadow(x, y, p.w, 7);
      this.piece({ piece, x, up: 1, ruined: false });
      return true;
    };
    if (this.ruin < 0.5) {
      if (id !== "camp" && this.height > 136) {
        this.mill = plant(
          id === "village" ? "hut2" : id === "medieval" ? "house4" : id === "capital" ? "mansion2" : id === "industrial" ? "rowA" : "cafe1",
          111,
          140,
        );
      }
      if (id === "camp") {
        for (const [i, name] of ["tent2", "rack", "tent6"].entries()) {
          const x = this.x([316, 397, 552][i]);
          plant(name, x, lower.foot(x) - 7);
        }
      }
    }
    const grove: number[][] = [];
    for (const path of this.paths) {
      const lowerRow = path === lower;
      const base = lowerRow ? 148 : 108;
      if (this.height < base - 16) continue;
      for (let x = 5; x < (id === "camp" ? this.shore - 18 : 125); x += 12) {
        const y = path.foot(x);
        const chance = x < 132 || x < this.x(302) ? 0.88 : 0.16;
        if (this.mill && lowerRow && x > 80) continue;
        if (x > this.coast(y - GY) - 28) continue;
        if (noise(x, base, 740) > chance || Math.abs(x - stream(y)) < 27 || Math.abs(x - aisle(y)) < 27) continue;
        const size = 13 + Math.floor(noise(x, base, 741) * (x < 132 ? 16 : 9));
        grove.push([x, y - 7 - GY, size]);
      }
    }
    this.grove(grove);
    // 침엽수를 개울을 따라 겹쳐 심고 능선 사이로 물길을 남긴다.
    for (const path of this.paths) {
      for (let slot = 2; slot < (id === "camp" ? this.shore - 56 : 130); slot += 6) {
        const x = slot + Math.floor(noise(slot, path.right, 753) * 5);
        const y = path.foot(x) - 5 - Math.floor(noise(x, 1, 754) * 14);
        const density = 0.4 + 0.38 * Math.cos(x / 32 + (path === lower ? 2 : 0));
        if (this.mill && path === lower && x > 80 && x < 132) continue;
        if (Math.abs(x - stream(y)) < 23 || noise(x, y, 750) > density) continue;
        if (x > this.coast(y - GY) - 30 || Math.abs(x - aisle(y)) < 36) continue;
        const [sx, sy, w, h, left] = this.art.trees["pine" + Math.floor(noise(x, y, 751) * 4.99)];
        this.blit({ src: [sx, sy], w, h, y: y - h }, x + left, Kind.Canopy);
      }
    }
  }

  /** 맨 앞의 덤불과 들꽃. 보는 사람과 마을 사이에 한 겹을 더한다. */
  private foreground() {
    const leaves = (
      season === "winter"
        ? ["e6f1fa", "bdd6e2", "809eb4", "415872"]
        : season === "autumn"
          ? ["d89c40", "af613b", "863539", "502737"]
          : ["6fa04c", "4f8240", "3d6b39", "2f5633"]
    ).map(rgb);
    const flowers = ["f7f3ea", "f2a7b8", "f7d358", "c79be0"].map(rgb);
    const [from, to] = [this.x(this.era.city[0]), this.x(this.era.city[1])];
    const [middle, half] = this.avenue(NEAR - 1);
    const extended = this.height > H;
    const space = (x: number) =>
      extended
        ? Math.min(
            Math.abs(x - stream(this.height)) - 19,
            Math.abs(x - this.squareLane(middle, this.height)) - 9,
            ...this.paths.map((path) => Math.abs(this.height - path.foot(x)) - 7),
          )
        : Math.abs(x - middle) - half - 3;
    const height = (x: number) => {
      const room = Math.min(space(x), this.coast(this.height - GY - 1) - 34 - x);
      const wave = Math.sin(x / 31 + 1.3) + 0.8 * Math.sin(x / 13.7) + 0.5 * Math.sin(x / 71 + 2);
      const cap = this.era.path === "road" && x > from - 8 && x < to + 8 ? 3 : 7;
      return Math.min(cap, wave * 6, room * 0.7) + noise(x >> 1, 1, 423) * 2;
    };
    for (let x = 0; x < this.width; x++) {
      const h = Math.floor(height(x));
      const room = space(x) > 0 && x < this.coast(this.height - GY - 1) - 34;
      for (let j = 0; j < h; j++) {
        const deep = h - 1 - j;
        const tone = (deep < 1 ? 0 : deep < 3 ? 1 : deep < 6 ? 2 : 3) + (noise(x >> 1, j >> 1, 424) < 0.25 ? 1 : 0);
        this.put(x, this.height - 1 - j, leaves[Math.min(3, tone)]);
      }
      if (!room) continue;
      if (h > 3 && noise(x, 2, 423) < 0.07) {
        const petal = flowers[Math.floor(noise(x, 3, 423) * 3.99)];
        const y = this.height - h + Math.floor(noise(x, 4, 423) * 3);
        for (const [i, j] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ])
          this.put(x + i, y + j, petal);
      } else if (h <= 0 && noise(x, 5, 423) < 0.3) {
        const tall = 1 + Math.floor(noise(x, 6, 423) * 3.5);
        for (let j = 0; j < tall; j++) this.put(x + (j > 1 ? 1 : 0), this.height - 1 - j, leaves[j === tall - 1 ? 0 : 1]);
      }
    }
  }

  /** 빈 땅은 숲이다. 건물이 들어서는 만큼 나무가 사라진다. */
  private trees(id: string) {
    const [from, to] = [this.x(this.era.city[0]), this.x(this.era.city[1])];
    const wild = id === "camp" || id === "village";
    const density = ({ camp: 0.85, village: 0.65, medieval: 0.5, capital: 0.35 }[id] ?? 0.3) * (1 - this.ruin);
    const taken = this.standing
      .filter((s) => !s.piece.back && s.piece.name !== "wall" && (s.piece.lane ?? 0) >= 0)
      .map((s) => [s.x, s.x + s.piece.w]);
    if (this.site) taken.push([this.site.x, this.site.x + this.site.piece.w]);
    for (const x of [this.era.bell, ...Object.values(this.era.spots)]) taken.push([this.x(x) - 4, this.x(x) + 14]);
    if (this.era.fire) taken.push([this.x(this.era.fire[0]) - 12, this.x(this.era.fire[0]) + 20]);
    const grove: { lane: number; draw: () => void }[] = [];
    for (let n = 0; 152 + n * 9 < this.shore - 18; n++) {
      const x = 152 + n * 9 + Math.floor(noise(n, 1, 413) * 6);
      const inCity = x > from - 6 && x < to;
      const far = noise(n, 7, 413) < 0.45;
      if (inCity && !wild && !far) continue;
      if (noise(n, 2, 413) > (inCity ? density * 0.6 : density)) continue;
      const deep = x < 150 + (from - 150) * 0.45;
      const kind =
        noise(n, 3, 413) < (deep ? 0.75 : 0.25)
          ? `pine${Math.floor(noise(n, 4, 413) * 4.99)}`
          : `tree${Math.floor(noise(n, 4, 413) * 2.99)}`;
      const [sx, sy, w, h, left, top] = this.art.trees[kind];
      if (!far && taken.some(([a, b]) => x + left < b && x + left + w > a)) continue;
      const lane = far ? -4 : Math.floor(noise(n, 5, 413) * 7.99) - 1;
      grove.push({
        lane,
        draw: () =>
          this.blit(
            { src: [sx, sy], w, h, y: top + lane },
            x + left,
            Kind.Thing,
            undefined,
            season === "winter"
              ? rgb("aecce2")
              : season === "autumn" && kind.startsWith("tree")
                ? rgb("eb852d")
                : far
                  ? rgb("b4ccd0")
                  : undefined,
            far ? 0.45 : 0.32,
          ),
      });
    }
    for (const one of grove.sort((a, b) => a.lane - b.lane)) one.draw();
  }
}
