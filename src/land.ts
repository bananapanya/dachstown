/** 땅과 건물. 무엇이 서 있는지 정하고, 하늘과 합쳐 배경 한 장을 만든다. */
import { ART, BAYER, ERAS, GY, H, TOWN, clamp, noise, pen, rgb, surface, type Era, type Piece, type Rgb } from "./art";
import { paintSky, type Light, type Weather } from "./sky";

/** 시안의 폭과, 화면이 넓거나 좁을 때 늘고 줄어드는 숲의 자리. */
const TOWN_W = 960;
const SEAM = 260;
export const LANDMARK = 4;

export type Standing = { piece: Piece; x: number; /** 서 있는 비율. 1이면 다 지어졌다. */ up: number; ruined: boolean };
/** 화면에 세울 마을. `points`와 `damage`는 보여 주는 값이라 실제와 다를 수 있다. */
export type Plan = { era: string; points: number; damage: number };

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
  private color = new Uint8ClampedArray(0);
  /** 0 하늘, 1 먼 산, 2 앞. */
  private depth = new Uint8Array(0);
  private lit = new Uint8ClampedArray(0);
  /** 불이 켜지는 어두움. 창문마다 달라 하나씩 켜진다. 0이면 불빛이 없다. */
  private when = new Float32Array(0);
  private glow = new Float32Array(0);
  private sky = new Float32Array(0);

  /** 시안의 x를 화면의 x로. */
  x(x: number) {
    return x < SEAM ? x : x + this.gap;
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
  }

  build(plan: Plan) {
    this.era = ART.eras[plan.era];
    this.standing = [];
    this.site = null;
    let next: Piece | null = null;
    let last = 0;
    for (const piece of this.era.pieces) {
      if (piece.until !== undefined && plan.points >= piece.until) continue;
      if (piece.at > plan.points) {
        if (!next || piece.at < next.at) next = piece;
        continue;
      }
      last = Math.max(last, piece.at);
      const rank = piece.breaks ?? 99;
      const ruined = rank < LANDMARK ? plan.damage >= rank : rank < 99 && plan.damage >= LANDMARK;
      const up = !ruined ? 1 : rank < LANDMARK ? 0 : (6 - plan.damage) / 3;
      this.standing.push({ piece, x: this.x(piece.x), up, ruined });
    }
    if (next && !next.back) this.site = { piece: next, x: this.x(next.x), up: (plan.points - last) / (next.at - last), ruined: false };

    this.color.fill(0);
    this.depth.fill(0);
    this.when.fill(0);
    this.glow.fill(0);
    this.ridges();
    for (const s of this.standing) if (s.piece.back) this.piece(s);
    this.blit(ART.mountain, ART.mountain.x);
    this.ground();
    this.trees(plan.era);
    // 짓는 중인 건물도 앞뒤 순서는 다 지어졌을 때와 같다.
    for (const piece of this.era.pieces) {
      const s = this.site?.piece === piece ? this.site : this.standing.find((q) => q.piece === piece);
      if (s && !piece.back) this.piece(s);
    }
  }

  private put(x: number, y: number, r: number, g: number, b: number, depth = 2) {
    if (x < 0 || x >= this.width || y < 0 || y >= H) return;
    const i = y * this.width + x;
    this.color[i * 3] = r;
    this.color[i * 3 + 1] = g;
    this.color[i * 3 + 2] = b;
    this.depth[i] = depth;
    this.when[i] = 0;
  }

  private ridges() {
    const end = 640 + this.gap;
    for (const { base, amp, scale, phase, color, lit } of ART.ridges) {
      const [dark, light] = [rgb(color), rgb(lit)];
      const height = (x: number) =>
        base + amp * (0.55 * Math.sin(x / scale + phase[0]) + 0.28 * Math.sin((x / scale) * 2.3 + phase[1]) + 0.14 * Math.sin((x / scale) * 5.1 + phase[2]) + 0.08 * Math.sin((x / scale) * 11 + phase[3]));
      for (let x = 0; x < this.width; x++) {
        const h = Math.floor(height(x) * (x < end ? 1 : Math.max(0, 1 - (x - end) / 190)));
        const edge = height(x + 2) - height(x) > -0.1;
        for (let y = GY - h; y < GY; y++) this.put(x, y, ...(y < GY - h + 2 && edge ? light : dark), 1);
      }
    }
  }

  /** 그림 한 조각. `keep`이 거짓인 도트는 비운다. */
  private blit(p: Pick<Piece, "y" | "w" | "h" | "src">, x: number, depth = 2, keep?: (i: number, up: number) => boolean, shade?: Rgb) {
    const { data, width } = TOWN;
    for (let j = 0; j < p.h; j++)
      for (let i = 0; i < p.w; i++) {
        const s = ((p.src[1] + j) * width + p.src[0] + i) * 4;
        if (!data[s + 3] || (keep && !keep(i, GY - p.y - j))) continue;
        const c: Rgb = [data[s], data[s + 1], data[s + 2]];
        if (shade) for (let k = 0; k < 3; k++) c[k] = c[k] * 0.45 + shade[k] * 0.55;
        this.put(x + i, p.y + j, ...c, depth);
      }
  }

  private piece({ piece: p, x, up, ruined }: Standing) {
    const depth = p.back ? 1 : 2;
    const tall = GY - p.y;
    if (ruined || up < 1) {
      const built = up * tall;
      if (ruined) {
        const soot = rgb("3b3034");
        this.blit(p, x, depth, (i, high) => high <= tall * (0.12 + 0.34 * noise(Math.floor((p.x + i) / 3), 1, 410)), soot);
      }
      if (built >= 1) this.blit(p, x, depth, (_, high) => high <= built);
      if (up > 0 || !ruined) this.scaffold(p, x, Math.max(built, 0), tall);
      return;
    }
    this.blit(p, x, depth);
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

  private scaffold(p: Piece, x: number, built: number, tall: number) {
    const [post, beam] = [rgb("a87a48"), rgb("e0b578")];
    const top = Math.min(tall, built + 9);
    const step = Math.max(5, Math.round(p.w / Math.max(1, Math.round(p.w / 9))));
    for (let h = 0; h < top; h++)
      for (let i = 0; i < p.w; i++) {
        if (h % 7 === 6) this.put(x + i, GY - 1 - h, ...beam);
        else if (i % step === 0 || i === p.w - 1) this.put(x + i, GY - 1 - h, ...post);
      }
  }

  private ground() {
    const { era, shore, width } = this;
    const [from, to] = [this.x(era.city[0]), this.x(era.city[1])];
    const c = (hex: string) => rgb(hex);
    const [deep, sea, foam, spark, dim] = ["3f8fb5", "4fa6c6", "7cc8da", "b9e6ee", "6bbad2"].map(c);
    const [sand, wetSand] = ["ecd9a3", "d6bf85"].map(c);
    const grass = ["8cc85e", "74b350", "5f9c47", "8a6242", "6f4d36", "b39a7a"].map(c);
    const quay = ["d9d6cf", "bdb9b1", "a19d97", "8d8983"].map(c);
    const dirt = ["d9bd86", "c2a26c"].map(c);
    const stone = ["d6cfc2", "a89f94", "c4bbae", "b8afa2"].map(c);
    const road = ["d5d9de", "b4bac3", "8b929e", "e9e4cf", "4b5160", "3e4350"].map(c);
    const flowers = ["f7f3ea", "f2a7b8", "f7d358", "c79be0"].map(c);
    const harbour = era.path === "stone" || era.path === "road";
    for (let x = 0; x < width; x++) {
      for (let y = GY; y < H; y++) {
        const d = y - GY;
        const edge = shore + 1.2 * Math.sin(x) + d * 1.1;
        let p: Rgb;
        if (x > edge) {
          p = d > 5 ? deep : d > 1 ? sea : foam;
          if (noise(Math.floor(x / 3), y, 5) < 0.13) p = d < 7 ? spark : dim;
        } else if (harbour && x > edge - 5) p = (x + d * 2) % 6 ? quay[Math.min(2, d >> 1)] : quay[3];
        else if (x > edge - 11 - d * 0.3 && d < 7) p = (x + y * 3) % 7 ? sand : wetSand;
        else {
          p = d === 0 ? grass[0] : d < 3 ? grass[1] : d < 6 ? grass[2] : d < 9 ? grass[3] : grass[4];
          if (d % 3 === 0 && d && (x * 3) % 7 < 3) p = d === 3 ? grass[1] : d === 6 ? grass[2] : grass[3];
          if (d > 6 && (x * 13 + y * 7) % 41 === 0) p = grass[5];
          if (x > from && x < to) {
            if (era.path === "dirt" && d >= 2 && d <= 4) p = (x * 5 + d * 3) % 13 ? dirt[0] : dirt[1];
            if (era.path === "stone" && d <= 4) p = d === 0 ? stone[0] : (x + (d % 2) * 2) % 4 === 0 ? stone[1] : stone[2 + (((x >> 2) + d) % 2)];
            if (era.path === "road" && d <= 7) p = d < 3 ? road[d] : d === 5 && x % 12 < 6 ? road[3] : d < 7 ? road[4] : road[5];
          }
        }
        this.put(x, y, ...p);
      }
      const paved = harbour && x > from && x < to;
      if (x > 150 && x < shore - 12 && !paved && noise(x, 0, 412) < 0.25) {
        this.put(x, GY - 1, ...grass[x % 3 ? 0 : 1]);
        if (noise(x, 1, 412) < 0.35) this.put(x, GY - 2, ...flowers[Math.floor(noise(x, 2, 412) * 3.99)]);
      }
    }
  }

  /** 빈 땅은 숲이다. 건물이 들어서는 만큼 나무가 사라진다. */
  private trees(id: string) {
    const [from, to] = [this.x(this.era.city[0]), this.x(this.era.city[1])];
    const wild = id === "camp" || id === "village";
    const density = { camp: 0.85, village: 0.65, medieval: 0.5, capital: 0.35, modern: 0.3 }[id] ?? 0.4;
    const taken = this.standing.filter((s) => !s.piece.back && s.piece.name !== "wall").map((s) => [s.x, s.x + s.piece.w]);
    if (this.site) taken.push([this.site.x, this.site.x + this.site.piece.w]);
    for (const x of [this.era.bell, ...Object.values(this.era.spots)]) taken.push([this.x(x) - 4, this.x(x) + 14]);
    if (this.era.fire) taken.push([this.x(this.era.fire[0]) - 12, this.x(this.era.fire[0]) + 20]);
    for (let n = 0; 152 + n * 9 < this.shore - 18; n++) {
      const x = 152 + n * 9 + Math.floor(noise(n, 1, 413) * 6);
      const inCity = x > from - 6 && x < to;
      if (inCity && !wild) continue;
      if (noise(n, 2, 413) > (inCity ? density * 0.5 : density)) continue;
      const deep = x < 150 + (from - 150) * 0.45;
      const kind = noise(n, 3, 413) < (deep ? 0.75 : 0.25) ? `pine${Math.floor(noise(n, 4, 413) * 4.99)}` : `tree${Math.floor(noise(n, 4, 413) * 2.99)}`;
      const [sx, sy, w, h, left, top] = ART.trees[kind];
      if (taken.some(([a, b]) => x + left < b && x + left + w > a)) continue;
      this.blit({ src: [sx, sy], w, h, y: top }, x + left);
    }
  }

  /** 땅과 하늘을 합쳐 `canvas`에 그린다. */
  compose(light: Light, weather: Weather, drift: number, rainbow: boolean) {
    const { width, color, depth, lit, when, glow, sky } = this;
    paintSky(sky, width, light, weather, drift, this.era.path === "road", rainbow);
    const image = new ImageData(width, H);
    const out = image.data;
    const lift = rgb("ff9a5a").map((v) => v * light.warm);
    const near = clamp((light.dark - 0.5) * 2);
    const warmth = [0.75, 0.5, 0.18].map((v) => v * near);
    const snow = weather === "snow";
    const white: Rgb = [243, 247, 251];
    for (let y = 0; y < H; y++)
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const d = depth[i];
        const [i3, i4] = [i * 3, i * 4];
        if (!d) for (let k = 0; k < 3; k++) out[i4 + k] = sky[i3 + k];
        else if (when[i] && light.dark > when[i]) for (let k = 0; k < 3; k++) out[i4 + k] = lit[i3 + k];
        else {
          const open = d === 2 && y > 0 && depth[i - width] !== 2;
          const covered = snow && (open || (y === GY && depth[i - width] !== 2)) && x < this.shore && noise(x, y, 414) < 0.85;
          for (let k = 0; k < 3; k++) {
            const c = covered ? white[k] : color[i3 + k];
            out[i4 + k] = c * light.mul[k] + lift[k] + c * warmth[k] * glow[i] * (d === 2 ? 1 : 0.25);
          }
        }
        // 위로 갈수록 투명해져 뒤의 창을 덜 가린다.
        const fade = y < 26 ? Math.min(1, Math.floor((y / 26) * 8 + BAYER[(y % 4) * 4 + (x % 4)]) / 8) : 1;
        out[i4 + 3] = d && y > 8 ? 255 : fade * 255;
      }
    pen(this.canvas).putImageData(image, 0, 0);
  }
}
