import drawing from "./art.json";
import { GY, H, clamp, mix, noise, rgb } from "../../art";
import { Kind, Land, type Plan, type Standing } from "../../land";
import { season } from "../../season";
import { theme } from "../../theme";
import { campaign } from "./campaign";
import { along, routes, type Route } from "./routes";

const snow = ["6683ae", "90b4d2", "b9daeb", "eefafa"].map(rgb);
const ash = ["513653", "81506a", "ad6571", "d38674"].map(rgb);
const meadow = ["466551", "5e8058", "83a060", "acb976"].map(rgb);
const waste = ["522c41", "743745", "944743", "b25b43"].map(rgb);
const cliff = ["242439", "3c3955", "534969", "726181", "9d8992", "d3b496"].map(rgb);
const granite = ["29273f", "554862", "8b7a87", "c8bdb3", "ffedc9"].map(rgb);
const lumber = ["372034", "603137", "955339", "d7914b", "ffcb79"].map(rgb);
const water = ["182644", "253862", "27507a", "407b9e", "70b7ca"].map(rgb);
const leaves = ["163c47", "185355", "227261", "47a168", "96c967"].map(rgb);
const autumn = ["49243b", "863749", "bf4b32", "e58631", "ffc052"].map(rgb);
const char = ["21182e", "442338", "603246", "a7433d", "e36339"].map(rgb);
const path = ["eac687", "cf9c65", "bc8759", "996048"].map(rgb);
const cinder = ["b05e52", "9e5147", "8b4244", "6d3642"].map(rgb);

/** 강과 건물의 도트 크기를 유지하고 거점 사이를 벌린다. */
export class Basin extends Land {
  fronts = [0, 0, 0];
  stage = 0;
  tracks!: ReturnType<typeof routes>;

  override x(x: number) {
    return Math.round((x * this.width) / 960);
  }

  get crossing() {
    return this.x(601);
  }

  river(y: number) {
    // 폭포 아래 소에서 바위턱을 돌아 다리 밑으로, 오른쪽 앞에서 넓어진다.
    const t = clamp((y - 39) / 44);
    const bend = 30 * Math.cos(t * 5.6) - 5 + 29 * t;
    return {
      middle: this.crossing + Math.round(bend + 39 * Math.sin(Math.max(0, y - 83) / 32) - this.x(0.024 * Math.max(0, y - 105) ** 2)),
      radius: Math.round(this.x(Math.max(0, y - 83) * 0.62) + 6 + 24 * t * t + 6 * Math.exp(-(((t - 0.19) * 12) ** 2))),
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
    if (i === 1) return this.roadY(x) - GY;
    if (i === 0) return Math.round(42 + 4 * Math.sin((x - this.fronts[0] + 12) / 20)) - GY;
    return Math.round(75 + 3 * Math.sin((x - this.fronts[2] + 17) / 17)) - GY;
  }

  /** 능선이 뒤로 휘는 풀밭. 절벽의 돌기둥마다 햇빛이 닿는 면이 다르다. */
  private shelf(cx: number, level: number, rx: number, drop: number, evil: boolean, seed: number) {
    const colors = evil ? char : leaves;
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
      const palette = dry ? cinder : path;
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
          const turf = x > this.fronts[0] ? char : leaves;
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

  private bridge() {
    // 먼 쪽이 높은 경사로. 아치 아래로 물을 보이고 앞 난간만 발끝을 가린다.
    const stone = this.stage >= 3;
    const mat = stone ? granite : lumber;
    for (let u = -37; u <= 37; u++) {
      const x = this.crossing + u;
      const y = this.roadY(x);
      const edge = Math.abs(u);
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
          for (let b = top; b < 84; b++) this.put(u + a, b, (evil ? char : leaves)[b === top ? 3 : a < 0 ? 1 : 0], Kind.Canopy);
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
    const colors = enemy ? char : season === "autumn" ? autumn : leaves;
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
          this.put(x + i, y - j, colors[value], depth);
        }
      }
    }
  }

