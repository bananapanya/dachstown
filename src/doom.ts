/** 한 문명의 끝. 미사일이 날아들고 핵이 떨어진 뒤, 재가 걷히면 구석기다. 언제 시작하고 끝나는지는 Rust가 정한다. */
import { BAYER, GY, H, clamp, noise } from "./art";
import type { Effects } from "./effects";
import { LANDMARK, type Land } from "./land";

/** 초 단위 순서. `town.rs`의 `DOOM`이 지나면 새 시대가 된다. */
const FIRST = 6;
const EVERY = 1.35;
const COUNT = 15;
const FLIGHT = 1.7;
const DROP = 27;
const HIT = 30;
/** 다시 시작한 뒤 재가 걷히는 시간. */
const CLEAR = 12;

export class Doom {
  private began: number | null = null;
  private ended = -1e9;
  private landed = 0;

  get active() {
    return this.began !== null;
  }
  busy(now: number) {
    return this.active || now - this.ended < CLEAR * 1000;
  }

  /** `at`은 끝이 시작된 시각(epoch 밀리초). */
  sync(at: number | null, now: number) {
    if (at !== null && !this.active) {
      this.began = now - Math.max(0, Date.now() - at);
      this.landed = Math.max(0, Math.floor((this.time(now) - FIRST - FLIGHT) / EVERY) + 1);
    } else if (at === null && this.active) {
      this.began = null;
      this.ended = now;
    }
  }

  private time(now: number) {
    return this.began === null ? -1 : (now - this.began) / 1000;
  }

  /** 하늘과 땅이 재에 덮인 정도. */
  gloom(now: number) {
    const t = this.time(now);
    if (t < 0) return clamp(1 - (now - this.ended) / 1000 / CLEAR);
    return t < HIT ? 0.35 * clamp((t - 4) / 20) : 1;
  }

  /** 무너진 건물의 비율. 땅을 자주 다시 만들지 않게 계단으로 오른다. */
  ruin(now: number) {
    const t = this.time(now);
    if (t < 0) return 0;
    if (t > HIT) return Math.min(1.01, 0.6 + Math.floor((t - HIT) * 5) * 0.09);
    return Math.round((0.55 * Math.min(this.landed, COUNT)) / COUNT / 0.11) * 0.11;
  }

  private center(land: Land) {
    const s = land.standing.find((q) => q.piece.breaks === LANDMARK);
    return Math.round(s ? s.x + s.piece.w / 2 : land.x(570));
  }

  private missile(land: Land, i: number) {
    const [from, to] = land.era.city.map((x) => land.x(x));
    const target = from + 10 + noise(i, 1, 470) * (to - from - 20);
    const side = i % 2 ? 1 : -1;
    return { at: FIRST + i * EVERY, x: target + side * (150 + noise(i, 2, 470) * 120), target };
  }

  update(land: Land, now: number, effects: Effects) {
    const t = this.time(now);
    if (t < 0) return;
    while (this.landed < COUNT && t >= FIRST + this.landed * EVERY + FLIGHT) {
      const { target } = this.missile(land, this.landed++);
      effects.add("blast", target, GY - 8, 900, now);
      effects.add("blast", target + 7, GY - 3, 800, now, 120);
      effects.collapse(target - 10, 20, now);
      for (let k = 0; k < 3; k++) effects.add("soot", target + k * 4, GY - 10, 2600, now, 300 + k * 350);
    }
    // 도시가 마지막까지 쏘아 올리는 요격탄.
    if (t > FIRST && t < DROP && Math.floor(t * 3) !== Math.floor((t - 0.125) * 3)) {
      const n = Math.floor(t * 3);
      const x = this.center(land) + (noise(n, 1, 471) - 0.5) * 260;
      effects.add("tracer", x, GY - 12, 500, now, 0, x + (noise(n, 2, 471) - 0.5) * 120, 8);
    }
  }

  draw(ctx: CanvasRenderingContext2D, land: Land, now: number) {
    const t = this.time(now);
    const dot = (x: number, y: number, c: string, w = 1, h = 1) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    if (t >= 0 && t < DROP + 1) this.alarm(ctx, land, t);
    if (t >= 0)
      for (let i = 0; i < COUNT; i++) {
        const m = this.missile(land, i);
        const go = (t - m.at) / FLIGHT;
        if (go <= 0 || go >= 1.5) continue;
        // 꼬리의 연기는 맞은 뒤에도 잠깐 남는다.
        for (let k = 0; k < 26; k++) {
          const p = go - k * 0.022;
          if (p <= 0 || p >= 1 || noise(k, i, 472) < (go > 1 ? go - 0.7 : k / 40)) continue;
          const x = m.x + (m.target - m.x) * p;
          const y = (GY - 8) * p * p;
          if (k < 2) dot(x - 1, y - 1, k ? "#ffd05a" : "#f2f5f8", 3, 3);
          else dot(x, y - k * 0.1, k < 6 ? "#ffb35a" : k < 14 ? "#cfc8c8" : "#9b9499", k < 14 ? 2 : 1, 2);
        }
      }
    const center = this.center(land);
    if (t >= DROP && t < HIT) {
      const y = 2 + ((t - DROP) / (HIT - DROP)) ** 1.6 * (GY - 20);
      dot(center - 2, y - 4, "#8d97a6", 5, 2);
      dot(center - 1, y - 2, "#5d6675", 3, 2);
      dot(center - 3, y, "#2b2a30", 7, 8);
      dot(center - 3, y + 2, "#f2b705", 7, 2);
      dot(center - 2, y + 8, "#2b2a30", 5, 2);
      dot(center - 3, y, "#5d6675", 1, 8);
    }
    if (t >= HIT) {
      this.mushroom(ctx, center, t - HIT);
      this.shock(ctx, land, center, t - HIT);
      // 번쩍임은 한 번뿐이다.
      const flash = clamp(1.15 - (t - HIT) / 1.6);
      if (flash > 0) {
        ctx.fillStyle = `rgba(255, 250, 232, ${flash ** 1.5})`;
        ctx.fillRect(0, 0, land.width, H);
      }
    }
    if (this.gloom(now) > 0.5 && (t < 0 || t > HIT + 4)) this.ash(ctx, land, now);
  }

