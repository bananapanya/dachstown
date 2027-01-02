import drawing from "./art.json";
import { GY, H, clamp, mix, noise, rgb } from "../../art";
import { FRAGMENTS, Kind, Land, type Plan, type Standing } from "../../land";
import type { Meteor } from "../../meteor";
import { season } from "../../season";
import { theme } from "../../theme";
import { Mason } from "./city";
import type { Facade, imperial } from "./facades";
import { bridgePost, bridgePostAt, campaign, siegeMeteors } from "./campaign";
import { along, dogRoad, lowlandFront, lowlandLanes, lowlandY, route, routes, type Route } from "./routes";

const snow = ["6683ae", "90b4d2", "b9daeb", "eefafa"].map(rgb);
const ash = ["513653", "81506a", "ad6571", "d38674"].map(rgb);
const meadow = ["466551", "5e8058", "83a060", "acb976"].map(rgb);
const waste = ["522c41", "743745", "944743", "b25b43"].map(rgb);
const basalt = ["412937", "58333d", "704147", "864e4b", "a35c50"].map(rgb);
const shale = ["3f414e", "525461", "636171", "7a7475", "968b7e"].map(rgb);
const townHaze = rgb("968c80");
const fortressHaze = rgb("555d9a");
const hedge = ["395348", "4e714e", "759653", "a6b468"].map(rgb);
const paving = ["7e7262", "958369", "ab987c", "bba88a", "ccbd9e"].map(rgb);
const cliff = ["242439", "3c3955", "534969", "726181", "9d8992", "d3b496"].map(rgb);
const granite = ["29273f", "554862", "8b7a87", "c8bdb3", "ffedc9"].map(rgb);
const lumber = ["372034", "603137", "955339", "d7914b", "ffcb79"].map(rgb);
const water = ["182644", "253862", "27507a", "407b9e", "70b7ca"].map(rgb);
const leaves = ["163c47", "185355", "227261", "47a168", "96c967"].map(rgb);
const autumn = ["49243b", "863749", "bf4b32", "e58631", "ffc052"].map(rgb);
const blossom = ["874966", "b96180", "e685a2", "f6a7bb", "ffc8d3", "ffe1df"].map(rgb);
const maple = ["682845", "9d3c3b", "c95631", "eb7930", "f9a747", "ffda75"].map(rgb);
const frost = ["263c59", "3b5874", "7899b9", "bfd5e7", "ecf7ff"].map(rgb);
const drifts = ["879abb", "aabed5", "c6d9e9", "e3eef5"].map(rgb);
const packed = ["c2c6d1", "aea6aa", "96878c", "7a7081"].map(rgb);
const coldAsh = ["5c4057", "875966", "a2767d", "cba8a4"].map(rgb);
const newGrass = ["456352", "648c58", "95b769", "bccb83"].map(rgb);
const stubble = ["614e42", "907044", "b18a48", "d6ac5d"].map(rgb);
const wine = ["32243c", "512942", "7a354b", "a04a54", "c37160"].map(rgb);
const plaza = ["433349", "604456", "765261", "936975", "ba857a"].map(rgb);
const char = ["21182e", "442338", "603246", "a7433d", "e36339"].map(rgb);
const path = ["eac687", "cf9c65", "bc8759", "996048"].map(rgb);
const cinder = ["b05e52", "9e5147", "8b4244", "6d3642"].map(rgb);

/** 강과 건물의 도트 크기를 유지하고 거점 사이를 벌린다. */
export class Basin extends Land {
  fronts = [0, 0, 0];
  stage = 0;
  imperialCity = false;
  chapel: { u: number; y: number; dark: boolean } | null = null;
  grainStops: { farm: number; delivery: number } | null = null;
  post: ReturnType<typeof bridgePost> = null;
  get postX() { return this.x(bridgePostAt); }
  readonly workplaces: { kind: "smithy" | "mill" | "barn" | "target"; x: number; y: number }[] = [];
  lanes!: ReturnType<typeof lowlandLanes>;
  links: Route[] = [];
  private alleys: Int16Array[] = [];
  tracks!: ReturnType<typeof routes>;

  private grass = meadow;
  private foliage = leaves;

  override x(x: number) {
    return Math.round((x * this.width) / 960);
  }

  override get shockSpeed() { return this.width / 13; }

  override shockFloor(x: number) { return this.roadY(x); }

  protected override meteorTargets(): Meteor[] {
    return siegeMeteors.map(({ name, ...orbit }) => {
      const building = this.era.pieces.find(p => p.name === name);
      // 다른 시대에서 엔딩을 미리 봐도 마지막 시대의 세 터가 착탄점이 된다.
      const site = building ?? this.art.eras.siege.pieces.find(p => p.name === name)!;
      return { ...orbit, x: this.x(site.x) + Math.round(site.w / 2), y: site.y + site.h, building };
    });
  }

  override fragment(i: number) {
    // 왕국 전체를 열다섯 구역으로 나누고 서로 먼 구역을 번갈아 때린다.
    return Math.round(this.width * (((i * 7) % FRAGMENTS) + 0.25 + 0.5 * noise(i, 1, 470)) / FRAGMENTS);
  }

  override dogRoad(index: number, count: number) {
    return dogRoad(this.lanes, this.height, this.crossing, index, count);
  }

  get crossing() {
    return this.x(601);
  }

  river(y: number) {
    // 폭포 아래 소에서 바위턱을 돌아 다리 밑으로, 오른쪽 앞에서 넓어진다.
    const t = clamp((y - 39) / 44);
    const bend = 30 * Math.cos(t * 5.6) - 5 + 29 * t;
    const d = Math.max(0, y - (H - 1));
    const meander = d * 0.93 - d * d * 0.02 + 8 * Math.sin(d / 10);
    const shallows = Math.sin(d * Math.PI / 48) ** 2;
    return {
      middle: this.crossing + Math.round(bend + this.x(meander)),
      radius: Math.round(6 + 24 * t * t + 6 * Math.exp(-(((t - 0.19) * 12) ** 2))
        + this.x(d * 0.08) - 17 * shallows),
    };
  }

  roadY(x: number) {
    const u = x - this.crossing;
    const t = clamp(1 - (Math.abs(u) - 37) / 32);
    const s = (x * 960) / this.width;
    // 고갯마루에서 분지로 내려와 언덕의 앞쪽을 돌아간다.
    const valley = 60 + 8 * Math.sin((s - 110) / 32) + 3 * Math.cos(s / 13) - 5 * Math.cos(s / 71);
    return Math.round(valley * (1 - t) + (61 + 0.245 * u - 4 * Math.max(0, 1 - (u / 37) ** 2)) * t);
  }

  footing(x: number, i: number) {
    if (i >= 3) return this.lanes[i - 3].foot(x) - GY;
    if (i === 1) return this.roadY(x) - GY;
    if (i === 0) return Math.round(42 + 4 * Math.sin((x - this.fronts[0] + 12) / 20)) - GY;
    return Math.round(75 + 3 * Math.sin((x - this.fronts[2] + 17) / 17)) - GY;
  }

  /** 능선이 뒤로 휘는 풀밭. 절벽의 돌기둥마다 햇빛이 닿는 면이 다르다. */
  private shelf(cx: number, level: number, rx: number, drop: number, evil: boolean, seed: number) {
    const colors = evil ? char : this.foliage;
    const rocks = evil ? ash : cliff;
    for (let u = -rx; u <= rx; u++) {
      const x = cx + u;
      const arc = Math.sqrt(Math.max(0, 1 - (u / rx) ** 2));
      const crack = noise(x >> 2, seed, 88);
      const top = Math.round(level - arc * 5 + (1 - arc) * drop * 0.73 + Math.sin(u * 0.12) * 1.6 + crack * 2);
      const lip = top + Math.round(3 + arc * 5 + 1.8 * Math.sin(u / 9));
      const bottom = lip + Math.round(arc * drop * (0.75 + crack * 0.24));
      for (let y = top; y <= bottom; y++) {
        const d = y - lip;
        const n = noise(x >> 1, y >> 1, seed);
        const cleft = Math.floor((u + 0.19 * d + noise(x >> 3, seed) * 5) / 5);
        const facet = noise(cleft, seed);
        const light = clamp(Math.floor(facet * 3.1 + (d < 3 ? 0.9 : 0) + n * 0.6 - d / (drop + 1)), 0, 3);
        const stone = evil ? (light === 0 ? char[0] : light === 1 ? char[1] : rocks[light - 2]) : rocks[light];
        const moss = colors[d === 0 ? 1 : d === -1 ? 4 : 2 + Number(n > 0.55)];
        this.put(x, y, (d > 0 ? stone : moss), Kind.Thing);
      }
      if ((u + seed) % 13 === 0 && arc > 0.35) this.tree(x, top + 2, Math.floor(5 + crack * 10), evil, Kind.Thing);
    }
  }