  // 성문에서 내려온 옛 왕도. 양쪽 잔교는 같은 기울기지만 무너진 구간에서 끊긴다.
  kingRoad(x: number) {
    const u = x * 960 / this.width;
    if (u < 480) return Math.round(63 + (u - 390) * 0.43 + 3 * Math.sin((u - 390) / 18));
    return Math.round(99 + (u - 480) * 0.083);
  }

  private landmark(name: keyof typeof drawing.buildings, u: number, foot: number) {
    const tile = drawing.buildings[name];
    this.piece({
      x: this.x(u) - (tile.w >> 1), up: 1, ruined: this.ruin >= 0.6,
      piece: { name, x: u, lane: foot - GY, y: foot - tile.h, at: 0,
        w: tile.w, h: tile.h, src: [tile.src[0], tile.src[1]], lit: tile.lit ? 1 : undefined },
    });
  }

  /** 아치의 빈 부분으로 강이 보인다. 부러진 상판 양 끝은 벽돌 단마다 들쭉날쭉하다. */
  private viaduct() {
    for (let x = this.x(465); x <= this.x(755); x++) {
      const u = x * 960 / this.width;
      const deck = this.kingRoad(x);
      const bay = ((u - 470) % 49 + 49) % 49 - 24.5;
      const arch = Math.sqrt(Math.max(0, 1 - (bay / 21) ** 2));
      const foot = deck + 44 + Math.floor(3 * Math.sin(u / 14));
      const soffit = deck + 39 - Math.round(28 * arch);
      for (let y = deck - 6; y <= foot; y++) {
        const j = y - deck;
        const lip = Math.floor(Math.min(Math.max(j, 0), 24) / 4) * 2;
        if (u > 642 - lip + (j & 3) && u < 689 + lip - (j & 3)) continue;
        if (j < -3 && Math.floor(u / 6) % 3 !== 0) continue;
        if (j > 3 && y > soffit && arch > 0) continue;
        const course = Math.floor(j / 4);
        const joint = (Math.floor(u + course * 4) % 9 === 0 || (j + 8) % 4 === 0);
        const rim = arch > 0 && y >= soffit - 3;
        const surface = j < -3 ? granite[3] : j === -3 || j === 3 ? granite[4]
          : j < 3 ? granite[joint ? 2 : 3] : rim ? granite[Math.floor(u / 4) % 2 ? 2 : 3]
          : cliff[joint ? 1 : 2 + Number(noise(Math.floor(u / 9), course) > 0.55)];
        this.put(x, y, surface, j < 3 ? Kind.Floor : Kind.Thing);
      }
    }
  }

  private hangingCamp() {
    // 밧줄을 교각에 묶고 그 사이에 발판을 건 뒤 폐천막을 친다.
    for (const [left, right, y] of [[564, 608, 145], [608, 633, 151], [704, 735, 155]]) {
      for (let x = this.x(left); x <= this.x(right); x++) {
        const t = (x - this.x(left)) / Math.max(1, this.x(right) - this.x(left));
        const sag = Math.round(3 * Math.sin(Math.PI * t));
        const edge = y + sag;
        this.put(x, edge - 4, lumber[2], Kind.Front);
        for (let j = 0; j < 3; j++) this.put(x, edge + j, lumber[j === 2 ? 0 : x % 5 ? 2 : 1], Kind.Front);
        if (x === this.x(left) || x === this.x(right)) {
          for (let j = this.kingRoad(x) + 3; j < edge; j++) this.put(x, j, lumber[j % 4 ? 2 : 3], Kind.Front);
        }
      }
    }
    this.landmark("den", 580, 147);
    this.landmark("tent", 722, 157);
    const ladder = this.x(614);
    for (let j = 0; j < 29; j++) {
      const x = ladder + Math.floor(j / 7);
      for (let i = 0; i <= 5; i++) {
        if (!i || i === 5 || j % 4 === 0) this.put(x + i, 123 + j, lumber[i === 0 ? 1 : 3], Kind.Front);
      }
    }
  }