  /** 천천히 숨 쉬듯 밝아지는 붉은 경보. */
  private alarm(ctx: CanvasRenderingContext2D, land: Land, t: number) {
    const pulse = 0.5 - 0.5 * Math.cos((t / 2.4) * Math.PI * 2);
    ctx.fillStyle = `rgba(214, 40, 30, ${0.13 * pulse})`;
    ctx.fillRect(0, GY - 30, land.width, H - GY + 30);
  }

  private mushroom(ctx: CanvasRenderingContext2D, x: number, t: number) {
    const fade = clamp((t - 13) / 9);
    if (fade >= 1) return;
    const grow = 1 - Math.exp(-t / 2.6);
    const top = GY - 6 - 38 * grow;
    const heat = clamp(1 - t / 9);
    const colors = heat > 0.6 ? ["#fffbe0", "#ffe07a", "#ff9a3a", "#d9542a"] : heat > 0.2 ? ["#ffd98a", "#f0803a", "#a8482c", "#5c3530"] : ["#b89a88", "#8a6f66", "#64504e", "#453a3e"];
    const puff = (cx: number, cy: number, rx: number, ry: number) => {
      for (let j = Math.ceil(-ry); j <= ry; j++)
        for (let i = Math.ceil(-rx); i <= rx; i++) {
          const [px, py] = [Math.round(cx + i), Math.round(cy + j)];
          const d = (i / rx) ** 2 + (j / ry) ** 2 + (noise((i + 200) >> 2, (j + 60 + Math.floor(t * 2)) >> 2, 473) - 0.5) * 0.35;
          if (d > 1 || py < 0 || BAYER[(py & 3) * 4 + (px & 3)] < fade) continue;
          // 위와 왼쪽이 밝고 아래로 갈수록 식는다.
          const tone = d * 1.6 + j / ry + noise((i + 200) >> 1, (j + 60) >> 1, 474) * 0.7;
          ctx.fillStyle = colors[tone < 0 ? 0 : tone < 0.9 ? 1 : tone < 1.8 ? 2 : 3];
          ctx.fillRect(px, py, 1, 1);
        }
    };
    puff(x, GY - 1, 16 + 26 * grow, 3 + 4 * grow);
    for (let y = top; y < GY; y += 4) puff(x + Math.sin(y / 6 + t) * 1.2, y, 6 + 3 * grow + ((y - top) / (GY - top)) ** 3 * 8, 4);
    puff(x, top + 9, 14 + 24 * grow, 3 + 3 * grow);
    puff(x, top, 10 + 46 * grow, 7 + 9 * grow);
  }

  /** 양쪽으로 퍼져 나가며 모든 것을 쓸어 가는 먼지 벽. */
  private shock(ctx: CanvasRenderingContext2D, land: Land, center: number, t: number) {
    const reach = t * 170;
    if (reach > land.width) return;
    for (const way of [-1, 1])
      for (let k = 0; k < 46; k++) {
        const x = Math.round(center + way * (reach - k));
        const tall = (1 - k / 46) * 22 * (0.6 + 0.4 * noise(k >> 1, Math.floor(t * 8), 475));
        for (let y = 0; y < tall + 8; y += 2) {
          if (noise(k, y, 476) < 0.35 + k / 80) continue;
          ctx.fillStyle = ["#e8d3ae", "#c4a27c", "#8d7160"][(k + y) % 3];
          ctx.fillRect(x, Math.round(GY + 8 - y), 2, 2);
        }
      }
  }

  private ash(ctx: CanvasRenderingContext2D, land: Land, now: number) {
    for (let i = 0; i < land.width / 11; i++) {
      const p = (now / (7000 + noise(i, 1, 477) * 5000) + noise(i, 2, 477)) % 1;
      const x = noise(i, 3, 477) * land.width + Math.sin(now / 1700 + i) * 6;
      const ember = i % 6 === 0;
      ctx.fillStyle = ember ? "#ff8a3a" : i % 2 ? "#a39a96" : "#77706f";
      ctx.fillRect(Math.round(x), Math.round(ember ? H - p * 60 : 16 + p * (H - 16)), 1, 1);
    }
  }
}