  /** 양쪽 절벽이 겹친 고갯길. 바위 뒤로 들어간 부대가 아래쪽 틈으로 빠져나온다. */
  private pass() {
    const { ridge, gorge } = this.tracks;
    const [topX, topY] = ridge.points[0],
      [mouth] = gorge.points[0];
    this.shelf(topX - 8, topY, 49, 32, true, 17);
    this.shelf(topX - 43, topY + 14, 41, 24, true, 24);
    this.shelf(mouth - 43, 22, 34, 27, false, 71);
    this.shelf(mouth + 5, 33, 31, 16, true, 37);
    this.shelf(mouth - 2, 13, 19, 17, true, 22);
    if (this.stage < 3) this.trail(this.tracks.reserves, 2);
    this.trail(ridge, 1);
    this.trail(gorge, 2);
    // 철문 안쪽에서 나오는 부대는 뒤쪽 바위의 그림자에서 출발한다.
    for (let u = -8; u <= 8; u++) {
      const h = Math.round(Math.sqrt(64 - u * u) * 1.3) + 2;
      for (let j = 0; j < h; j++) {
        const color = j > h - 3 ? cliff[2] : Math.abs(u) === 5 && j > 1 && j < 5 ? char[4] : char[0];
        this.put(mouth + u, 24 - j, color, Kind.Thing);
      }
    }
    // 좁은 절벽 뒤로 사라졌다가 고갯길로 다시 나온다.
    for (const [x, y, r] of [
      [mouth - 30, 40, 11],
      [mouth + 5, 37, 10],
      [topX - 46, 29, 9],
    ]) {
      for (let i = -r; i <= r; i++) {
        const h = Math.round((1 - Math.abs(i / r)) * (r + 6) + noise(i >> 1, x) * 3);
        for (let j = 0; j < h; j++) this.put(x + i, y - j, cliff[j === h - 1 ? 4 : i < 0 ? 2 : 0], Kind.Front);
      }
    }
  }

  private trail(track: Route, r: number) {
    for (let k = 0; k <= Math.ceil(track.length * 2); k++) {
      const p = along(track, k / (track.length * 2));
      const x = Math.round(p.x),
        y = Math.round(p.y);
      const half = r + Math.floor(Math.max(0, y - 20) / 18);
      const dry = x > this.fronts[0];
      const palette = dry ? cinder : season === "winter" ? packed : path;
      for (let j = -half; j <= half + 2; j++) {
        for (let i = -r; i <= r; i++) {
          const grain = noise(x + i, y + j, 9);
          if (Math.abs(j) > half && grain < 0.35) continue;
          const c = j >= half ? (dry ? char : cliff)[grain > 0.65 ? 2 : 1] : palette[Math.floor(grain * 2.99)];
          this.put(x + i, y + j, c, Kind.Thing);
        }
      }
    }
  }

  private ravine() {
    const cx = this.crossing;
    // 서로 다른 높이의 절벽. 물길 쪽 단면은 어둡게, 바깥 능선에는 이끼를 그린다.
    for (const side of [-1, 1]) {
      for (let i = 79; i >= 0; i--) {
        const x = cx + 25 + side * (i + 6);
        const high = side < 0 ? 17 : 12;
        const top = high + Math.floor(i * 0.4 + 3 * Math.sin(i / 6) + noise(i >> 2, side) * 6);
        const end = 47 + Math.round(4 * Math.cos(i / 9) + i * 0.1);
        for (let y = top; y < end; y++) {
          const ledge = y - top;
          const f = noise(Math.floor((i + y * 0.16) / 5), side * 2);
          const dark = Number(side === -1) + Number(ledge > 8) + Number(ledge > 18);
          const rock = cliff[clamp(2 + Math.floor(f * 3) - dark + Number(i % 6 === 2), 0, 5)];
          const turf = x > this.fronts[0] ? char : this.foliage;
          this.put(x, y, (ledge < 3 ? turf[4 - ledge] : rock), Kind.Thing);
        }
        if (i % 8 === 4) this.tree(x, top, Math.floor(4 + noise(i, side) * 10), x > this.fronts[0], Kind.Thing);
      }
    }
    for (let y = 21; y < 48; y++) {
      const fall = y - 21;
      const r = 5 + Math.floor(fall / 9);
      for (let i = -r; i <= r; i++) {
        const edge = Math.abs(i) === r;
        this.put(cx + 25 + i, y, (edge ? water[1] : water[2 + Math.floor(noise(i, 7) * 2.99)]), Kind.Water);
      }
    }
  }

  private bridge(broken: boolean) {
    // 먼 쪽이 높은 경사로. 아치 아래로 물을 보이고 앞 난간만 발끝을 가린다.
    const stone = this.stage >= 3;
    const mat = stone ? granite : lumber;
    for (let u = -37; u <= 37; u++) {
      const x = this.crossing + u;
      const y = this.roadY(x);
      const edge = Math.abs(u);
      if (broken && edge < 21) {
        // 가운데 아치는 강으로 꺼지고 양 끝에 끊어진 교각과 떨어진 석재가 남는다.
        if (edge >= 16 || (edge >= 8 && u % 7 === 0)) {
          this.put(x, y + 11 + (edge % 3), granite[2], Kind.Front);
          this.put(x, y + 12 + (edge % 3), granite[0], Kind.Front);
        }
        continue;
      }
      const post = (u + 36) % 12 === 0;
      const pier = edge >= 22 && edge < 28;
      const keel = stone ? Math.round(3 + 10 * Math.min(1, edge / 22) ** 3) : 3;
      const wall = stone ? (edge > 28 ? 4 : keel) : pier ? 11 : 3;
      for (let j = 0; j < wall; j++) {
        const course = Math.floor(j / 3);
        const seam = (u + 39 + course * 3) % 6 === 0;
        const shade = stone
          ? j === wall - 1 ? 3 : j === wall - 2 || seam ? 1 : 2
          : j === 0 ? 2 : pier && (u + 37) % 4 === 1 ? 2 : 0;
        this.put(x, y + 4 + j, mat[shade], Kind.Front);
      }
      for (let j = -4; j <= 3; j++) {
        const joint = (u + 37 + Math.floor((j + 5) / 3)) % (stone ? 5 : 3) === 0;
        const value = j === 3 || j === -4 ? 4 : j === 2 || j === -3 ? 1 : joint ? 2 : 3;
        this.put(x, y + j, mat[value], j >= 2 ? Kind.Front : Kind.Floor);
      }
      for (const side of [-1, 1]) {
        const at = y + side * 4;
        const kind = side === 1 ? Kind.Front : Kind.Thing;
        if (post) for (let k = 0; k <= 7; k++) this.put(x, at - k, mat[k === 7 ? 4 : 0], kind);
        if (edge <= 36) this.put(x, at - 4, mat[2], kind);
      }
    }
  }

  private banks(layers: Standing[]) {
    // 서로 겹친 석축과 계단이 성문에서 길로 내려온다.
    for (const { piece: p, x, up } of layers) {
      if (!up || !["gate", "vault", "mine", "fort", "keep", "castle", "throne", "tree", "canopy", "sanctum"].includes(p.name))
        continue;
      const foot = 58 + (p.lane ?? 0);
      const mid = x + (p.w >> 1);
      for (let j = 0; j < 9; j++) {
        for (let a = -6; a < p.w + 6; a++) {
          const u = x + a;
          const distance = Math.abs(u - mid);
          const maxH = Math.max(3, Math.min(this.roadY(u) - foot - 3, 9));
          if (j > maxH || distance > p.w * 0.53 + 4 - Math.abs(j - 4) || noise(u, 5) * 2 + maxH - distance * 0.03 < j) continue;
          const step = distance < 5 + j * 0.78;
          const facet = noise((u + (j % 3)) >> 2, j >> 2);
          const c = step ? granite[2 + (j % 2)] : j === 0 ? cliff[4] : cliff[1 + Math.floor(facet * 2.8)];
          this.put(u, foot + j, c, Kind.Thing);
        }
      }
    }
    for (let i = 0; i < 10; i++) {
      const x = this.crossing - 10 + i * 7;
      const y = GY + this.footing(x, 2);
      for (let u = -3; u <= 3; u++) {
        const j = Math.abs(u) === 3 ? 1 : 0;
        this.put(x + u, y + j, granite[(i % 3) + 1], Kind.Thing);
        this.put(x + u, y + j + 1, cliff[0], Kind.Thing);
      }
    }
  }

