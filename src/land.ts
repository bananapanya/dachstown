import { progress, previousDistrict } from "./construction";
import { season } from "./garden";
/** 땅과 건물. 무엇이 서 있는지 정하고, 하늘과 합쳐 배경 한 장을 만든다. */
import { ART, BAYER, ERAS, GY, H, TOWN, clamp, mix, noise, pen, rgb, surface, type Era, type Piece, type Rgb } from "./art";
import type { Path } from "./state";
import { paintSky, type Light, type Weather } from "./sky";

/** 시안의 폭과, 화면이 넓거나 좁을 때 늘고 줄어드는 숲의 자리. */
const TOWN_W = 960;
const SEAM = 260;
export const LANDMARK = 4;
export const IMPACT_RUIN = 0.6;
export const FRAGMENTS = 15;
export const SHOCK_SPEED = 185;
/** 수평선이 땅보다 이만큼 위에 있다. */
export const SEA = 6;
export const RAIL = { mouth: 109, level: -8, stop: 112, end: 180 };
/** 하늘과 먼 풍경은 이 줄까지 옅어진다. 위쪽은 다른 창을 가리므로 마을의 윤곽만 남긴다. */
const FADE = GY - 8;
/** 앞쪽 땅의 깊이. */
const NEAR = H - GY;

export type Standing = { piece: Piece; x: number; /** 서 있는 비율. 1이면 다 지어졌다. */ up: number; ruined: boolean };
/** 화면에 세울 마을. `points`와 `damage`는 보여 주는 값이라 실제와 다를 수 있다. */
export type Plan = { era: string; points: number; damage: number; path: Path; /** 세상이 끝나며 무너진 비율. */ ruin: number };

/** 도트가 무엇인지. 그리는 순서와 눈, 그림자, 물빛이 여기서 갈린다. */
const enum Kind {
  Sky,
  Far,
  Thing,
  Grass,
  Bell,
  Front,
  Floor,
  Water,
  Canopy,
}
const solid = (kind: number) => kind === Kind.Thing || kind === Kind.Bell || kind === Kind.Front || kind === Kind.Canopy;
const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
/** 마을 한가운데를 지나는 길이 땅에서 앞으로 나온 도트. */
const ROAD = 12.5;

export const nextEra = (id: string) => ERAS[ERAS.findIndex((e) => e.id === id) + 1];
export const eraOf = (points: number) => ERAS.filter((e) => e.at <= points).at(-1)!.id;

export class Land {
  width = 0;
  gap = 0;
  shore = 0;
  era: Era = ART.eras.camp;
  standing: Standing[] = [];
  /** 지금 짓고 있는 건물. */
  site: Standing | null = null;
  canvas = surface(1, H);
  /** 종과 앞줄 건물. 사람보다 앞에 있어 따로 그린다. */
  bell = surface(1, H);
  front = surface(1, H);
  canopy = surface(1, H);
  private ruin = 0;
  private color = new Uint8ClampedArray(0);
  private depth = new Uint8Array(0);
  private lit = new Uint8ClampedArray(0);
  /** 불이 켜지는 어두움. 창문마다 달라 하나씩 켜진다. 0이면 불빛이 없다. */
  private when = new Float32Array(0);
  private glow = new Float32Array(0);
  private sky = new Float32Array(0);
  private shade = new Float32Array(0);

  extra=0;
  /** 보통 창에서는 하늘 너머로 비칠 것이 없어 불투명하게 칠한다. */
  solid = false;
  openSky(x: number, y: number) {
    return x >= 0 && x < this.width && y >= -this.extra && y < GY && (y<0 || this.depth[y * this.width + x] === Kind.Sky);
  }

  /** 시안의 x를 화면의 x로. */
  x(x: number) {
    return x < SEAM ? x : x + this.gap;
  }

