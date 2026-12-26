/** 한 문명의 끝. 유성우가 쏟아지고 거대 운석이 충돌한 뒤, 재가 걷히면 구석기다. 언제 시작하고 끝나는지는 Rust가 정한다. */
import { GY, H, clamp, noise } from "./art";
import type { Effects } from "./effects";
import { IMPACT_RUIN, LANDMARK, type Land } from "./land";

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
    if (t >= HIT) return Math.min(1.01, IMPACT_RUIN + Math.floor((t - HIT) * 5) * 0.09);
    return Math.round((0.55 * Math.min(this.landed, COUNT)) / COUNT / 0.11) * 0.11;
  }

  private center(land: Land) {
    const s = land.standing.find((q) => q.piece.breaks === LANDMARK);
    return Math.round(s ? s.x + s.piece.w / 2 : land.x(570));
  }

  impacted(now: number) {
    return this.time(now) >= HIT;
  }

  private fragment(land: Land, i: number) {
    const [from, to] = land.era.city.map((x) => land.x(x));
    return from + 10 + noise(i, 1, 470) * (to - from - 20);
  }

  update(land: Land, now: number, effects: Effects) {
    const t = this.time(now);
    if (t < 0) return;
    while (this.landed < COUNT && t >= FIRST + this.landed * EVERY + FLIGHT) {
      const target = this.fragment(land, this.landed++);
      effects.add("blast", target, GY - 8, 900, now);
      effects.add("blast", target + 7, GY - 3, 800, now, 120);
      effects.collapse(target - 10, 20, now);
      for (let k = 0; k < 3; k++) effects.add("soot", target + k * 4, GY - 10, 2600, now, 300 + k * 350);
    }
  }

  draw(ctx: CanvasRenderingContext2D, land: Land, now: number) {
    const t = this.time(now);
    const center = this.center(land);
    if (t >= 0 && t < HIT) {
      ctx.fillStyle = "rgba(115,42,28," + (0.23 * clamp(t / HIT)) + ")";
      ctx.fillRect(0, 0, land.width, H);
      for (let i = 0; i < COUNT; i++) {
        const p = (t - FIRST - i * EVERY) / FLIGHT;
        if (p >= 0 && p < 1)
          this.rock(ctx, this.fragment(land,i) + 125*(1-p), (GY-8)*p, 3, t+i);
      }
      //  먼 하늘의 작은 불씨가 마지막 3초에 급격히 커진다.
      const approach = clamp((t - DROP) / (HIT - DROP));
      const p = 0.25 * clamp(t / DROP) + 0.75 * approach ** 1.6;
      this.rock(ctx, center + 138*(1-p), 5 + (GY-9)*p, Math.round(2 + p*14), t);
    }
    if (t >= HIT) {
      const elapsed = t-HIT;
      this.impact(ctx, center, elapsed);
      this.shock(ctx, land, center, elapsed);
      const flash = clamp(1 - elapsed / 0.85);
      if (flash > 0) {
        ctx.fillStyle = "rgba(255,225,165," + flash + ")";
        ctx.fillRect(0, 0, land.width, H);
      }
    }
    if (this.gloom(now) > 0.5 && (t < 0 || t > HIT + 2)) this.ash(ctx, land, now);
  }

  private rock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
    const frame = Math.floor(t*10);
    // 불규칙한 화염 꼬리, 밝은 충격면, 검은 암석과 용암 균열.
    for (let i = r*8; i >= 0; i--) {
      const p = i/(r*8);
      const h = Math.ceil(r*(1-p)*(1+noise(i>>1,frame,811)*0.6));
      for (const [j,c] of ["#c94724","#ff852e","#ffdb55","#fff5b5"].entries()) {
        const size = Math.round(h*(1-j*0.24));
        ctx.fillStyle = c;
        ctx.fillRect(Math.round(x+i), Math.round(y-i*0.36)-size, 2, size*2);
      }
    }
    for (let a = -r-2; a <= r+2; a++)
      for (let b = -r-2; b <= r+2; b++) {
        const d = Math.hypot(a,b) / r + noise((a+r)>>1,(b+r)>>1,812)*0.19;
        if (d > 1.16) continue;
        const n = noise((a+r)>>1,(b+r)>>1,813);
        ctx.fillStyle = d>1 ? "#fff6b5" : d>0.9 || n>0.93 ? "#ff772b" : n>0.65 ? "#87433a" : n>0.32 ? "#503638" : "#302935";
        ctx.fillRect(Math.round(x)+a,Math.round(y)+b,1,1);
      }
  }

  private impact(ctx: CanvasRenderingContext2D, x: number, t: number) {
    for (let i=0;i<65;i++) {
      const h = Math.sqrt(1-((i-32)/32)**2);
      ctx.fillStyle = "#483431";
      ctx.fillRect(Math.round(x)-32+i,GY-Math.round(3*h),1,Math.ceil(9*h));
      if (t < 17 && noise(i,Math.floor(t*4),814)>t/17) {
        ctx.fillStyle = t<6 ? "#ffbb48":"#cf512b";
        ctx.fillRect(Math.round(x)-32+i,GY+1,1,Math.ceil(3*h));
      }
    }
    if (t > 7) return;
    for (let i=0;i<120;i++) {
      const age = t - noise(i,1,815)*0.6;
      const y = GY - age*(22+noise(i,2,816)*95) + 19*age*age;
      if (age<0 || y>GY+6) continue;
      const dx = (noise(i,3,817)-0.5)*180;
      ctx.fillStyle = i%3 ? "#633f35" : "#ffac39";
      ctx.fillRect(Math.round(x+dx*age),Math.round(y),1+i%4,1+i%3);
    }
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