  private copse() {
    const [origin] = this.tracks.woods.points[0];
    if (Math.abs(origin - this.crossing) > 65) this.trail(this.tracks.woods, 1);
    // 매복한 부대가 숲을 빠져나오면서 잎사귀 사이로 조금씩 드러난다.
    for (let i = 0; i < 14; i++) {
      const x = Math.round(origin - 14 + noise(i, 3) * 36);
      const y = 64 + Math.round(noise(i, 4) * 15);
      const h = 14 + Math.round(noise(i, 8) * 18);
      this.tree(x, y, h, false, i % 3 === 1 ? Kind.Canopy : Kind.Thing);
    }
    for (let i = 0; i < 12; i++) {
      const x = Math.round(this.fronts[2] + 49 + noise(i, 80) * 27);
      if (Math.abs(x - this.crossing) > 68) this.tree(x, 81 - (i % 7), 12 + Math.floor(noise(i, 6) * 13), true, Kind.Canopy);
    }
  }

  private outskirts() {
    // 앞쪽을 파고드는 침엽수 무리와 뾰족한 바위, 부러진 창.
    for (let i = 0; i < this.width; i += 103) {
      const x = i + Math.floor(34 * noise(i, 4));
      if (Math.abs(x - this.crossing) < 80 || Math.abs(x - this.fronts[2]) < 85) continue;
      const evil = x > this.fronts[2];
      for (let j = 0; j < 7; j++) {
        const u = x + j * 5;
        const y = 83 - Math.round(8 * Math.sin(j * 0.51));
        const h = Math.round(8 + noise(u, 5) * 18);
        if (!evil && j % 3 === 0) this.tree(u, y, h, false, Kind.Canopy);
        if (evil && j % 3 === 1) {
          for (let k = 0; k < h; k++) this.put(u + (k >> 2), y - k, (k > h - 3 ? granite[3] : char[0]), Kind.Canopy);
          for (let k = 0; k < 6; k++) this.put(u + 1 - k, y - h + 4 + (k >> 1), char[4], Kind.Canopy);
        }
        for (let a = -4; a <= 4; a++) {
          const top = y + Math.round(Math.abs(a) * 0.55);
          for (let b = top; b < 84; b++) this.put(u + a, b, (evil ? char : this.foliage)[b === top ? 3 : a < 0 ? 1 : 0], Kind.Canopy);
        }
      }
    }
  }

  private mountain(cx: number, top: number, r: number, enemy: boolean, far: boolean) {
    const colors = enemy ? ash : snow;
    const haze = far ? colors.map((c) => mix(c, rgb(enemy ? "ffd0a4" : "d8e9ff"), 0.46)) : colors;
    for (let i = -r; i <= r; i++) {
      const x = cx + i;
      const ridge = Math.abs(i) / r;
      const y0 = top + Math.floor((54 - top) * ridge + noise(x >> 1, cx) * 3 + 2 * Math.sin(i / 6));
      for (let y = y0; y < 56; y++) {
        const side = i + Math.sin(y / 3) * 2 + (y - top) * 0.16;
        const slope = noise(Math.floor((i + (y - top) * (side < 0 ? 1 : -0.76)) / 4), cx);
        const ice = !enemy && y < top + 7 + slope * 8 - ridge * 10;
        const light = (side < 0 ? 1 : 0) + Number(slope > 0.59) + Number(ice);
        this.put(x, y, haze[light], Kind.Far);
      }
    }
  }

  private tree(x: number, y: number, height: number, enemy: boolean, depth: Kind) {
    const evergreen = season === "autumn" && noise(x, y, 74) < 0.54;
    const colors = enemy ? char : evergreen ? leaves : this.foliage;
    // 전나무 사이의 활엽수는 봄과 가을에 넓은 수관이 드러난다.
    if (!enemy && depth !== Kind.Far && height >= 10 && (season === "spring" || season === "autumn") && noise(x, y, 75) < 0.46) {
      this.crown(x, y, height, depth);
      return;
    }
    const trunk = enemy ? char[0] : rgb("4d3240");
    for (let j = 0; j < height; j++) {
      const lean = enemy ? Math.round(1.4 * Math.sin(j / 3)) : 0;
      this.put(x + lean, y - j, trunk, depth);
      if (j < height * 0.48) this.put(x + lean + 1, y - j, colors[1], depth);
      if (j < 3) continue;
      if (enemy) {
        if (j % 6 === 0) {
          const sign = j % 12 ? -1 : 1;
          for (let k = 1; k < 6; k++) this.put(x + lean + sign * Math.min(k, 4), y - j - k + (k >> 1), colors[1], depth);
        }
      } else {
        const r = Math.floor((height - j) * 0.29 + ((height - j) % 5) * 0.57);
        for (let i = -r; i <= r; i++) {
          const value =
            (i < 0 ? 1 : 0) + Number(noise(x + i, j) > 0.63) + Number(j > height * 0.7) + Number((height - j) % 5 === 0);
          const cap = season === "winter" && ((height - j) % 5 < 2 || j >= height - 3);
          this.put(x + i, y - j, colors[cap ? 3 + Number(i < 0) : value], depth);
        }
      }
    }
  }

  /** 성과 산기슭에서 두 갈래로 내려오는 길. 아래쪽 길은 농가를 거쳐 여울에서 합류한다. */
  private approaches() {
    const tracks = [
      [
        [92, this.roadY(this.x(92))],
        [86, 76],
        [104, 89],
        [155, lowlandY(155, false)],
        [187, 129],
        [173, 142],
        [132, lowlandY(132, true)],
      ],
      [
        [391, this.roadY(this.x(391))],
        [371, 88],
        [371, 99],
        [338, 119],
        [351, 135],
        [412, lowlandY(412, true)],
      ],
      [
        [824, this.roadY(this.x(824))],
        [815, 88],
        [801, 99],
        [769, lowlandY(769, false)],
        [756, 124],
        [783, 139],
        [814, lowlandY(814, true)],
      ],
    ];
    this.links = tracks.map((points) => route(points.map(([u, y]) => [this.x(u), y])));
    for (const r of this.links) {
      for (let k = 0; k <= r.length; k++) {
        const p = along(r, k / r.length);
        const x = Math.round(p.x),
          y = Math.round(p.y);
        const palette = x >= lowlandFront(this.fronts[2], this.width, y) ? cinder : season === "winter" ? packed : path;
        for (let j = -2; j <= 2; j++) {
          for (let i = -5; i <= 5; i++) {
            const n = noise((x + i) >> 2, (y + j) >> 1, 3);
            if (i * i + 4 * j * j < 15 + n * 14) this.put(x + i, y + j, palette[1 + Math.floor(n * 2.8)], Kind.Floor);
          }
        }
      }
    }
  }

  /** 밭이 사면을 따라 비스듬히 내려오고 둑에는 나무 울타리가 선다. */
  private field(u: number, y: number, span: number, rows: number, vegetable = false) {
    const grain = (season === "spring" ? ["526038", "82913e", "bacc54", "e4e889"] : ["854a33", "b57233", "e6aa43", "ffe186"]).map(
      rgb,
    );
    const w = this.x(span);
    const crop = season === "winter" ? drifts : vegetable ? hedge : grain;
    for (let j = 0; j < rows; j++) {
      const left = this.x(u) - Math.round(j * 1.1);
      for (let i = 0; i < w; i++) {
        const x = left + i;
        const foot = y + j + Math.round((i / w) * 4);
        const n = noise(i, j, u);
        const ridge = (i + (j >> 2)) % 6;
        const edge = j === rows - 1 || i === 0 || i === w - 1;
        const bare = edge || !ridge || (vegetable && (ridge < 2 || j % 4 === 0));
        this.put(x, foot, bare ? (season === "winter" ? drifts[0] : grain[0]) : crop[ridge < 3 ? 1 : 2], Kind.Grass);
        if (!bare && ridge > 1 && n > 0.42) this.put(x, foot - 1, crop[n > 0.77 ? 3 : 2], Kind.Grass);
        if (j !== rows - 1) continue;
        this.put(x, foot - 2, lumber[1], Kind.Front);
        if (i % 11 === 0) for (let k = 0; k < 5; k++) this.put(x, foot - k, lumber[k === 4 ? 4 : 0], Kind.Front);
      }
    }
  }