  /** 땅에서 `d`도트 앞의 물가. 가까울수록 오른쪽으로 벌어진다. */
  coast(d: number) {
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

  resize(width: number) {
    this.width = width;
    const extra = width - TOWN_W;
    this.gap = Math.round(extra > 0 ? Math.min(extra * 0.55, 420) : Math.max(extra, -40));
    this.shore = 727 + this.gap;
    this.canvas = surface(width, H);
    const size = width * H;
    this.color = new Uint8ClampedArray(size * 3);
    this.depth = new Uint8Array(size);
    this.lit = new Uint8ClampedArray(size * 3);
    this.when = new Float32Array(size);
    this.glow = new Float32Array(size);
    this.sky = new Float32Array(size * 3);
    this.shade = new Float32Array(size);
    this.bell = surface(width, H);
    this.front = surface(width, H);
    this.canopy = surface(width, H);
  }

  impactCenter() {
    const p = this.era.pieces.find(piece => piece.breaks === LANDMARK);
    return p ? Math.round(this.x(p.x) + p.w/2) : this.x(570);
  }

  fragment(i: number) {
    const [from,to] = this.era.city.map(x=>this.x(x));
    return from + 10 + noise(i,1,470)*(to-from-20);
  }

  build(plan: Plan) {
    this.era = ART.eras[plan.era];
    this.ruin = plan.ruin;
    this.standing = [];
    this.site = null;
    const sites: Standing[] = [];

    const strikes = Array.from({length: Math.min(FRAGMENTS,Math.round(plan.ruin * FRAGMENTS / 0.55))}, (_,i)=>this.fragment(i));
    const center = this.impactCenter();
    const reach = (plan.ruin-IMPACT_RUIN) * this.width / (1-IMPACT_RUIN);
    for (const piece of this.era.pieces) {
      if (piece.path && piece.path !== plan.path) continue;
      if (piece.until !== undefined && plan.points >= piece.until) continue;
      // 해상 시설은 충돌과 함께 가라앉는다. 수면에 지상용 잔해를 그리지 않는다.
      const offshore = this.x(piece.x) >= this.shore || piece.name.endsWith("bridge");
      if (offshore && plan.ruin >= IMPACT_RUIN) continue;
      const completion = progress(piece, plan.points);
      if (completion < 1) {
        if (plan.points > 0 && completion >= 0 && !piece.back && !plan.ruin) sites.push({ piece, x: this.x(piece.x), up: completion, ruined: false });
        continue;
      }
      const rank = piece.breaks ?? 99;
      // 소형 운석은 맞은 곳만, 마지막 충돌은 충격파가 도착한 곳부터 무너뜨린다.
      const middle = this.x(piece.x)+piece.w/2;
      const struck = rank !== LANDMARK && strikes.some(x=>Math.abs(x-middle)<10+piece.w/2);
      const fallen = !offshore && piece.name !== "bell" && (struck || Math.abs(middle-center)<=reach);
      const ruined = fallen || (rank < LANDMARK ? plan.damage > rank - 1 : rank < 99 && plan.damage > LANDMARK - 1);
      const up = !ruined ? 1 : fallen ? 0 : rank < LANDMARK ? clamp(rank - plan.damage) : clamp((6 - plan.damage) / 3);
      this.standing.push({ piece, x: this.x(piece.x), up, ruined });
    }
    this.site = sites.filter((s) => s.piece.w >= 9).sort((a, b) => b.piece.h - a.piece.h)[0] ?? sites[0] ?? null;
    const older: Standing[] = plan.ruin
      ? []
      : previousDistrict(plan.era, plan.points, plan.path).map((piece) => ({ piece, x: this.x(piece.x), up: 1, ruined: false }));
    this.color.fill(0);
    this.depth.fill(0);
    this.when.fill(0);
    this.glow.fill(0);
    this.ridges();
    for (const s of this.standing) if (s.piece.back) this.piece({ ...s, piece: { ...s.piece, y: s.piece.y - 7 } });
    this.horizon();
    this.fields(plan.era);
    this.blit(ART.mountain, ART.mountain.x);
    this.ground(plan.points);
    this.uplands();
    this.trees(plan.era);
    // 짓는 중인 건물도 앞뒤 순서는 다 지어졌을 때와 같다. 멀리 있는 줄부터 그린다.
    this.yard(plan.era);
    this.foothills();
    const layers = [...older, ...this.standing, ...sites].sort((a, b) => (a.piece.lane ?? 0) - (b.piece.lane ?? 0));
    for (const s of layers) {
      if (s.piece.back) continue;
      if (s.piece.name === "tunnel" && s.up === 1 && !s.ruined) this.station();
      else {
        this.foundation(s);
        this.piece(s);
      }
    }
    this.foreground();
    this.streetTrees();
  }

  private put(x: number, y: number, r: number, g: number, b: number, depth: number = Kind.Thing) {
    if (x < 0 || x >= this.width || y < 0 || y >= H) return;
    const i = y * this.width + x;
    this.color[i * 3] = r;
    this.color[i * 3 + 1] = g;
    this.color[i * 3 + 2] = b;
    this.depth[i] = depth;
    this.when[i] = 0;
  }

  /** 겹겹의 산. 멀수록 높고 옅으며, 발치에는 안개가 낀다. */
  private ridges() {
    const end = 640 + this.gap;
    const mist = rgb("d9e8ef");
    const [far, hill] = ART.ridges;
    const ranges = [
      { ...far, base: 35, amp: 10, scale: 71, phase: far.phase.map((v) => v + 2), color: "bcd2e4", lit: "cbdeeb" },
      { ...far, base: 27 },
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
          this.put(x, y, ...(y < GY - h + 2 && edge ? light : shades[Math.min(4, down)]), 1);
        }
      }
    }
  }

  /** 땅보다 높이 있는 수평선까지 이어지는 먼바다. */
  private horizon() {
    const [line, far, spark] = ["d3ebef", "8fcbdc", "b9e2ea"].map(rgb);
    for (let y = GY - SEA; y < GY; y++)
      for (let x = Math.floor(this.shore - 20); x < this.width; x++)
        this.put(x, y, ...(y === GY - SEA ? line : noise(x >> 1, y, 415) < 0.12 ? spark : far), 1);
  }

  /** 마을 뒤로 물러나는 들판. 작은 나무와 집이 흩어져 있다. */
  private fields(id: string) {
    const green = ["b7d3a8", "a5c892", "94bd7c", "85b36a"].map(rgb);
    const [leaf, shade] = ["7ea882", "6b9675"].map(rgb);
    const [wall, side, window] = ["e3dccb", "c4bba9", "ffd98a"].map(rgb);
    const roofs = ["b98577", "8e99ad", "b59a74"].map(rgb);
    const height = (x: number) => (9 + 2.5 * Math.sin(x / 67 + 1) + 1.2 * Math.sin(x / 23)) * clamp((this.shore + 12 - x) / 70);
    for (let x = 0; x < this.shore + 12; x++) {
      const h = Math.floor(height(x));
      for (let y = GY - h; y < GY; y++) {
        // 들판의 결은 완만하게 비스듬하다.
        const tone = Math.floor(((y - GY + h) / 10) * 3.2 + noise(Math.floor((x + y * 9) / 34), Math.floor((y - GY + h) / 3), 416) * 1.3);
        this.put(x, y, ...green[Math.min(3, tone)], 1);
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
          for (let j = 1; j <= 3; j++) this.put(x + i, foot - j, ...(i < 4 ? wall : side), 1);
          if (i > 0 && i < 5) this.put(x + i, foot - 5, ...roof, 1);
          this.put(x + i, foot - 4, ...roof, 1);
        }
        const at = (foot - 2) * this.width + x + 2;
        this.lit.set(window, at * 3);
        this.when[at] = 0.45 + 0.3 * noise(n, 5, 417);
      } else if (kind < homes + 0.42) {
        const tall = 3 + Math.floor(noise(n, 4, 417) * 2.99);
        for (let j = 0; j < tall; j++)
          for (let i = -1; i <= 1; i++) if (i === 0 || (j > 0 && j < tall - 1)) this.put(x + i, foot - 1 - j, ...(i > 0 || j < 2 ? shade : leaf), 1);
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
            this.put(left + i, y, ...plank[tone]);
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
        for (let i = -1; i <= 1 + Math.floor(j / 6); i++) this.put(door + i + Math.floor(j * 0.7), GY + j, ...plank[i === -1 ? 1 : 2], Kind.Floor);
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
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + top + j, ...c);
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
    const meadows = ["bfd788", "9dbf71", "84aa64", "68935c", "507857"].map(rgb);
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
            this.put(x + i, y - h + j, ...woods[tone], layer ? Kind.Thing : Kind.Far);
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
          this.put(x, GY - h + j, ...meadows[tone], Kind.Grass);
        }
      }
    }
  }

  /** 언덕의 집은 풀 둔덕에, 큰 건물은 계단이 있는 석축에 앉힌다. */
  private foundation({ piece: p, x }: Standing) {
    const rise = -(p.lane ?? 0);
    if (rise <= 0 || p.name === "wall") return;
    const stone = rise === 6;
    const colors = (stone ? ["ece1c9", "b5aa9b", "928986", "6e6970", "524f59"] : ["b3ca73", "8daf60", "6e9858", "527b50", "416548"]).map(rgb);
    for (let d = 0; d < rise + 2; d++) {
      const spread = 2 + Math.floor(d * (stone ? 0.55 : 1.5));
      for (let i = -spread; i < p.w + spread; i++) {
        const stair = stone && Math.abs(i - p.w / 2) < 5 + d * 0.85;
        const seam = (i + 60 + (d >> 1) * 3) % 7 === 0;
        let tone = d === 0 ? 4 : d === 1 ? 0 : d === rise + 1 ? 4 : seam ? 3 : d % 2 ? 2 : 1;
        if (stair) tone = d % 2 ? 2 : 0;
        if (!stone) tone = Math.min(4, Math.floor(d / 4 + noise((x + i) >> 2, d >> 1, 519) * 2) + (d < 2 ? 2 : 0));
        this.put(x + i, GY - rise + d, ...colors[tone], stone ? Kind.Thing : Kind.Grass);
      }
    }
  }

  /** 그림 한 조각. `keep`이 거짓인 도트는 비운다. */
  private blit(
    p: Pick<Piece, "y" | "w" | "h" | "src">,
    x: number,
    depth: number = Kind.Thing,
    keep?: (i: number, j: number) => boolean,
    shade?: Rgb,
    much = 0.55,
  ) {
    const { data, width } = TOWN;
    for (let j = 0; j < p.h; j++)
      for (let i = 0; i < p.w; i++) {
        const s = ((p.src[1] + j) * width + p.src[0] + i) * 4;
        if (!data[s + 3] || (keep && !keep(i, j))) continue;
        const c: Rgb = [data[s], data[s + 1], data[s + 2]];
        if (shade) for (let k = 0; k < 3; k++) c[k] += (shade[k] - c[k]) * much;
        this.put(x + i, p.y + j, ...c, depth);
      }
  }

  private piece({ piece: p, x, up, ruined }: Standing) {
    const lane = p.lane ?? 0;
    const foot = GY + lane;
    const depth = p.back ? Kind.Far : p.name === "bell" ? Kind.Bell : lane > 0 ? Kind.Front : Kind.Thing;
    const tall = foot - p.y;
    // 뒷줄은 공기에 묻혀 옅다.
    const haze = lane < 0 ? rgb("b2cbd8") : undefined;
    const much = lane <= -9 ? 0.37 : lane < 0 ? 0.08 : 0;
    if (ruined || up < 1) {
      const built = up * tall;
      if (ruined) this.blit(p, x, depth, (i, j) => tall - j <= tall * (0.12 + 0.34 * noise(Math.floor((p.x + i) / 3), 1, 410)), rgb("3b3034"));
      if (built >= 1) this.blit(p, x, depth, (_, j) => tall - j <= built, haze, much);
      if (up > 0 || !ruined) this.scaffold(p, x, Math.max(built, 0), tall, foot, depth);
      return;
    }
    this.blit(p, x, depth, undefined, haze, much);
    if (p.lit) {
      const { data, width } = TOWN;
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const s = ((p.src[1] + p.h + j) * width + p.src[0] + i) * 4;
          const [px, py] = [x + i, p.y + j];
          if (!data[s + 3] || px < 0 || px >= this.width || py < 0 || py >= H) continue;
          const at = py * this.width + px;
          for (let k = 0; k < 3; k++) this.lit[at * 3 + k] = data[s + k];
          this.when[at] = 0.42 + 0.4 * noise(Math.floor((p.x + i) / 4), Math.floor(py / 4), 411);
        }
    }
    for (const [gx, gy, r] of p.glows ?? []) this.addGlow(this.x(gx), gy, r);
  }

  addGlow(gx: number, gy: number, r: number) {
    for (let y = Math.max(0, gy - r); y < Math.min(H, gy + r + 1); y++)
      for (let x = Math.max(0, gx - r); x < Math.min(this.width, gx + r + 1); x++) {
        const v = 1 - Math.hypot(x - gx, y - gy) / r;
        if (v <= 0) continue;
        const i = y * this.width + x;
        this.glow[i] = Math.max(this.glow[i], Math.ceil(v * 3 - BAYER[(y % 4) * 4 + (x % 4)] * 0.9) / 3);
      }
  }

  private scaffold(p: Piece, x: number, built: number, tall: number, foot: number, depth: number) {
    const steel = this.era.path === "road";
    const [post, beam, brace] = (steel ? ["515f70", "ffcc52", "8897a3"] : ["854d31", "e0b578", "ac7143"]).map(rgb);
    for (let i = 0; i < p.w; i++) {
      this.put(x + i, foot - 1, ...(i % 5 ? post : beam), depth);
      this.put(x + i, foot, ...brace, depth);
    }
    const top = Math.min(tall, built + (built < 1 ? 2 : 7));
    const step = Math.max(5, Math.round(p.w / Math.max(1, Math.round(p.w / 9))));
    for (let h = 0; h < top; h++)
      for (let i = 0; i < p.w; i++) {
        if (h % 7 === 6) this.put(x + i, foot - 1 - h, ...beam, depth);
        else if (i % step === 0 || i === p.w - 1) this.put(x + i, foot - 1 - h, ...post, depth);
        else if (h >= built - 1 && i % step === Math.floor(((h % 7) * step) / 7)) this.put(x + i, foot - 1 - h, ...brace, depth);
      }
  }

  /** 마을에서 보는 사람 쪽으로 나오는 길의 가운데와 반폭. 가까울수록 넓다. */
  private avenue(d: number): [number, number] {
    const landmark = this.standing.find(({ piece }) => piece.name === "palace" || piece.name === "castle");
    const center = landmark ? landmark.x + landmark.piece.w / 2 : this.x(this.era.spots.plaza) + 8;
    return [center + d * (landmark ? -0.84 : 1.3), (this.era.path ? 3 : 1.5) + d * (this.era.path ? 0.95 : 0.6)];
  }

  private ground(points: number) {
    const { era, width } = this;
    const [from, to] = [this.x(era.city[0]), this.x(era.city[1])];
    const c = (hex: string) => rgb(hex);
    const sea = ["7cc4d8", "62b4cf", "4fa6c6", "4599bd", "3b8bb0", "327ca2"].map(c);
    const [foam, spark, dim] = ["d6f1f4", "b9e6ee", "5fb0cb"].map(c);
    const [sand, wetSand] = ["ecd9a3", "d6bf85"].map(c);
    const grass = ["a4d272", "92c960", "7fbd54", "6cad4b", "5a9b45", "4b883f"].map(c);
    const quay = ["d9d6cf", "bdb9b1", "a19d97", "8d8983"].map(c);
    const dirt = ["e2c794", "d9bd86", "c2a26c"].map(c);
    const stone = ["d6cfc2", "a89f94", "c4bbae", "b8afa2"].map(c);
    const road = ["d5d9de", "b4bac3", "8b929e", "e9e4cf", "4b5160", "3e4350"].map(c);
    const flowers = ["f7f3ea", "f2a7b8", "f7d358", "c79be0"].map(c);
    const start = ERAS.find((e) => ART.eras[e.id] === era)!.at;
    const roadEnd = 104 + (this.shore - 104) * clamp((points - start) / ({ 0: 14, 30: 30, 180: 45, 330: 140, 840: 1, 1200: 60, 1600: 1 }[start] ?? 1));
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
          } else if ((onRoad && away < half * (era.path ? 1 : 0.62) - wobble) || (d > mid && off < wide - wobble * 1.5) || (era.path && plaza)) {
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
        this.put(x, y, ...p, depth);
      }
      const paved = harbour && x > from && x < to;
      if (x > 150 && x < this.shore - 12 && !paved && noise(x, 0, 412) < 0.25) {
        this.put(x, GY - 1, ...grass[x % 3 ? 0 : 1]);
        if (noise(x, 1, 412) < 0.35) this.put(x, GY - 2, ...flowers[Math.floor(noise(x, 2, 412) * 3.99)]);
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
        for (let i = Math.ceil(middle - half); i <= middle + half; i++) this.put(i, GY + d, ...dirt[noise(i >> 1, d, 422) < 0.2 ? 2 : 1], Kind.Floor);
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
        this.put(65 + i - (d >> 2), GY + d, ...(i < 0 || i > 3 ? bank : (i + d) % 3 ? shallow : shine), i < 0 || i > 3 ? Kind.Grass : Kind.Water);
    for (let y = -ry - 1; y <= ry + 1; y++)
      for (let x = -rx - 4; x <= rx + 4; x++) {
        const far = (x / rx) ** 2 + (y / ry) ** 2 + (noise((x + 60) >> 2, y + 9, 426) - 0.5) * 0.18;
        if (far > 1.28) continue;
        this.put(
          cx + x,
          GY + cy + y,
          ...(far > 1 ? bank : noise((x + 60) >> 2, y + 9, 427) < 0.1 ? shine : far > 0.6 || y < -2 ? shallow : water),
          far > 1 ? Kind.Grass : Kind.Water,
        );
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
        for (let i = 0; i < 42; i++) this.put(left + i - (d >> 1), GY + d, ...((d - 18) % 4 === 3 ? furrow : soil), Kind.Grass);
      for (let row = 0; row < 2; row++)
        for (let i = 2 + (row % 2) * 2; i < 40; i += gap) {
          const [x, y] = [left + i - ((19 + row * 4) >> 1), GY + 20 + row * 4];
          for (let j = 0; j < tall; j++) for (let k = -1; k <= 1; k++) if (k === 0 || j === 0) this.put(x + k, y - j, ...(k > 0 ? leaf : tip));
          this.put(x, y - tall + (n ? 1 : 0), ...fruit);
          if (n) this.put(x + 1, y - tall + 1, ...fruit);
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
          this.put(x, GY + top + d, ...rail);
          this.put(x, GY + top + d + 1, ...dark);
        }
        if (n < 2) for (let d = 0; d < 8; d++) this.put(x, GY + top + d, ...(n ? dark : post));
      }
    }
  }

  /** 길 가장자리에 큰 수관을 불규칙하게 겹쳐 전경과 원경의 크기 차이를 만든다. */
  private streetTrees() {
    const greens = (
      season === "autumn"
        ? ["ffdb69", "ffa035", "ea6332", "bd4230", "8a2d2c", "512538"]
        : season === "spring"
          ? ["fff2e5", "ffc5da", "fa98ba", "d96b93", "994e78", "643453"]
          : ["c7dc64", "95c34e", "6aa443", "448342", "2d6343", "214838"]
    ).map(rgb);
    const trunk = ["ac7744", "705037", "423434"].map(rgb);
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
    for (const [x, d, h] of trees) {
      if (noise(x, 0, 531) < this.ruin) continue;
      const foot = GY + d;
      const draw = (u: number, v: number, color: Rgb) => this.put(u, v, ...color, Kind.Canopy);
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

  /** 맨 앞의 덤불과 들꽃. 보는 사람과 마을 사이에 한 겹을 더한다. */
  private foreground() {
    const leaves = ["6fa04c", "4f8240", "3d6b39", "2f5633"].map(rgb);
    const flowers = ["f7f3ea", "f2a7b8", "f7d358", "c79be0"].map(rgb);
    const [from, to] = [this.x(this.era.city[0]), this.x(this.era.city[1])];
    const [middle, half] = this.avenue(NEAR - 1);
    const height = (x: number) => {
      const room = Math.min(Math.abs(x - middle) - half - 3, this.coast(NEAR - 1) - 34 - x);
      const wave = Math.sin(x / 31 + 1.3) + 0.8 * Math.sin(x / 13.7) + 0.5 * Math.sin(x / 71 + 2);
      const cap = this.era.path === "road" && x > from - 8 && x < to + 8 ? 3 : 7;
      return Math.min(cap, wave * 6, room * 0.7) + noise(x >> 1, 1, 423) * 2;
    };
    for (let x = 0; x < this.width; x++) {
      const h = Math.floor(height(x));
      const room = Math.abs(x - middle) > half + 2 && x < this.coast(NEAR - 1) - 34;
      for (let j = 0; j < h; j++) {
        const deep = h - 1 - j;
        const tone = (deep < 1 ? 0 : deep < 3 ? 1 : deep < 6 ? 2 : 3) + (noise(x >> 1, j >> 1, 424) < 0.25 ? 1 : 0);
        this.put(x, H - 1 - j, ...leaves[Math.min(3, tone)]);
      }
      if (!room) continue;
      if (h > 3 && noise(x, 2, 423) < 0.07) {
        const petal = flowers[Math.floor(noise(x, 3, 423) * 3.99)];
        const y = H - h + Math.floor(noise(x, 4, 423) * 3);
        for (const [i, j] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1],
        ])
          this.put(x + i, y + j, ...petal);
      } else if (h <= 0 && noise(x, 5, 423) < 0.3) {
        const tall = 1 + Math.floor(noise(x, 6, 423) * 3.5);
        for (let j = 0; j < tall; j++) this.put(x + (j > 1 ? 1 : 0), H - 1 - j, ...leaves[j === tall - 1 ? 0 : 1]);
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
        noise(n, 3, 413) < (deep ? 0.75 : 0.25) ? `pine${Math.floor(noise(n, 4, 413) * 4.99)}` : `tree${Math.floor(noise(n, 4, 413) * 2.99)}`;
      const [sx, sy, w, h, left, top] = ART.trees[kind];
      if (!far && taken.some(([a, b]) => x + left < b && x + left + w > a)) continue;
      const lane = far ? -4 : Math.floor(noise(n, 5, 413) * 7.99) - 1;
      grove.push({
        lane,
        draw: () => this.blit({ src: [sx, sy], w, h, y: top + lane }, x + left, Kind.Thing, undefined, far ? rgb("b4ccd0") : undefined, 0.3),
      });
    }
    for (const one of grove.sort((a, b) => a.lane - b.lane)) one.draw();
  }

  /** 해가 낮을수록 길어지는 건물 그림자. */
  private shadows(light: Light, weather: Weather) {
    const { shade, width, depth } = this;
    shade.fill(1);
    const low = light.sun ? clamp(1 - (GY - 11 - light.sun.y) / 30) : 0;
    const clear = light.sun && weather === "clear" ? 1 - light.gloom : 0;
    const dark = 0.86 - 0.16 * clear;
    for (const { piece: p, x, up } of this.standing) {
      if (p.back || up <= 0 || p.x >= 700 || p.y + p.h < GY + (p.lane ?? 0)) continue;
      const foot = GY + (p.lane ?? 0);
      const long = clear ? Math.min((foot - p.y) * 0.4, 3 + low * 6) : 2;
      const slant = clear ? clamp((x - light.sun!.x) / 220, -1, 1) * (0.6 + low * 2.4) : 0.5;
      for (let d = 0; d < long; d++)
        for (let i = 0; i < p.w; i++) {
          const [sx, sy] = [Math.round(x + i + slant * d), foot + d];
          const at = sy * width + sx;
          if (sx < 0 || sx >= width || sy >= H || solid(depth[at])) continue;
          shade[at] = Math.min(shade[at], dark + (d / long) * 0.12);
        }
    }
  }

  /** 땅과 하늘을 합쳐 `canvas`에 그린다. */
  compose(light: Light, weather: Weather, drift: number, rainbow: boolean) {
    const { width, color, depth, lit, when, glow, sky, shade } = this;
    paintSky(sky, width, light, weather, drift, this.era.path === "road", rainbow);
    this.shadows(light, weather);
    const image = new ImageData(width, H);
    const out = image.data;
    const lift = rgb("ff9a5a").map((v) => v * light.warm);
    const near = clamp((light.dark - 0.5) * 2) * (1 - light.gloom);
    const warmth = [0.75, 0.5, 0.18].map((v) => v * near);
    const [snow, rain] = [weather === "snow", weather === "rain"];
    const sunny = weather === "clear" || weather === "cloud" ? (1 - light.dark) * (1 - light.gloom) : 0;
    const ash = rgb("5b4f4a");
    const c: Rgb = [0, 0, 0];
    const toward = (to: Rgb, t: number) => {
      for (let k = 0; k < 3; k++) c[k] += (to[k] - c[k]) * t;
    };
    // 낮게 뜬 해나 달이 바다에 드리우는 빛기둥.
    const orb = light.warm > 0.02 ? light.sun : light.dark > 0.8 ? light.moon : null;
    const gleam = light.warm > 0.02 ? rgb("ffc27a") : rgb("c9d6f4");
    for (let x = 0; x < width; x++) {
      const sunward = light.sun ? clamp(1 - Math.abs(x - light.sun.x) / (width * 0.5)) : 0;
      const wisp = 5 + 3 * Math.sin((x + drift * 3) / 29) + 2 * Math.sin((x - drift * 2) / 11);
      for (let y = 0; y < H; y++) {
        const i = y * width + x;
        const d = depth[i];
        const [i3, i4] = [i * 3, i * 4];
        if (d === Kind.Sky) for (let k = 0; k < 3; k++) out[i4 + k] = sky[i3 + k];
        else if (when[i] && light.dark > when[i] && !light.gloom) for (let k = 0; k < 3; k++) out[i4 + k] = lit[i3 + k];
        else {
          for (let k = 0; k < 3; k++) c[k] = color[i3 + k];
          const ground = d === Kind.Grass || d === Kind.Floor;
          const top =
            solid(d) &&
            y > 1 &&
            (!solid(depth[i - width]) || depth[i - width] < d || !solid(depth[i - width * 2]) || (y > 2 && !solid(depth[i - width * 3])));
          if (snow && x < this.shore + 20) {
            // 들판에는 두껍게, 지붕과 나뭇가지에는 두 줄, 다니는 길에는 드문드문 쌓인다.
            const drifted = 0.9 + 0.1 * noise(x >> 3, y >> 1, 414);
            const deep =
              d === Kind.Grass
                ? 0.94
                : d === Kind.Floor
                  ? noise(x >> 2, y, 415) < 0.45
                    ? 0.75
                    : 0.2
                  : top || (d === Kind.Thing && y > GY + 15 && noise(x >> 1, y >> 1, 419) < 0.6)
                    ? 0.9
                    : d === Kind.Far
                      ? 0.45
                      : 0;
            if (deep) toward([240 * drifted, 246 * drifted, 253], deep);
          }
          if (rain && ground) {
            for (let k = 0; k < 3; k++) c[k] *= 0.84;
            if (d === Kind.Floor && noise(x >> 3, y >> 1, 416) < 0.2) toward(light.mid, 0.5);
          }
          if (d === Kind.Water) toward(light.mid, 0.16);
          if (light.gloom && d !== Kind.Water) toward(ash, light.gloom * (ground ? 0.72 : 0.5) * (0.8 + 0.4 * noise(x >> 1, y >> 1, 417)));
          // 구름 그림자가 들판을 비스듬히 지나간다.
          const along = x + (y - GY) * 2.2 - drift * 6;
          const over = sunny && d > 1 ? Math.sin(along / 41) + 0.7 * Math.sin(along / 17 + 2) + 0.4 * Math.sin(y / 3 + along / 29) - 0.7 : 0;
          const cloudy = 1 - clamp(Math.floor(over * 4 + BAYER[(y % 4) * 4 + (x % 4)]) / 4) * sunny * (weather === "cloud" ? 0.16 : 0.1);
          const dim = d === Kind.Far ? 1 : ground ? cloudy * shade[i] : cloudy;
          for (let k = 0; k < 3; k++)
            c[k] = c[k] * light.mul[k] * dim + lift[k] * (0.4 + 1.6 * sunward) + c[k] * warmth[k] * glow[i] * (d > 1 ? 1 : 0.25);
          const sea = d === Kind.Water || (d === Kind.Far && x > this.shore && y >= GY - SEA);
          if (orb && sea && x > this.shore && Math.abs(x - orb.x) < 3 + (y - GY + SEA) * 0.6 && noise(x >> 1, y, 418) < 0.6)
            toward(gleam, light.warm > 0.02 ? 0.75 : 0.4);
          // 해 뜰 무렵 낮게 깔린 안개.
          if (light.mist && y > GY - 14 && y < GY + 6)
            toward(light.low, light.mist * clamp(1 - Math.abs(y - GY + 3) / wisp) * (d === Kind.Far ? 0.75 : 0.45));
          for (let k = 0; k < 3; k++) out[i4 + k] = c[k];
        }
        // 위로 갈수록 투명해져 뒤의 창을 덜 가린다.
        const fade = y < FADE ? Math.min(1, Math.floor((y / FADE) ** 1.4 * 8 + BAYER[(y % 4) * 4 + (x % 4)]) / 8) : 1;
        const discCenter = light.sun;
        const disc =
          d === Kind.Sky && discCenter && !rain && !snow && Math.abs(x - discCenter.x) < 10 && Math.hypot(x - discCenter.x, y - discCenter.y) < 9;
        out[i4 + 3] = d > 1 || disc || this.solid ? 255 : (this.extra ? 0.48+fade*0.52 : fade) * 255;
      }
    }
    pen(this.canvas).putImageData(image, 0, 0);
    this.cut(out, this.bell, Kind.Bell);
    this.cut(out, this.front, Kind.Front);
    this.cut(out, this.canopy, Kind.Canopy);
  }

  /** 다 그린 배경에서 한 종류의 도트만 떼어 낸다. */
  private cut(from: Uint8ClampedArray, to: HTMLCanvasElement, kind: Kind) {
    const image = new ImageData(this.width, H);
    for (let i = 0; i < this.depth.length; i++) if (this.depth[i] === kind) image.data.set(from.subarray(i * 4, i * 4 + 4), i * 4);
    pen(to).putImageData(image, 0, 0);
  }
}