  /** 숲에서 흘러나온 지류가 교각 아래로 합류한다. 샛강 안쪽의 선돌은 물에 잠긴 옛 길표다. */
  private woodland() {
    for (let x = 0; x < this.x(540); x++) {
      const u = x * 960 / this.width;
      const y = Math.round(130 + u * 0.063 + 9 * Math.sin(u / 43) - 5 * Math.cos(u / 19));
      const half = Math.round(2 + 3 * (1 + Math.sin(u / 64)) + u / 220);
      for (let j = -half - 1; j <= half + 1; j++) {
        const edge = Math.abs(j) >= half;
        const ripple = noise(x >> 3, y + j);
        this.put(x, y + j, edge ? leaves[j < 0 ? 1 : 3] : water[ripple > 0.88 ? 4 : ripple > 0.45 ? 2 : 1],
          edge ? Kind.Grass : Kind.Water);
      }
    }
    for (const [u, y, h, lean] of [[189, 120, 10, -1], [205, 116, 16, 1], [222, 120, 12, 1], [199, 126, 6, -1]]) {
      for (let j = 0; j < h; j++) {
        const cx = this.x(u) + lean * (j >> 3);
        const r = j > h - 3 ? 2 : 4;
        for (let i = -r; i <= r; i++) {
          const rune = j > 4 && j < 10 && (i === -1 || j === 8 && Math.abs(i) < 2);
          this.put(cx + i, y - j, rune ? water[4] : cliff[j === h - 1 ? 5 : i < -1 ? 4 : i < 2 ? 2 : 1]);
        }
      }
    }
  }

  private bonesOnRidge() {
    // 사면 밖으로 반쯤 드러난 갈비뼈. 머리뼈 쪽으로 갈수록 낮아진다.
    const ivory = ash.concat(granite.slice(3));
    for (let n = 0; n < 8; n++) {
      const foot = 127 + Math.round(n * 1.5);
      const h = 9 + Math.round(8 * Math.sin((n + 1) / 3));
      for (let j = 0; j < h; j++) {
        const x = this.x(810 + n * 8) + Math.round(5 * Math.sin(Math.PI * j / h) - j * 0.4);
        this.put(x, foot - j, ivory[1]);
        this.put(x + 1, foot - j, ivory[4]);
        if (j < h - 2) this.put(x + 2, foot - j, ivory[2]);
      }
    }
  }

  private valley() {
    // 두 강둑을 비대칭으로 둔다. 서안은 숲속 옛길, 동안은 침식된 바윗등이다.
    this.woodland();
    const thickets = [[36, 111, 48, 28], [132, 127, 55, 23], [249, 96, 27, 19],
      [301, 145, 72, 31], [415, 164, 46, 28], [809, 117, 38, 19], [936, 154, 42, 28]];
    for (const [u, y, radius, height] of thickets) {
      for (let i = 0; i < 32; i++) {
        const x = this.x(u + radius * (noise(i, u) * 2 - 1));
        const foot = y - 11 + Math.floor(i * 0.64);
        const tall = Math.round(height * (0.4 + noise(i, y) * 0.67));
        if (x >= this.x(384) && x < this.x(480) && Math.abs(foot - this.kingRoad(x)) < 7) continue;
        this.tree(x, foot, tall, u > 780, Kind.Canopy);
      }
    }
    this.shelf(this.x(849), 117, this.x(69), 21, true, 61);
    this.shelf(this.x(909), 143, this.x(49), 17, true, 72);
    this.bonesOnRidge();
    this.viaduct();
    this.landmark("market", 524, this.kingRoad(this.x(524)) - 2);
    this.landmark("stalls", 571, this.kingRoad(this.x(571)) - 2);
    if (this.ruin < 0.6) this.hangingCamp();
  }