  get springX() {
    return this.x(193);
  }

  /** 숲의 바위턱에서 흘러내리는 물. 두 행군로 사이의 움푹 팬 곳에 고인다. */
  private spring() {
    const x = this.springX;
    const stream = ["294954", "36606a", "467d83", "72a5a1", "a5c4b8"].map(rgb);
    for (let j = -8; j <= 8; j++) {
      const center = x + Math.round(5 * Math.cos(j / 3));
      const span = Math.round(this.x(19) * Math.sqrt(1 - (j / 8) ** 2));
      for (let i = -span - 3; i <= span + 3; i++) {
        const px = center + i, y = 130 + j;
        const n = noise(px >> 1, y >> 1);
        const edge = Math.abs(i) - span + Math.floor(3 * n);
        if (edge > 3) continue;
        if (edge >= 0) {
          this.put(px, y, edge === 0 ? shale[1] : n < 0.5 ? hedge[2] : shale[j > 0 ? 4 : 2], Kind.Front);
        } else {
          const glint = noise((px + j) >> 2, y);
          this.put(px, y, stream[edge === -1 ? 0 : glint > 0.86 ? 3 : glint > 0.42 ? 2 : 1], Kind.Water);
        }
      }
    }
    for (let i = -8; i <= 8; i++) {
      const drop = Math.round(15 - Math.abs(i) * 0.5 + 2 * noise(i, x));
      for (let j = 0; j <= drop; j++) {
        const px = x + i - Math.floor(j / 5), y = 112 + j;
        const bank = Math.abs(i) > 3 + Math.floor(j / 10);
        const stone = shale[Math.floor(noise(i >> 1, j >> 2) * 4)];
        const c = j === 0 || j === drop ? 4 : 1 + Math.floor(noise(i, j >> 2) * 3);
        this.put(px, y, bank ? (j < 2 ? hedge[1] : stone) : stream[c], Kind.Front);
      }
    }
    for (const dx of [-14, -10, 12]) {
      for (let i = 0; i < 5; i++) {
        const h = Math.floor(noise(i, dx) * 5) + 2;
        for (let j = 0; j < h; j++) this.put(x + dx + i, 136 - j, j === h - 1 ? paving[4] : hedge[i % 3], Kind.Front);
      }
    }
  }

  /** 돌출된 고지의 윗면을 깎아 광장을 만들고 비탈 쪽에는 암반 단면을 드러낸다. */
  private crag(u: number, level: number, radius: number, drop: number, tilt: number, paved: boolean) {
    const cx = this.x(u),
      w = this.x(radius);
    const enemy = cx > lowlandFront(this.fronts[2], this.width, level);
    const stone = enemy ? basalt : shale;
    const turf = enemy ? (season === "winter" ? coldAsh : waste) : this.grass;
    for (let i = -w; i <= w; i++) {
      const x = cx + i,
        t = i / w,
        a = Math.abs(t);
      if (x < 0 || x >= this.width) continue;
      const n = noise(x >> 2, u);
      const lip = level + Math.round(t * tilt - a ** 3 * 7 + 2 * n + Math.sin(i / 11));
      const depth = Math.round(drop * Math.sqrt(1 - t * t) * (0.78 + 0.25 * n));
      const top = Math.floor(7 * (1 - a ** 3));
      for (let d = -top; d < depth; d++) {
        const y = lip + d;
        // 행군로가 절벽을 가로지르는 곳은 길을 남기고 발밑에 좁은 돌턱을 댄다.
        const road = y < 128 ? this.alleys[0][x] : this.alleys[1][x];
        if (Math.abs(y - road) <= 3) continue;
        if (y === road + 4) {
          this.put(x, y, stone[x % 6 ? 3 : 1], Kind.Front);
          continue;
        }
        const crack = Math.floor((i + d * 0.24 + n * 3) / 6);
        const facet = noise(crack, u);
        const fleck = noise(x >> 1, y >> 1, 18);
        const c = clamp(Math.floor(facet * 3 + 1.8 - (d / drop) * 2 + fleck * 0.7), 0, 4);
        let color = stone[c];
        if (d < 0) {
          const worn = noise(x >> 3, y >> 2, u);
          if (d < -1 && worn + fleck * 0.5 < 0.58) continue;
          color = paved && worn > 0.5 ? (enemy ? basalt : paving)[fleck > 0.65 ? 3 : 2] : turf[1 + Number(fleck > 0.32)];
        } else if (d < 1 || d > depth - 3) color = stone[1];
        else if (d < 11 * n - 2 && fleck > 0.23) color = turf[1 + Number(fleck > 0.74)];
        if (d > 0 && depth - d < n * 5) continue;
        this.put(x, y, color, Kind.Front);
      }
      this.groundShadow(x, lip + depth, 1, 4);
    }
  }

  /** 비탈을 따라 휘는 성문 계단. */
  private stairs(from: number, y: number, to: number, end: number, width: number, evil: boolean) {
    const colors = evil ? plaza : paving;
    for (let j = 0; j <= end - y; j++) {
      const mid = this.x(from + (to - from) * (j / (end - y)));
      const w = width + Math.round(j * 0.16);
      for (let i = -w; i <= w; i++) {
        const rim = Math.abs(i) >= w - 2;
        const c = rim ? (Math.abs(i) === w ? 1 : 3) : j % 2 ? 2 : 3;
        this.put(mid + i, y + j - (rim ? 2 : 0), colors[c], Kind.Thing);
      }
    }
  }

  frontDistance(u: number, y: number) {
    return lowlandFront(this.fronts[2], this.width, y) - this.x(u);
  }

  get marketOpen() {
    return this.frontDistance(383, 127) > 53;
  }

