/** 한 문명의 끝. 유성우가 쏟아지고 거대 운석이 충돌한 뒤, 재가 걷히면 구석기다. 언제 시작하고 끝나는지는 Rust가 정한다. */
import { GY, clamp, noise } from "./art";
import type { Effects } from "./effects";
import { IMPACT_RUIN, FRAGMENTS, SHOCK_SPEED, type Land } from "./land";

/** 초 단위 순서. `town.rs`의 `DOOM`이 지나면 새 시대가 된다. */
const FIRST = 6;
const EVERY = 1.35;
const COUNT = FRAGMENTS;
const FLIGHT = 1.7;
const DROP = 27;
const HIT = 30;
/** 다시 시작한 뒤 재가 걷히는 시간. */
const CLEAR = 12;

/** 시스템에서 움직임 줄이기를 켰으면 화면 전체의 섬광과 흔들림을 뺀다. */
const calm = matchMedia("(prefers-reduced-motion: reduce)");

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
  ruin(now: number, width: number) {
    const t = this.time(now);
    if (t < 0) return 0;
    if (t >= HIT) {
      const reach = (SHOCK_SPEED * Math.floor((t - HIT) * 5)) / 5;
      return IMPACT_RUIN + (1 - IMPACT_RUIN) * clamp(reach / width);
    }
    return (0.55 * Math.min(this.landed, COUNT)) / COUNT;
  }

  shake(ctx: CanvasRenderingContext2D, now: number) {
    const elapsed = this.time(now) - HIT;
    if (elapsed < 0 || elapsed > 2.6 || calm.matches) return;
    const scale = 1 - elapsed / 2.6;
    ctx.translate(Math.round(5 * scale * Math.sin(elapsed * 36)), Math.round(3 * scale * Math.cos(elapsed * 27)));
  }

  impacted(now: number) {
    return this.time(now) >= HIT;
  }

  update(land: Land, now: number, effects: Effects) {
    const t = this.time(now);
    if (t < 0) return;
    while (this.landed < COUNT && t >= FIRST + this.landed * EVERY + FLIGHT) {
      const target = land.fragment(this.landed++);
      effects.add("blast", target, GY - 8, 900, now);
      effects.add("blast", target + 7, GY - 3, 800, now, 120);
      effects.collapse(target - 10, 20, now);
      for (let k = 0; k < 3; k++) effects.add("soot", target + k * 4, GY - 10, 2600, now, 300 + k * 350);
    }
  }

  draw(ctx: CanvasRenderingContext2D, land: Land, now: number) {
    const t = this.time(now);
    const center = land.impactCenter();
    if (t >= 0 && t < HIT) {
      ctx.fillStyle = "rgba(115,42,28," + 0.23 * clamp(t / HIT) + ")";
      ctx.fillRect(0, -land.extra, land.width, land.height + land.extra);
      for (let i = 0; i < COUNT; i++) {
        const p = (t - FIRST - i * EVERY) / FLIGHT;
        if (p >= 0 && p < 1) this.rock(ctx, land.fragment(i) + 125 * (1 - p), (GY - 8) * p - land.extra * (1 - p), 3, t + i);
      }
      // 무리를 이룬 유성 뒤로 본체가 가까워진다.
      for (let i = 0; i < 34; i++) {
        const u = (t / (1.6 + noise(i, 1, 751) * 2.8) + noise(i, 2, 751)) % 1;
        const x = noise(i, 3, 751) * land.width + 90 - 145 * u;
        const y = 4 + u * 42 - land.extra * (1 - u);
        if (t < 1 || u > 0.86) continue;
        ctx.fillStyle = u < 0.6 ? "#ffd597aa" : "#ed845977";
        for (let j = 0; j < 6; j++) ctx.fillRect(Math.round(x + j * 3), Math.round(y - j), 3, 1);
        ctx.fillStyle = "#fff4c2";
        ctx.fillRect(Math.round(x), Math.round(y), 2, 2);
      }
      const approach = clamp((t - DROP) / (HIT - DROP));
      const p = 0.46 * clamp(t / DROP) + 0.54 * approach ** 1.6;
      const x = center + 216 * (1 - p),
        y = 5 + (GY - 10) * p - land.extra * (1 - p);
      const r = Math.round(2 + 20 * p);
      for (let j = 3; j >= 1; j--) {
        ctx.fillStyle = "#ff782318";
        for (let k = -r - j * 6; k <= r + j * 6; k++) {
          const w = Math.round(Math.sqrt((r + j * 6) ** 2 - k * k));
          ctx.fillRect(Math.round(x) - w, Math.round(y) + k, w * 2, 1);
        }
      }
      for (let i = 0; i < 46; i++) {
        const u = (t * 0.94 + noise(i, 0, 715)) % 1;
        const size = 1 + (i % 3);
        ctx.fillStyle = i % 3 ? "#ffad3c" : "#ffe6af";
        ctx.fillRect(Math.round(x + u * 150), Math.round(y - u * 48 + (noise(i, 1, 715) - 0.5) * r * 3), size * 2, size);
      }
      this.rock(ctx, x, y, r, t);
    }
    if (t >= HIT) {
      const elapsed = t - HIT;
      this.impact(ctx, center, elapsed, land.shore);
      this.shock(ctx, land, center, elapsed);
      const flash = clamp(1 - elapsed / 0.85);
      if (flash > 0 && !calm.matches) {
        ctx.fillStyle = "rgba(255,225,165," + flash + ")";
        ctx.fillRect(0, -land.extra, land.width, land.height + land.extra);
      }
    }
    if (this.gloom(now) > 0.5 && (t < 0 || t > HIT + 2)) this.ash(ctx, land, now);
  }

  private rock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number) {
    const frame = Math.floor(t * 10);
    // 불규칙한 화염 꼬리, 밝은 충격면, 검은 암석과 용암 균열.
    for (let i = r * 8; i >= 0; i--) {
      const p = i / (r * 8);
      const h = Math.ceil(r * (1 - p) * (1 + noise(i >> 1, frame, 811) * 0.6));
      for (const [j, c] of ["#c94724", "#ff852e", "#ffdb55", "#fff5b5"].entries()) {
        const size = Math.round(h * (1 - j * 0.24));
        ctx.fillStyle = c;
        ctx.fillRect(Math.round(x + i), Math.round(y - i * 0.36) - size, 2, size * 2);
      }
    }
    for (let a = -r - 2; a <= r + 2; a++)
      for (let b = -r - 2; b <= r + 2; b++) {
        const d = Math.hypot(a, b) / r + noise((a + r) >> 1, (b + r) >> 1, 812) * 0.19;
        if (d > 1.16) continue;
        const angle = t * 0.92;
        const u = Math.round(a * Math.cos(angle) - b * Math.sin(angle));
        const v = Math.round(a * Math.sin(angle) + b * Math.cos(angle));
        const n = noise((u + r) >> 1, (v + r) >> 1, 813);
        ctx.fillStyle =
          d > 1
            ? "#fff6b5"
            : d > 0.9 || n > 0.93 || Math.abs(u - 3 * Math.sin(v / 3)) < 0.65
              ? "#ff772b"
              : n > 0.65
                ? "#87433a"
                : n > 0.32
                  ? "#503638"
                  : "#302935";
        ctx.fillRect(Math.round(x) + a, Math.round(y) + b, 1, 1);
      }
  }

  private impact(ctx: CanvasRenderingContext2D, x: number, t: number, shore: number) {
    const heat = clamp(1 - t / 20);
    const radius = Math.round(22 + 38 * clamp(t * 1.5));
    for (let i = -radius; i <= radius; i++) {
      const h = Math.sqrt(1 - (i / radius) ** 2);
      const edge = Math.floor(3 * noise(i >> 1, 1, 839));
      ctx.fillStyle = "#302532";
      ctx.fillRect(x + i, GY - Math.round(7 * h) - edge, 1, Math.ceil(15 * h) + edge);
      ctx.fillStyle = heat > 0.6 ? "#ee5625" : heat > 0.18 ? "#a33822" : "#553736";
      ctx.fillRect(x + i, GY - Math.round(4 * h), 1, Math.ceil(9 * h));
      if (noise(i, Math.floor(t * 3), 839) < heat) {
        ctx.fillStyle = heat > 0.6 ? "#ffcf50" : "#f4742a";
        ctx.fillRect(x + i, GY - Math.round(h * 2), 1, Math.ceil(h * 5));
      }
    }
    for (const dir of [-1, 1])
      for (let i = 0; i < Math.min(165, t * 135); i++) {
        if (x + dir * (i + 18) > shore) break;
        const y = GY + 4 + Math.round(Math.sin(i * 0.12) * 3 + noise(i >> 2, dir, 752) * 4);
        ctx.fillStyle = "#3a2530";
        ctx.fillRect(x + dir * (i + 18), y - 1, 2, 4);
        if (heat > i / 200) {
          ctx.fillStyle = heat > 0.55 ? "#ffaf39" : "#db5124";
          ctx.fillRect(x + dir * (i + 18), y, 1, 2);
        }
      }
    // 충돌구 양쪽에 솟은 먼지와 고열의 파편이 식으며 흩어진다.
    for (let i = 0; i < 76; i++) {
      const p = (t * 0.44 + noise(i, 1, 753)) % 1;
      const dx = (noise(i, 2, 753) - 0.5) * (95 + p * 90);
      const y = GY - p * 53;
      const size = Math.ceil((4 + p * 12) * heat);
      ctx.fillStyle = p < 0.3 && heat > 0.55 ? "#ff7a2844" : i % 2 ? "#4f38466e" : "#94716e55";
      ctx.fillRect(Math.round(x + dx), Math.round(y), size, size);
      if (i % 2 && heat > 0.1) {
        ctx.fillStyle = "#ffbf57";
        ctx.fillRect(Math.round(x + dx + 5), Math.round(y), 1, 2);
      }
    }
    if (t < 2.2) {
      const r = Math.floor(112 * t);
      for (let j = 0; j <= 200; j++) {
        const a = (j * Math.PI) / 200;
        ctx.fillStyle = t < 1.2 ? "#ffe79e" : "#fda558aa";
        ctx.fillRect(x + Math.round(r * Math.cos(a)), GY - Math.round(r * 0.72 * Math.sin(a)), 4, 2);
      }
    }
    if (t > 7) return;
    for (let i = 0; i < 120; i++) {
      const age = t - noise(i, 1, 815) * 0.6;
      const y = GY - age * (22 + noise(i, 2, 816) * 95) + 19 * age * age;
      if (age < 0 || y > GY + 6) continue;
      const dx = (noise(i, 3, 817) - 0.5) * 180;
      ctx.fillStyle = i % 3 ? "#633f35" : "#ffac39";
      ctx.fillRect(Math.round(x + dx * age), Math.round(y), 1 + (i % 4), 1 + (i % 3));
    }
  }

  /** 양쪽으로 퍼져 나가며 모든 것을 쓸어 가는 먼지 벽. */
  private shock(ctx: CanvasRenderingContext2D, land: Land, center: number, t: number) {
    const reach = t * SHOCK_SPEED;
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
      ctx.fillRect(Math.round(x), Math.round(ember ? land.height - p * 60 : 16 - land.extra + p * (land.height + land.extra - 16)), 1, 1);
    }
  }
}
