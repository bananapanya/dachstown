/** 땅과 건물. 무엇이 서 있는지 정하고, 테마가 그린 지형을 하늘과 합쳐 배경 한 장을 만든다. */
import { BAYER, GY, H, clamp, noise, pen, rgb, surface, type Art, type Era, type Piece, type Rgb } from "./art";
import { progress, previousDistrict } from "./construction";
import { paintSky, type Light, type Weather } from "./sky";
import type { Path } from "./state";
import { IMPACT_RUIN, reachedByWave, type Meteor } from "./meteor";

/** 시안의 폭과, 화면이 넓거나 좁을 때 늘고 줄어드는 숲의 자리. */
const TOWN_W = 960;
const SEAM = 260;
export const LANDMARK = 4;
export const FRAGMENTS = 15;
/** 수평선이 땅보다 이만큼 위에 있다. */
export const SEA = 6;
/** 하늘과 먼 풍경은 이 줄까지 옅어진다. 위쪽은 다른 창을 가리므로 마을의 윤곽만 남긴다. */
const FADE = GY - 8;
const rime = rgb("e5f1ff");
/** 앞쪽 땅의 깊이. */
export const NEAR = H - GY;

/** 닥스가 걸을 수 있는 길. 발밑 높이와 안전하게 설 수 있는 오른쪽 끝. */
export type DogRoad = { foot: (x: number) => number; right: number };
export type Standing = { piece: Piece; x: number; /** 서 있는 비율. 1이면 다 지어졌다. */ up: number; ruined: boolean };
/** 화면에 세울 마을. `points`와 `damage`는 보여 주는 값이라 실제와 다를 수 있다. */
export type Plan = { era: string; points: number; damage: number; path: Path; /** 세상이 끝나며 무너진 비율. */ ruin: number };

/** 도트가 무엇인지. 그리는 순서와 눈, 그림자, 물빛이 여기서 갈린다. */
export const enum Kind {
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
export const smooth = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));

/** 테마의 땅은 이것을 이어받아 `paint`에서 지형을 그린다. 시각, 날씨, 그림자, 눈은 모두 여기서 입힌다. */
export abstract class Land<A extends Art = Art> {
  width = 0;
  height = H;
  gap = 0;
  /** 물이 시작되는 x. 물이 없는 땅은 화면 끝이다. */
  shore = 0;
  era: Era;
  standing: Standing[] = [];
  /** 지금 짓고 있는 건물. */
  site: Standing | null = null;
  canvas = surface(1, H);
  /** 종과 앞줄 건물. 사람보다 앞에 있어 따로 그린다. */
  bell = surface(1, H);
  front = surface(1, H);
  canopy = surface(1, H);
  protected ruin = 0;
  meteors: Meteor[] = [];
  private masonry = new WeakMap<Piece, HTMLCanvasElement>();
  /** 눈이 그친 뒤에도 지붕과 나뭇가지에 남는 눈. */
  protected snowCaps = false;
  private color = new Uint8ClampedArray(0);
  private depth = new Uint8Array(0);
  protected lit = new Uint8ClampedArray(0);
  /** 불이 켜지는 어두움. 창문마다 달라 하나씩 켜진다. 0이면 불빛이 없다. */
  protected when = new Float32Array(0);
  private glow = new Float32Array(0);
  private sky = new Float32Array(0);
  private shade = new Float32Array(0);
  private silhouettes: [number, number, number, number][] = [];
  /** 다 그린 배경과, 거기서 떼어 낸 한 겹. 장면마다 새로 잡지 않고 다시 쓴다. */
  private image = new ImageData(1, H);
  private layer = new ImageData(1, H);

  constructor(protected art: A) {
    this.era = Object.values(art.eras)[0];
  }

  /** 먼 산부터 맨 앞 나무까지 지형을 그린다. `layers`는 세울 건물이며 뒷줄부터 놓여 있다. */
  protected abstract paint(plan: Plan, layers: Standing[]): void;
  dogRoad?(index: number, count: number): DogRoad | undefined;

  protected beach() {
    return this.width;
  }

  extra=0;
  /** 보통 창에서는 하늘 너머로 비칠 것이 없어 불투명하게 칠한다. */
  solid = false;
  openSky(x: number, y: number) {
    return x >= 0 && x < this.width && y >= -this.extra && y < GY && (y<0 || this.depth[y * this.width + x] === Kind.Sky);
  }