  /** 성문 아래로 내려가는 상가와 성벽. 한 블록 안에서도 처마와 기단의 높이를 달리한다. */
  private districts(plan: Plan) {
    const margin = (u: number, y: number) => this.frontDistance(u, y);
    const fallen = (u: number) => plan.damage >= 3 || this.shockReached(this.x(u));

    const mason: Mason = new Mason(
      (x, y, color, light) => {
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
        // 앞 지붕으로 뒷골목을 가리되 교전 지점은 비워 둔다.
        const hides = this.lanes.some(
          ({ center }, i) => Math.abs(x - center) > 52 && this.alleys[i][x] + 5 < mason.foot && y <= this.alleys[i][x] + 3,
        );
        this.put(x, y, color, hides ? Kind.Canopy : Kind.Front);
        if (light) {
          const i = y * this.width + x;
          this.when[i] = 0.48 + 0.68 * noise(x >> 2, mason.foot);
          this.lit.set(light, i * 3);
          if (x % 2 && y % 4 === 0) this.addGlow(x, y, 3);
        }
      },
      (x, y, w, d) => this.groundShadow(x, y, w, d),
    );

    const landmark = (name: keyof typeof drawing.buildings, u: number, foot: number) => {
      const tile = drawing.buildings[name],
        x = this.x(u) - (tile.w >> 1);
      const ruined = fallen(u);
      this.groundShadow(x, foot, tile.w, 6);
      this.piece(
        {
          x,
          up: ruined ? 0 : 1,
          ruined,
          piece: {
            name,
            x: u,
            lane: foot - GY,
            y: foot - tile.h,
            at: 0,
            w: tile.w,
            h: tile.h,
            src: [tile.src[0], tile.src[1]],
            lit: tile.lit ? 1 : undefined,
          },
        },
        { color: townHaze, amount: name === "market" || name === "stalls" ? 0.34 : 0.21 },
      );
      if (tile.lit && !ruined) this.addGlow(this.x(u), foot - 4, 6);
    };
    const outpost = (name: keyof typeof imperial, u: number, y: number, mirrored = false) => {
      if (!fallen(u) && margin(u, y) < -55) mason.facade(name, this.x(u), y, mirrored);
    };
    const house = (u: number, y: number, floors: number, style: number, shop = false) => {
      const gap = margin(u, y);
      if (fallen(u) || Math.abs(gap) < 47) return;
      if (gap < 0 && y < 168) {
        if (gap > -75) return landmark("tent", u, y);
        return outpost(shop ? "bazaar" : floors > 1 ? "manor" : "tenement", u, y, style % 2 === 1);
      }
      if (this.stage === 0 && gap > 0 && style % 2) return landmark("tent", u, y);
      if (gap > 0 && floors === 1 && !shop) {
        const roof = style === 1 ? "home" : u % 3 === 0 ? "grange" : "cabin";
        return landmark(roof, u, y);
      }
      if (gap < 0 && (shop || floors === 1)) return;
      mason.house(this.x(u), y, Math.min(floors, this.stage + 1), style, shop, gap < 0);
    };
    // 시설의 위치와 작업자의 기준점을 함께 정한다. 전선에 걸친 작업장은 비워 둔다.
    const facility = (name: Facade, u: number, y: number, mirrored = false) => {
      if (fallen(u) || margin(u, y) <= 56) return false;
      const x = this.x(u);
      mason.facade(name, x, y, mirrored);
      if (name === "smithy" || name === "mill" || name === "barn" || name === "target") {
        this.workplaces.push({ kind: name, x, y });
      }
      return true;
    };
    const tower = (u: number, y: number, h: number, r: number, steeple = false) => {
      if (Math.abs(margin(u, y)) <= 50 || fallen(u)) return;
      mason.tower(this.x(u), y, h, r, margin(u, y) < 0, steeple);
    };

    // 왕성의 정문에서 시장 광장까지 꺾여 내려오는 방벽.
    const evil = margin(371, 92) < 0;
    if (Math.abs(margin(371, 92)) > 64 && !fallen(371)) {
      mason.wall(this.x(307), this.x(371), 84, 100, 9, evil);
      mason.wall(this.x(371), this.x(450), 100, 82, 9, evil);
      this.stairs(371, 99, 338, 119, 5, evil);
      mason.gate(this.x(371), 100, evil);
      tower(357, 99, 15, 5);
      tower(385, 98, 14, 5);
    }
    if (!fallen(815)) {
      mason.wall(this.x(758), this.x(845), 102, 78, 9, true);
      mason.wall(this.x(845), this.x(910), 78, 87, 8, true);
      mason.gate(this.x(815), 88, true);
      this.stairs(815, 88, 801, 99, 6, true);
    }
    // 산성 아래 공방. 비탈 한 단 아래로 화덕과 모루, 짐수레가 이어진다.
    house(30, 89, 1, 2);
    tower(13, 102, 15, 5);
    if (this.stage === 0) house(54, 99, 1, 3);
    else facility("smithy", 54, 100);
    facility("cart", 82, 104, true);
    facility("burrow", 117, 89);

    // 왕성 서쪽은 큰길에 면한 여관과 계단을 따라 내려오는 골목 상가.
    house(251, 92, 1, 0);
    if (!facility("inn", 274, 95)) outpost("smelter", 273, 94);
    house(302, 99, 2, 3);
    house(323, 109, 1, 2, true);
    facility("well", 272, 111);
    if (margin(434, 98) > 55) landmark("stalls", 434, 98);
    else outpost("arsenal", 434, 96);

    // 동쪽 병영 앞의 다져진 흙마당과 과녁.
    if (!fallen(526) && margin(526, 104) > 56) {
      for (let j = -6; j <= 6; j++) {
        const span = Math.round(this.x(24) * Math.sqrt(1 - (j / 6) ** 2));
        for (let i = -span; i <= span; i++) {
          const n = noise(i >> 1, j, 51);
          if (span - Math.abs(i) < 4 * n) continue;
          this.put(this.x(503) + i, 100 + j + Math.round(i / 7), paving[n > 0.7 ? 3 : 2], Kind.Floor);
        }
      }
      facility("barracks", 482, 93);
      facility("rack", 480, 101);
      facility("target", 522, 105);
    } else {
      if (margin(483, 90) > 0) house(483, 90, 2, 2);
      else outpost("arsenal", 481, 88);
      house(510, 98, 1, 0);
    }
    tower(542, 104, 17, 6);
    house(564, 101, 1, 1);
    // 화산성의 안쪽 단구. 천문탑에서 관저와 군수창을 지나 용광로까지 내려온다.
    outpost("tenement", 709, 94);
    outpost("arsenal", 744, 105);
    outpost("orrery", 779, 96);
    outpost("manor", 850, 88);
    outpost("tenement", 872, 100, true);
    if (!fallen(895)) {
      this.imperialCity = true;
      mason.facade("smelter", this.x(895), 105);
      mason.facade("hoist", this.x(927), 99);
    }

    // 곡창과 풍차 사이로 밭고랑과 농로가 경사면을 비스듬히 가른다.
    if (margin(65, 135) > 64) {
      this.field(35, 125, 34, 11);
      this.field(72, 140, 27, 9, true);
    }
    if (this.stage > 0) {
      facility("mill", 85, 136);
      facility("barn", 115, 130);
    } else house(103, 131, 1, 1);

    const chapelMargin = margin(257, 140);
    if (!fallen(259) && Math.abs(chapelMargin) > 56) {
      const dark = chapelMargin < 0;
      this.chapel = { u: 259, y: 140, dark };
      mason.wall(this.x(233), this.x(283), 144, 151, 6, dark);
      mason.hall(this.x(this.chapel.u), this.chapel.y, dark);
      tower(244, 140, 21, 5, true);
      tower(274, 143, 15, 4, true);
    }
    house(296, 149, 1, 3, true);
    if (!facility("rowhouse", 317, 144)) house(317, 144, 2, 1);
    if (margin(373, 125) < -64) {
      outpost("orrery", 359, 135);
      outpost("bazaar", 383, 127);
    }
    if (this.marketOpen) {
      // 돌을 깐 광장은 성문 계단에서 흘러내린 길과 시계탑 광장을 잇는다.
      for (let j = -12; j <= 12; j++) {
        const span = Math.round(this.x(52) * Math.sqrt(1 - (j / 12) ** 2));
        for (let i = -span; i <= span; i++) {
          const n = noise((i + (j % 4) * 2) >> 2, j >> 1);
          // 밟힌 흙 사이로 남은 판석은 광장 바깥으로 갈수록 드문드문 끊긴다.
          const edge = span - Math.abs(i);
          if (edge < 4 + n * 14 || Math.abs(j) > 9 + n * 3) continue;
          this.put(this.x(372) + i, 126 + j, paving[n < 0.31 ? 2 : 3], Kind.Floor);
        }
      }
      landmark("market", 386, 128);
      facility("cart", 364, 134);
      if (!fallen(383)) {
        const left = this.x(348),
          right = this.x(409);
        for (let x = left; x <= right; x++) {
          const t = (x - left) / (right - left);
          const y = 102 + Math.round(5 * Math.sin(Math.PI * t));
          this.put(x, y, lumber[0], Kind.Front);
          if ((x - left) % 7 === 3) {
            const flags = (x - left) % 3 === 0 ? water : char;
            for (let j = 1; j <= 4; j++) {
              for (let i = 0; i < 5 - j; i++) this.put(x + i + (j >> 1), y + j, flags[j < 3 ? 4 : 3], Kind.Front);
            }
          }
        }
        for (const x of [left, right]) {
          for (let j = 0; j <= 19; j++) this.put(x, 101 + j, lumber[0], Kind.Front);
          this.addGlow(x, 103, 12);
        }
      }
    }
    if (!facility("arcade", 430, 128)) outpost("smelter", 426, 128);
    house(453, 135, 1, 0);
    if (!fallen(480) && Math.abs(margin(480, 144)) > 56) mason.clock(this.x(480), 144, margin(480, 144) < 0);
    if (!facility("guild", 505, 152, true)) house(505, 152, 2, 1, true);
    if (!facility("burrow", 529, 143, true)) outpost("arsenal", 532, 142);
    tower(571, 137, 18, 7);
    // 외곽 골목은 계단 아래 행군로를 비켜 굽고, 신전 앞은 넓게 트여 있다.
    outpost("tenement", 705, 140);
    outpost("bazaar", 735, 135, true);
    outpost("manor", 770, 132);
    outpost("bazaar", 793, 143);
    if (!fallen(840)) {
      mason.wall(this.x(800), this.x(827), 152, 145, 8, true);
      mason.wall(this.x(853), this.x(883), 145, 135, 8, true);
      this.stairs(840, 141, 832, 157, 8, true);
      mason.eclipse(this.x(840), 138);
      tower(811, 149, 16, 5);
      tower(869, 140, 13, 5);
      mason.facade("arsenal", this.x(889), 137);
      mason.facade("tenement", this.x(948), 141);
    }
    // 아래쪽 시야에 걸쳐 들어오는 가까운 지붕.
    house(59, 181, 2, 3);
    house(84, 186, 3, 1);
    house(365, 181, 2, 1);
    house(385, 180, 1, 1);
    house(411, 179, 2, 2, true);

    tower(912, 185, 23, 9);
  }