  private ground() {
    const mainRoad = Array.from({ length: this.width }, (_, x) => this.roadY(x));
    const expanded = this.height > H;
    const oldRoad = expanded ? mainRoad.map((_, x) => this.kingRoad(x)) : [];
    for (let y = 38; y < this.height; y++) {
      const band = clamp((y - 47) / 15, 0, 2);
      const [a, b, c] = this.fronts;
      const border = band < 1 ? a + (b - a) * band : b + (c - b) * (band - 1);
      const { middle, radius } = this.river(y);
      const valleyBorder = Math.max(border, this.x(634));
      const frontier = expanded ? border + (valleyBorder - border) * clamp((y - 72) / 38) : border;
      for (let x = 0; x < this.width; x++) {
        const rise = 43 + 5 * Math.sin(x / 23);
        if (y < rise && Math.abs(x - this.crossing) > 65) continue;
        const enemy = x > frontier + 13 * Math.sin(y * 0.67) + noise(x >> 2, y >> 1) * 9;
        const n = noise((x + (y >> 2)) >> 3, y >> 2, 33) * 0.45
          + noise(x >> 2, y >> 1, 2) * 0.27 + 0.18 + 0.16 * Math.cos((x + y * 3) / 16);
        const dy = y - mainRoad[x];
        const approach = expanded && ((x >= this.x(385) && x <= this.x(465)) || (x >= this.x(755) && x < this.x(823)));
        const road = (approach && Math.abs(y - oldRoad[x]) < 4 + n) || Math.abs(dy) + n * 3 < 4 + 1.7 * Math.sin(x / 50);
        const shade = clamp(Math.floor(4 * n), 0, 3);
        const palette = road ? (enemy ? cinder : path) : enemy ? waste : meadow;
        let color = palette[shade];
        if (y < 55 || (this.height === H && y > 78)) color = palette[road ? 3 : Math.max(0, shade - 1)];
        const bank = Math.abs(x - middle) - radius;
        const gorge = expanded ? clamp((y - 80) / 48) : 0;
        if (gorge > 0 && bank >= 0 && bank < gorge * 25) {
          const ledge = Math.floor((bank + 3 * Math.sin(x / 12)) / 5);
          this.put(x, y, cliff[clamp(1 + Math.floor(n * 2) + Number(ledge % 3 === 0) - Number(bank < 4), 0, 5)], Kind.Thing);
        } else if (bank < 0) {
          const ripple = noise((x + y * 2) >> 3, y, 41);
          this.put(x, y, water[bank > -3 ? 1 : ripple > 0.87 ? 3 : ripple > 0.47 ? 2 : 1], Kind.Water);
        }
        else if (bank < 4 + n * 3) this.put(x, y, cliff[bank < 1 ? 0 : bank < 3 ? shade : 4], Kind.Thing);
        else this.put(x, y, color, road ? Kind.Floor : Kind.Grass);
      }
    }
  }

  protected paint(plan: Plan, layers: Standing[]) {
    const { stage, fronts } = campaign(theme.eras, theme.end, plan.points);
    this.stage = stage;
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
    if (this.ruin < 0.6) {
      this.pass();
      this.banks(layers);
      this.bridge();
    }
    for (const s of layers) {
      const lane = s.piece.lane ?? 0;
      if (lane < -10) {
        const x = s.x + (s.piece.w >> 1);
        this.shelf(x, GY + lane - 3, (s.piece.w >> 1) + 8, 11, x > this.fronts[0], x);
      }
      this.piece(s);
    }
    if (this.ruin < 0.6) this.copse();
    if (this.height > H) {
      this.valley();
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
      const colors = enemy ? char : season === "autumn" ? autumn : leaves;
      for (let i = 0; i < 3; i++) {
        const tall = Math.floor(1 + hill * 0.6 + noise(x + i, 29) * 3);
        for (let j = 0; j < tall; j++) this.put(x + i, y - j, colors[Math.min(4, j)], Kind.Canopy);
        if (!enemy && noise(x + i, 31) > 0.88) this.put(x + i, y - tall, rgb(i ? "ffe695" : "ffbfc5"), Kind.Canopy);
      }
    }
  }
}