  openWater(x: number, y: number) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height && this.depth[y * this.width + x] === Kind.Water;
  }

  /** 시안의 x를 화면의 x로. */
  x(x: number) {
    return x < SEAM ? x : x + this.gap;
  }

  resize(width: number, height = H) {
    this.width = width;
    this.height = height;
    const extra = width - TOWN_W;
    this.gap = Math.round(extra > 0 ? Math.min(extra * 0.55, 420) : Math.max(extra, -40));
    this.shore = this.beach();
    const size = width * height;
    this.color = new Uint8ClampedArray(size * 3);
    this.depth = new Uint8Array(size);
    this.lit = new Uint8ClampedArray(size * 3);
    this.when = new Float32Array(size);
    this.glow = new Float32Array(size);
    this.sky = new Float32Array(size * 3);
    this.shade = new Float32Array(size);
    this.image = new ImageData(width, height);
    this.layer = new ImageData(width, height);
    for (const canvas of [this.canvas, this.bell, this.front, this.canopy]) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  get shockSpeed() { return 185; }

  shockFloor(_x: number) { return GY; }

  protected meteorTargets(): Meteor[] {
    const p = this.era.pieces.find(piece => piece.breaks === LANDMARK);
    const x = p ? Math.round(this.x(p.x) + p.w/2) : this.x(570);
    return [{ x, y: GY, delay: 0, flight: 30, radius: 22, drift: 216 }];
  }

  protected shockReached(x: number) {
    return reachedByWave(this.meteors, this.ruin, this.width, this.shockSpeed, x);
  }

  /** 충돌 때 날아갈 건물의 원래 지붕과 벽체. 낮 원화 부분만 한 번 잘라 쓴다. */
  masonryOf(piece: Piece) {
    let tile = this.masonry.get(piece);
    if (!tile) {
      const [x, y] = piece.src;
      tile = surface(piece.w, piece.h);
      pen(tile).putImageData(this.art.town, -x, -y, x, y, piece.w, piece.h);
      this.masonry.set(piece, tile);
    }
    return tile;
  }

  fragment(i: number) {
    const [from,to] = this.era.city.map(x=>this.x(x));
    return from + 10 + noise(i,1,470)*(to-from-20);
  }

  build(plan: Plan) {
    this.era = this.art.eras[plan.era];
    this.meteors = this.meteorTargets();
    this.ruin = plan.ruin;
    this.standing = [];
    this.site = null;
    const sites: Standing[] = [];

    const strikes = Array.from({length: Math.min(FRAGMENTS,Math.round(plan.ruin * FRAGMENTS / 0.55))}, (_,i)=>this.fragment(i));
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
      const directHit = this.meteors.some(m => Math.abs(m.x - middle) <= 0.5);
      const struck = rank !== LANDMARK && !directHit && strikes.some(x=>Math.abs(x-middle)<10+piece.w/2);
      const fallen = !offshore && piece.name !== "bell" && (struck || this.shockReached(middle));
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
    this.silhouettes.length = 0;
    // 짓는 중인 건물도 앞뒤 순서는 다 지어졌을 때와 같다. 멀리 있는 줄부터 그린다.
    this.paint(plan, [...older, ...this.standing, ...sites].sort((a, b) => (a.piece.lane ?? 0) - (b.piece.lane ?? 0)));
  }

  /** 도트마다 부르므로 색을 복사하지 않고 배열 그대로 받는다. */
  protected put(x: number, y: number, color: Rgb, depth: number = Kind.Thing) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return;
    const i = y * this.width + x;
    this.color[i * 3] = color[0];
    this.color[i * 3 + 1] = color[1];
    this.color[i * 3 + 2] = color[2];
    this.depth[i] = depth;
    this.when[i] = 0;
  }

  /** 돌출 지형과 건물의 발치. 빛을 합칠 때 해의 방향으로 그림자를 기울인다. */
  protected groundShadow(x: number, y: number, w: number, length: number) {
    if (y < this.height) this.silhouettes.push([x, y, w, length]);
  }

  /** 그림 한 조각. `keep`이 거짓인 도트는 비운다. */
  protected blit(
    p: Pick<Piece, "y" | "w" | "h" | "src">,
    x: number,
    depth: number = Kind.Thing,
    keep?: (i: number, j: number) => boolean,
    shade?: Rgb,
    much = 0.55,
  ) {
    const { data, width } = this.art.town;
    const c: Rgb = [0, 0, 0];
    for (let j = 0; j < p.h; j++)
      for (let i = 0; i < p.w; i++) {
        const s = ((p.src[1] + j) * width + p.src[0] + i) * 4;
        if (!data[s + 3] || (keep && !keep(i, j))) continue;
        for (let k = 0; k < 3; k++) c[k] = data[s + k];
        if (shade) for (let k = 0; k < 3; k++) c[k] += (shade[k] - c[k]) * much;
        // 절벽과 같은 깊이에서도 지붕의 윗선을 따라 눈이 쌓인다.
        if (this.snowCaps && !keep && (j < 2 || !data[s - width * 8 + 3])) {
          for (let k = 0; k < 3; k++) c[k] += (rime[k] - c[k]) * 0.86;
        }
        this.put(x + i, p.y + j, c, depth);
      }
  }

  protected piece({ piece: p, x, up, ruined }: Standing, tint?: { color: Rgb; amount: number }) {
    const lane = p.lane ?? 0;
    const foot = GY + lane;
    const depth = p.back ? Kind.Far : p.name === "bell" ? Kind.Bell : lane > 0 ? Kind.Front : Kind.Thing;
    const tall = foot - p.y;
    // 뒷줄은 공기에 묻혀 옅다.
    const haze = tint?.color ?? (lane < 0 ? rgb("b2cbd8") : undefined);
    const much = tint?.amount ?? (lane <= -9 ? 0.37 : lane < 0 ? 0.08 : 0);
    if (ruined || up < 1) {
      const built = up * tall;
      if (ruined) this.blit(p, x, depth, (i, j) => tall - j <= tall * (0.12 + 0.34 * noise(Math.floor((p.x + i) / 3), 1, 410)), rgb("3b3034"));
      if (built >= 1) this.blit(p, x, depth, (_, j) => tall - j <= built, haze, much);
      if (up > 0 || !ruined) this.scaffold(p, x, Math.max(built, 0), tall, foot, depth);
      return;
    }
    this.blit(p, x, depth, undefined, haze, much);
    if (p.lit) {
      const { data, width } = this.art.town;
      for (let j = 0; j < p.h; j++)
        for (let i = 0; i < p.w; i++) {
          const s = ((p.src[1] + p.h + j) * width + p.src[0] + i) * 4;
          const px = x + i,
            py = p.y + j;
          if (!data[s + 3] || px < 0 || px >= this.width || py < 0 || py >= this.height) continue;
          const at = py * this.width + px;
          for (let k = 0; k < 3; k++) this.lit[at * 3 + k] = data[s + k];
          this.when[at] = 0.42 + 0.4 * noise(Math.floor((p.x + i) / 4), Math.floor(py / 4), 411);
        }
    }
    for (const [gx, gy, r] of p.glows ?? []) this.addGlow(this.x(gx), gy, r);
  }

  addGlow(gx: number, gy: number, r: number) {
    for (let y = Math.max(0, gy - r); y < Math.min(this.height, gy + r + 1); y++)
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
      this.put(x + i, foot - 1, i % 5 ? post : beam, depth);
      this.put(x + i, foot, brace, depth);
    }
    const top = Math.min(tall, built + (built < 1 ? 2 : 7));
    const step = Math.max(5, Math.round(p.w / Math.max(1, Math.round(p.w / 9))));
    for (let h = 0; h < top; h++)
      for (let i = 0; i < p.w; i++) {
        if (h % 7 === 6) this.put(x + i, foot - 1 - h, beam, depth);
        else if (i % step === 0 || i === p.w - 1) this.put(x + i, foot - 1 - h, post, depth);
        else if (h >= built - 1 && i % step === Math.floor(((h % 7) * step) / 7)) this.put(x + i, foot - 1 - h, brace, depth);
      }
  }

  /** 해가 낮을수록 길어지는 건물 그림자. */
  private shadows(light: Light, weather: Weather) {
    const { shade, width, depth } = this;
    shade.fill(1);
    const low = light.sun ? clamp(1 - (GY - 11 - light.sun.y) / 30) : 0;
    const clear = light.sun && weather === "clear" ? 1 - light.gloom : 0;
    const dark = 0.86 - 0.16 * clear;
    for (const [x, y, w, length] of this.silhouettes) {
      const slant = light.sun ? clamp((x - light.sun.x) / 160, -1, 1) * (0.45 + low) : 0.2;
      const reach = Math.ceil(length * (0.5 + clear * (0.45 + low)));
      for (let j = 0; j < reach && y + j < this.height; j++) {
        const left = x + Math.round(slant * j);
        const value = 1 - (0.14 + clear * 0.16) * (1 - j / reach);
        for (let i = Math.max(0, left); i < Math.min(left + w, width); i++) {
          const at = (y + j) * width + i;
          shade[at] = Math.min(shade[at], value);
        }
      }
    }
    for (const { piece: p, x, up } of this.standing) {
      const pier = this.shore < this.width && this.x(p.x) >= this.shore - 27;
      if (p.back || up <= 0 || pier || p.y + p.h < GY + (p.lane ?? 0)) continue;
      const foot = GY + (p.lane ?? 0);
      const long = clear ? Math.min((foot - p.y) * 0.4, 3 + low * 6) : 2;
      const slant = clear ? clamp((x - light.sun!.x) / 220, -1, 1) * (0.6 + low * 2.4) : 0.5;
      for (let d = 0; d < long; d++)
        for (let i = 0; i < p.w; i++) {
          const sx = Math.round(x + i + slant * d),
            sy = foot + d;
          const at = sy * width + sx;
          if (sx < 0 || sx >= width || sy >= this.height || solid(depth[at])) continue;
          shade[at] = Math.min(shade[at], dark + (d / long) * 0.12);
        }
    }
  }

  /** 땅과 하늘을 합쳐 `canvas`에 그린다. */
  compose(light: Light, weather: Weather, drift: number, rainbow: boolean) {
    const { width, color, depth, lit, when, glow, sky, shade, image } = this;
    paintSky(sky, width, light, weather, drift, this.era.path === "road", rainbow);
    this.shadows(light, weather);
    const out = image.data;
    const lift = rgb("ff9a5a").map((v) => v * light.warm);
    const near = clamp((light.dark - 0.5) * 2) * (1 - light.gloom);
    const warmth = [0.75, 0.5, 0.18].map((v) => v * near);
    const [snow, rain] = [weather === "snow", weather === "rain"];
    const sunny = weather === "clear" || weather === "cloud" ? (1 - light.dark) * (1 - light.gloom) : 0;
    const ash = rgb("5b4f4a");
    const c: Rgb = [0, 0, 0];
    const snowy: Rgb = [0, 0, 253];
    const toward = (to: Rgb, t: number) => {
      for (let k = 0; k < 3; k++) c[k] += (to[k] - c[k]) * t;
    };
    // 낮게 뜬 해나 달이 바다에 드리우는 빛기둥.
    const orb = light.warm > 0.02 ? light.sun : light.dark > 0.8 ? light.moon : null;
    const gleam = light.warm > 0.02 ? rgb("ffc27a") : rgb("c9d6f4");
    for (let x = 0; x < width; x++) {
      const sunward = light.sun ? clamp(1 - Math.abs(x - light.sun.x) / (width * 0.5)) : 0;
      const wisp = 5 + 3 * Math.sin((x + drift * 3) / 29) + 2 * Math.sin((x - drift * 2) / 11);
      for (let y = 0; y < this.height; y++) {
        const i = y * width + x;
        const d = depth[i];
        const i3 = i * 3,
          i4 = i * 4;
        if (d === Kind.Sky) for (let k = 0; k < 3; k++) out[i4 + k] = sky[i3 + k];
        else if (when[i] && light.dark > when[i] && !light.gloom) for (let k = 0; k < 3; k++) out[i4 + k] = lit[i3 + k];
        else {
          for (let k = 0; k < 3; k++) c[k] = color[i3 + k];
          const ground = d === Kind.Grass || d === Kind.Floor;
          const top =
            solid(d) &&
            y > 1 &&
            (!solid(depth[i - width]) || depth[i - width] < d || !solid(depth[i - width * 2]) || (y > 2 && !solid(depth[i - width * 3])));
          if ((snow || (this.snowCaps && top)) && x < this.shore + 20) {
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
            if (deep) {
              snowy[0] = 240 * drifted;
              snowy[1] = 246 * drifted;
              toward(snowy, deep);
            }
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
    this.cut(this.bell, Kind.Bell);
    this.cut(this.front, Kind.Front);
    this.cut(this.canopy, Kind.Canopy);
  }

  /** 다 그린 배경에서 한 종류의 도트만 떼어 낸다. */
  private cut(to: HTMLCanvasElement, kind: Kind) {
    const [from, layer] = [this.image, this.layer].map(({ data }) => new Uint32Array(data.buffer));
    for (let i = 0; i < layer.length; i++) layer[i] = this.depth[i] === kind ? from[i] : 0;
    pen(to).putImageData(this.layer, 0, 0);
  }
}