  /** 석축과 집이 풀밭을 만나는 자리에 낮은 관목을 둔다. 골목과 문 앞은 비워 둔다. */
  private gardenEdges() {
    for (const [u, y, radius] of [
      [27, 109, 9],
      [35, 104, 7],
      [128, 92, 6],
      [242, 96, 7],
      [291, 105, 7],
      [343, 99, 9],
      [399, 98, 9],
      [465, 94, 7],
      [552, 105, 7],
      [132, 131, 6],
      [216, 134, 6],
      [233, 145, 8],
      [280, 148, 12],
      [314, 150, 7],
      [414, 131, 8],
      [469, 145, 11],
      [518, 150, 6],
      [562, 136, 7],
    ]) {
      if (this.frontDistance(u, y) < radius + 45) continue;
      const colors = season === "winter" ? frost : season === "autumn" ? autumn : hedge;
      for (let i = -radius; i <= radius; i++) {
        const x = this.x(u) + i;
        const foot = y + Math.round(1.4 * Math.sin(i / 4));
        const h = Math.round((1 - (i / radius) ** 2) * (3 + 4 * noise(x >> 2, y)) + noise(x, y));
        for (let j = 0; j < h; j++) {
          const c = j === h - 1 ? 2 + Number(noise(x, u) > 0.6) : j === 0 ? 0 : 1;
          this.put(x, foot - j, colors[c], Kind.Front);
        }
      }
    }
  }

  /** 벚꽃과 단풍은 둥근 꽃뭉치가 세 갈래 가지 위로 겹친다. */
  private crown(x: number, y: number, h: number, depth: Kind) {
    const colors = season === "spring" ? blossom : maple;
    const r = clamp(Math.round(h * 0.38), 4, 9);
    const top = y - h + r;
    for (let j = 0; j < h - r; j++) {
      const dx = Math.round(Math.sin(j / 4 + x) * 1.2);
      this.put(x + dx, y - j, lumber[0], depth);
      this.put(x + dx - 1, y - j, lumber[1], depth);
      if (j > (h - r) / 2) {
        for (const sign of [-1, 1]) this.put(x + sign * (j - ((h - r) >> 1)), y - j, lumber[1], depth);
      }
    }
    for (const [dx, dy, radius] of [[-r, 2, r - 1], [r, 3, r - 1], [0, 0, r], [-2, 4, r - 2]]) {
      for (let j = -radius; j <= radius; j++) {
        for (let i = -radius; i <= radius; i++) {
          const px = x + dx + i, py = top + dy + j;
          const n = noise(px, py, x);
          const edge = (i * i + 1.25 * j * j) / (radius * radius);
          if (edge > 0.78 + n * 0.4) continue;
          const light = 2.8 - (i * 0.7 + j * 2.1) / radius + noise(px >> 1, py >> 1, x) * 1.6 - edge;
          const tone = clamp(Math.floor(light) + (n > 0.89 ? 1 : 0) - Number(dy === 4), 0, 5);
          this.put(px, py, colors[tone], depth);
        }
      }
    }
    for (let k = 0; k < 9; k++) {
      const px = x + Math.round((noise(k, x) - 0.5) * 4 * r);
      this.put(px, y + Math.floor(noise(k, y) * 4), colors[2 + k % 3], depth);
    }
  }

  /** 성곽과 비탈길 옆의 가로수. 건물보다 먼저 그려 입구와 창을 남긴다. */
  private avenueTrees() {
    if (season !== "spring" && season !== "autumn") return;
    for (const [from, to, base] of [[6, 133, 51], [153, 323, 48], [439, 563, 53], [143, 231, 86], [15, 68, 139], [302, 354, 165], [449, 566, 166]]) {
      if (base - 21 >= this.height) continue;
      for (let x = this.x(from); x < this.x(to); x += 14 + Math.floor(7 * noise(x, from))) {
        const y = base + Math.round(4 * Math.sin(x / 22) + 3 * noise(x, base));
        const limit = y < 55 ? this.fronts[1] : lowlandFront(this.fronts[2], this.width, y);
        if (x > limit - 50) continue;
        this.crown(x, y, 13 + Math.floor(9 * noise(x, base, 17)), Kind.Thing);
      }
    }
  }

  /** 열매가 달린 둥근 수관. 앞쪽 나무는 전나무보다 넓게 드리운다. */
  private orchard(x: number, y: number, h: number, enemy = false) {
    if (!enemy && (season === "spring" || season === "autumn")) return this.crown(x, y, h + 5, Kind.Canopy);
    const colors = enemy ? wine : this.foliage;
    const fruit = rgb("ff9761");
    for (let j = 0; j < h; j++) {
      for (let i = -1; i <= 1; i++) this.put(x + i, y - j, lumber[i === -1 ? 2 : 0], Kind.Canopy);
    }
    for (const [dx, dy, r] of [
      [-5, 4, 6],
      [5, 5, 6],
      [0, 0, 7],
    ]) {
      for (let j = -r; j <= r; j++) {
        for (let i = -r; i <= r; i++) {
          const n = noise(i + x, j + y, dx);
          if (i * i + j * j > r * r - n * 7) continue;
          const v = clamp(Math.floor(1.6 - (i + 2 * j) / r + noise(i >> 1, j >> 1, x) * 1.7), 0, 4);
          this.put(x + dx + i, y - h + dy + j, !enemy && n > 0.974 && season !== "winter" ? fruit : colors[v], Kind.Canopy);
        }
      }
    }
  }

  /** 비탈에 비스듬히 드러난 현무암 기둥. 갈라진 지층의 단면은 붉고 측면은 그늘진다. */
  private basaltRidge(u: number, foot: number, height: number) {
    for (let i = -3; i <= 3; i++) {
      const x = this.x(u) + i * 4;
      const bottom = foot + Math.round(2 * Math.sin(i * 1.2));
      const h = Math.round(height * (1 - Math.abs(i) / 5) * (0.6 + 0.5 * noise(u, i)));
      for (let col = 0; col <= 4; col++) {
        const top = h - Math.abs(col - 2);
        for (let j = 0; j <= top; j++) {
          const px = x + col + Math.floor(j / 4);
          if (this.alleys.some((road) => Math.abs(road[px] - bottom + j) < 4)) continue;
          const shade = j >= top - 1 ? 4 : col === 0 || col > 2 ? 0 : 1 + Number(j > h / 3);
          this.put(px, bottom - j, basalt[shade], Kind.Front);
        }
      }
    }
  }

  /** 두 행군로의 도성 구간은 보도 턱과 판석으로 구분한다. 전선 부근에서 흙길로 풀린다. */
  private avenues() {
    for (const [i, road] of this.alleys.entries()) {
      const start = Math.max(this.x(719), Math.round(this.lanes[i].center + 42));
      for (let x = start; x < this.width; x++) {
        for (let j = -4; j <= 4; j++) {
          const n = noise(x >> 2, j, i);
          if (x - start < n * 25 || (Math.abs(j) === 4 && n < 0.28)) continue;
          const edge = Math.abs(j) >= 3;
          const joint = (x + 4 * (j >> 1)) % 9 === 0;
          const shade = edge ? (Math.abs(j) === 4 ? 1 : joint ? 2 : 4) : joint ? 1 : n > 0.44 ? 2 : 3;
          this.put(x, road[x] + j, plaza[shade], Kind.Floor);
        }
      }
    }
  }

  /** 흑요석 사이에서 자란 수정 군집. 바깥 기둥은 작은 각도로 벌어진다. */
  private crystals(u: number, y: number, size: number) {
    if (this.frontDistance(u, y) > -55) return;
    const colors = ["39283f", "573756", "805275", "ac698d", "d593aa"].map(rgb);
    for (const [d, scale] of [[0, 1], [-1, 0.64], [1, 0.5]]) {
      const h = Math.round(size * scale);
      for (let j = 0; j < h; j++) {
        const r = Math.min(Math.ceil(h / 9), Math.floor((h - j - 1) / 2));
        const x = this.x(u) + d * (4 + (j >> 2));
        for (let i = -r; i <= r; i++) {
          const c = (i < 0 ? 2 : i === 0 ? 3 : 1) + Number(j > h * 0.7) - Number(j < 4);
          this.put(x + i, y - j, colors[c], Kind.Front);
        }
      }
    }
  }

  /** 용암이 두 단의 냉각지로 흐른다. 회랑에서 신전에 이르는 돌바닥에는 줄눈이 남는다. */
  private caldera() {
    for (const [u, level, width, depth] of [[840, 133, 47, 12], [907, 97, 38, 8]]) {
      const w = this.x(width);
      for (let j = -depth; j <= depth; j++) {
        const span = Math.floor(w * Math.sqrt(1 - (j / depth) ** 2));
        for (let i = -span; i <= span; i++) {
          const x = this.x(u) + i, y = level + j - Math.round(i / 10);
          const seam = (i + (j >> 2) * 4) % 8 === 0 || j % 4 === 0;
          const rim = Math.abs(i) > span - 3;
          const c = rim ? 3 : seam ? 1 : 2 + Number(noise(i >> 3, j >> 2) > 0.62);
          this.put(x, y, plaza[c], Kind.Floor);
        }
      }
    }
    for (const [u, level, width, depth] of [[926, 121, 15, 5], [917, 131, 15, 6]]) {
      const w = this.x(width);
      for (let i = -w; i <= w; i++) {
        const x = this.x(u) + i;
        const h = Math.round(depth * Math.sqrt(1 - (i / w) ** 2) + noise(i >> 2, level));
        for (let j = -h - 2; j < h + 5; j++) {
          const y = level + j - Math.round(i / 5);
          if (this.alleys.some((road) => Math.abs(road[x] - y) < 4)) continue;
          const n = noise((x + j) >> 2, y);
          const rim = Math.abs(j) - h;
          const c = rim >= 0 ? cliff[rim === 1 ? 3 : Math.floor(n * 2)] : rim === -1 || n < 0.42 ? char[3] : n > 0.93 ? lumber[3] : char[4];
          this.put(x, y, c, Kind.Front);
        }
      }
    }
    // 위쪽 수문 아래쪽에는 짧은 용암 폭포가 생긴다.
    for (let i = -3; i <= 3; i++) {
      for (let j = 0; j < 8; j++) {
        this.put(this.x(920) + i - (j >> 2), 125 + j, Math.abs(i) === 3 ? cliff[0] : i % 2 ? char[4] : lumber[3], Kind.Front);
      }
    }
  }

  /** 화산 기슭의 갈라진 바위와 불씨. 행군로는 검게 식어 있다. */
  private fissures() {
    for (const [u, start, drift] of [
      [895, 73, 0.52],
      [937, 88, -0.24],
      [817, 115, -0.87],
    ]) {
      for (let y = start; y < this.height; y++) {
        const d = y - start;
        const x = this.x(u + drift * d + 9 * Math.sin(d / 6) + 2 * Math.cos(d / 2));
        const across = this.lanes.some(({ foot }) => Math.abs(foot(x) - y) < 5);
        if (across) continue;
        const radius = 1 + Math.floor(2 * Math.sin(d / 11) ** 2 + noise(y, u) * 1.4);
        for (let i = -radius - 3; i <= radius + 3; i++) {
          const edge = Math.abs(i) - radius;
          const n = noise(x + i, y >> 1);
          const c = edge >= 0 ? char[edge > 1 && n > 0.5 ? 1 : 0] : edge === -1 ? char[3] : n > 0.7 ? lumber[4] : char[4];
          this.put(x + i, y, c, Kind.Thing);
        }
        if (d % 4 === 0) this.addGlow(x, y, 4);
      }
    }
  }

  /** 전경이 강과 행군로를 덮지 않게 둔다. */
  private fringe() {
    const bottom = 2 * H;
    if (this.height < bottom - 10) return;
    const { middle, radius } = this.river(bottom - 1);
    const front = lowlandFront(this.fronts[2], this.width, bottom);
    for (let x = 0; x < this.width; x += 2) {
      if (Math.abs(x - middle) < radius + 6) continue;
      const colors = x > front ? char : this.foliage;
      const h = 2 + Math.floor(3 * noise(x, 2) + 4 * noise(x >> 4, 20));
      for (let i = 0; i < 2; i++) {
        const tall = Math.floor(h + noise(x + i, 13) * 3);
        for (let j = 0; j < tall; j++) {
          const y = bottom + 2 - j;
          if (y <= this.lanes[1].foot(x) + 2) break;
          this.put(x + i, y, colors[j === tall - 1 ? 3 : j > 4 ? 1 : 0], Kind.Canopy);
        }
      }
    }
  }

  private valley(plan: Plan) {
    for (const [u, y, radius, drop, tilt, paved] of [
      [30, 97, 73, 16, 7, 0],
      [158, 78, 51, 17, -5, 0],
      [207, 81, 47, 21, 6, 0],
      [276, 92, 56, 19, 7, 0],
      [365, 88, 68, 13, -3, 0],
      [532, 96, 71, 14, 7, 0],
      [92, 131, 53, 13, -5, 0],
      [173, 116, 43, 19, 8, 0],
      [249, 133, 57, 24, 9, 1],
      [455, 121, 58, 17, 10, 0],
      [563, 120, 46, 22, -6, 0],
      [781, 83, 71, 23, -12, 0],
      [893, 88, 72, 20, 14, 0],
      [799, 125, 77, 25, -8, 0],
      [933, 121, 43, 18, -7, 0],
      [166, 163, 72, 26, 11, 0],
      [388, 164, 65, 14, -6, 0],
    ])
      this.crag(u, y, radius, drop, tilt, !!paved);
    this.fissures();
    this.approaches();
    this.spring();
    this.basaltRidge(754, 90, 16);
    this.caldera();
    this.avenues();
    this.crystals(767, 102, 11);
    this.crystals(909, 98, 12);
    this.crystals(944, 85, 17);
    this.crystals(801, 135, 17);
    this.crystals(738, 163, 14);
    this.crystals(902, 166, 18);
    this.crystals(493, 96, 11);
    this.crystals(329, 155, 12);
    this.basaltRidge(930, 162, 17);
    this.districts(plan);
    this.gardenEdges();
    for (const [u, y, h] of [
      [281, 104, 12], [336, 116, 11], [399, 132, 12], [459, 153, 14], [552, 109, 14],
      [719, 105, 14], [794, 93, 13], [883, 98, 11], [951, 102, 15], [752, 138, 13],
      [816, 152, 9], [864, 147, 11], [941, 163, 13], [960, 156, 16],
    ]) if (this.frontDistance(u, y) < -62) this.orchard(this.x(u), y, h, true);
    this.fringe();
    for (const [u, y, h] of [
      [98, 104, 13],
      [222, 97, 17],
      [296, 115, 12],
      [153, 145, 19],
      [334, 157, 15],
      [459, 150, 12],
    ]) {
      if (this.x(u) < lowlandFront(this.fronts[2], this.width, y) - 72) this.orchard(this.x(u), y, h);
    }
    for (const [u, y, radius, h] of [
      [10, 115, 16, 17],
      [167, 89, 26, 17],
      [214, 91, 13, 16],
      [513, 91, 11, 14],
      [581, 97, 19, 23],
      [717, 94, 19, 20],
      [953, 95, 9, 15],
      [9, 139, 16, 27],
      [160, 132, 16, 22],
      [225, 141, 11, 19],
      [556, 132, 21, 20],
      [694, 135, 25, 20],
      [858, 145, 10, 16],
      [13, 172, 52, 30],
      [175, 175, 52, 29],
      [333, 174, 35, 25],
      [444, 174, 17, 21],
      [534, 176, 42, 26],
      [730, 172, 46, 29],
      [941, 173, 39, 29],
    ]) {
      const count = Math.ceil(this.x(radius) * 0.5);
      for (let i = 0; i < count; i++) {
        const x = this.x(u + radius * (2 * noise(i, u) - 1));
        const foot = y + Math.floor((11 * i) / count) - 5;
        const front = lowlandFront(this.fronts[2], this.width, Math.min(foot, 156));
        const evil = x > front;
        const { middle, radius: bank } = this.river(foot);
        if (Math.abs(x - front) < 57 || (evil && i % 3) || Math.abs(x - middle) < bank + 5) continue;
        const tall = Math.floor(h * (0.43 + 0.64 * noise(i, y)));
        this.tree(x, foot, tall, evil, Kind.Canopy);
      }
    }
  }

  private ground() {
    const mainRoad = Array.from({ length: this.width }, (_, x) => this.roadY(x));
    const expanded = this.height > H;
    const trail = season === "winter" ? packed : path;
    const badlands = season === "winter" ? coldAsh : waste;
    const paths = this.alleys;
    for (let y = 38; y < this.height; y++) {
      const band = clamp((y - 47) / 15, 0, 2);
      const [a, b, c] = this.fronts;
      const border = band < 1 ? a + (b - a) * band : b + (c - b) * (band - 1);
      const { middle, radius } = this.river(y);
      const frontier = expanded && y > 77 ? lowlandFront(c, this.width, y) : border;
      for (let x = 0; x < this.width; x++) {
        const rise = 43 + 5 * Math.sin(x / 23);
        if (y < rise && Math.abs(x - this.crossing) > 65) continue;
        const enemy = x > frontier + 13 * Math.sin(y * 0.67) + noise(x >> 2, y >> 1) * 9;
        const n =
          noise((x + (y >> 2)) >> 3, y >> 2, 33) * 0.45 +
          noise(x >> 2, y >> 1, 2) * 0.27 +
          0.18 +
          0.16 * Math.cos((x + y * 3) / 16);
        const dy = y - mainRoad[x];
        const near = y > 85 && expanded ? Math.min(Math.abs(y - paths[0][x]), Math.abs(y - paths[1][x])) : Infinity;
        const road = near < 2 + n * 3 || Math.abs(dy) + n * 3 < 4 + 1.7 * Math.sin(x / 50);
        const shade = clamp(Math.floor(4 * n), 0, 3);
        const palette = road ? (enemy ? cinder : trail) : enemy ? badlands : this.grass;
        let color = palette[shade];
        if (y < 55 || (this.height === H && y > 78)) color = palette[road ? 3 : Math.max(0, shade - 1)];
        const bank = Math.abs(x - middle) - radius;
        // 여울에는 납작한 돌만 드문드문 드러나고 사이로 물이 흐른다.
        if (bank < 7 && near < 4 && (bank > -2 || noise(x >> 2, y >> 1, 72) > 0.23)) {
          this.put(x, y, granite[near >= 3 ? 1 : shade + 1], Kind.Floor);
        } else if (bank < 0) {
          const ripple = noise((x + y * 2) >> 3, y, 41);
          this.put(x, y, water[bank > -3 ? 1 : ripple > 0.87 ? 3 : ripple > 0.47 ? 2 : 1], Kind.Water);
        } else if (expanded && y >= H && near > 5 && bank < 6 + n * 4 + 8 * (1 - clamp(Math.abs(y - 133) / 16))) {
          const lip = Math.floor(bank + 1.8 * Math.sin(x * 0.12) + n);
          const face = noise(Math.floor((x - y * 0.32) / 5), y >> 4, 75);
          const stone = cliff[clamp(Math.floor(face * 3 + n + bank / 9), 0, 4)];
          this.put(x, y, lip < 3 ? cliff[0] : lip % 7 === 0 ? granite[3] : stone, Kind.Thing);
        } else if (bank < 4 + n * 3) this.put(x, y, cliff[bank < 1 ? 0 : bank < 3 ? shade : 4], Kind.Thing);
        else this.put(x, y, color, road ? Kind.Floor : Kind.Grass);
      }
    }
  }

  protected paint(plan: Plan, layers: Standing[]) {
    const { stage, fronts } = campaign(theme.eras, theme.end, plan.points);
    this.grass = season === "winter" ? drifts : season === "autumn" ? stubble : season === "spring" ? newGrass : meadow;
    this.foliage = season === "winter" ? frost : season === "autumn" ? autumn : leaves;
    this.snowCaps = season === "winter";
    this.imperialCity = false;
    this.chapel = null;
    this.workplaces.length = 0;
    this.stage = stage;
    this.post = plan.ruin || plan.damage >= 3 ? null : bridgePost(stage, fronts[1]);
    this.grainStops = null;
    if ((stage === 2 || stage === 3 || this.post === "open") && !plan.ruin) {
      // 강 시대에는 돌다리에서 가장 가까운 서쪽 농가가 동쪽 교두보에 곡물을 댄다.
      const farm = stage === 2
        ? this.standing.find(s => s.piece.name === "farm")
        : this.standing.find(s => s.piece.name === "grange" && s.piece.x === 482);
      const market = this.standing.find(s => s.piece.name === "stalls" && !s.ruined);
      const delivery = this.post === "open" ? this.postX - 9 : stage === 3 ? this.crossing + 60 : market && market.x - 9;
      if (farm && !farm.ruined && delivery !== undefined) this.grainStops = { farm: farm.x + farm.piece.w + 5, delivery };
    }
    this.fronts = fronts.map((x) => (x * this.width) / 960);
    for (const far of [true, false]) {
      for (let x = 0; x < this.width + 60; x += far ? 74 : 53) {
        const high = x < this.x(145) || x > this.x(735);
        const top = Math.floor((high ? 9 : 20) + noise(x, 3) * 18 + (far ? -6 : 3));
        this.mountain(x, top, far ? 93 : 64, x > this.fronts[0] + 40, far);
      }
    }
    // 화산의 검은 사면과 갈라진 용암.
    const peak = this.x(751);
    for (let y = 12; y < 54; y++) {
      const r = 6 + Math.floor((y - 12) * 1.23);
      for (let i = -r; i <= r; i++) {
        const lava = y < 14 || Math.abs(Math.abs(i) - (y - 12) * 0.61 - 2 * Math.sin(y * 0.7)) < 1.6;
        const c = lava ? char[4] : char[Number(i < 0) + Number(noise((Math.abs(i) - y * 0.8) >> 2, 6) > 0.6)];
        this.put(peak + i, y, c, Kind.Far);
      }
    }
    for (let x = -4; x < this.width; x += x > this.fronts[0] ? 9 : 4) {
      const y = Math.floor(53 + 2 * Math.sin(x / 23));
      this.tree(x, y, Math.floor(9 + noise(x, 7) * 14), x > this.fronts[0], Kind.Far);
    }
    this.tracks = routes(stage, this.fronts, this.width, (x) => this.roadY(x));
    this.lanes = lowlandLanes(this.fronts[2], this.width);
    this.alleys = this.height > H ? this.lanes.map(({ foot }) => Int16Array.from({length: this.width}, (_, x) => foot(x))) : [];
    this.ground();

    // 격차가 큰 단구 사이로 초소와 마을을 비껴 세운다.
    for (const [center, h, r, wall] of [
      [42, 27, 69, 29],
      [96, 36, 47, 21],
      [178, 36, 36, 17],
      [236, 43, 50, 13],
      [295, 30, 34, 19],
      [390, 37, 76, 22],
      [475, 32, 45, 23],
      [519, 38, 34, 14],
      [683, 32, 43, 26],
      [749, 40, 45, 14],
      [830, 36, 66, 24],
      [917, 30, 55, 26],
    ])
      this.shelf(this.x(center), h, this.x(r), wall, this.x(center) > this.fronts[0], center);
    this.ravine();
    if (!this.shockReached(this.tracks.gorge.points[0][0])) this.pass();
    this.banks(layers);
    this.bridge(this.shockReached(this.crossing));
    this.avenueTrees();
    for (const s of layers) {
      const lane = s.piece.lane ?? 0;
      if (lane < -10) {
        const x = s.x + (s.piece.w >> 1);
        this.shelf(x, GY + lane - 3, (s.piece.w >> 1) + 8, 11, x > this.fronts[0], x);
      }
      // 산등성이의 마왕성도 아래 성벽과 같은 푸른 회색을 띤다.
      const keep = ["throne", "fort", "barracks", "tower"].includes(s.piece.name);
      this.piece(s, keep ? { color: fortressHaze, amount: lane < -9 ? 0.24 : 0.14 } : undefined);
    }
    if (!this.shockReached(this.tracks.woods.points[0][0])) this.copse();
    if (this.height > H) {
      this.valley(plan);
      return;
    }
    this.outskirts();
    for (let x = 0; x < this.width; x += 3) {
      const enemy = x > this.fronts[2];
      const y = H - 1;
      if (Math.abs(x - this.river(y).middle) < 34) continue;
      const hill = 1.7 + Math.sin(x / 34) + Math.cos(x / 11);
      const h = Math.floor(hill * noise(x, 18) * 3);
      if (h > 6 && Math.abs(x - this.fronts[2]) > 48) this.tree(x, y, h + 3, enemy, Kind.Canopy);
      const colors = enemy ? char : this.foliage;
      for (let i = 0; i < 3; i++) {
        const tall = Math.floor(1 + hill * 0.6 + noise(x + i, 29) * 3);
        for (let j = 0; j < tall; j++) this.put(x + i, y - j, colors[Math.min(4, j)], Kind.Canopy);
        if (!enemy && season !== "winter" && noise(x + i, 31) > 0.88) this.put(x + i, y - tall, rgb(i ? "ffe695" : "ffbfc5"), Kind.Canopy);
      }
    }
  }
}
