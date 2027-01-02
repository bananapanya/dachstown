/** 한 문명의 끝. 유성우가 쏟아지고 거대 운석이 충돌한 뒤, 재가 걷히면 구석기다. 언제 시작하고 끝나는지는 Rust가 정한다. */
import { GY, clamp, noise } from "./art";
import type { Effects } from "./effects";
import { FRAGMENTS, type Land } from "./land";
import { impactRuin, type Meteor } from "./meteor";

/** 초 단위 순서. `town.rs`의 `DOOM`이 지나면 새 시대가 된다. */
const FIRST = 6;
const EVERY = 1.35;
const COUNT = FRAGMENTS;
const FLIGHT = 1.7;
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
  ruin(now: number, land: Land) {
    const t = this.time(now);
    if (t < 0) return 0;
    if (t >= HIT) return impactRuin(t - HIT, land.shockSpeed, land.width);
    return (0.55 * Math.min(this.landed, COUNT)) / COUNT;
  }

  shake(ctx: CanvasRenderingContext2D, now: number, land: Land) {
    const elapsed = this.time(now) - HIT - this.peakDelay(land);
    if (elapsed < 0 || elapsed > 2.6 || calm.matches) return;
    const scale = 1 - elapsed / 2.6;
    ctx.translate(Math.round(5 * scale * Math.sin(elapsed * 36)), Math.round(3 * scale * Math.cos(elapsed * 27)));
  }

  impacted(now: number) {
    return this.time(now) >= HIT;
  }

  private peakDelay(land: Land) {
    if (land.meteors.length < 2) return 0;
    return land.meteors.reduce((peak, m) => m.radius > peak.radius ? m : peak).delay;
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
    if (t < 0) {
      if (this.gloom(now) > 0.5) this.ash(ctx, land, now);
      return;
    }
    if (t < HIT) {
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
    }
    for (const site of land.meteors) {
      const age = t - HIT - site.delay;
      if (age < -site.flight) continue;
      if (age < 0) {
        this.incoming(ctx, site, land.extra, age);
        continue;
      }
      if (land.meteors.length > 1) {
        this.fissures(ctx, site, age, land.height);
        this.plume(ctx, site, age);
      }
      ctx.save();
      ctx.translate(site.x, site.y);
      const scale = site.radius / 22;
      ctx.scale(scale, scale);
      ctx.translate(0, -GY);
      this.impact(ctx, 0, age, (land.shore - site.x) / scale);
      ctx.restore();
      if (site.building && age < 2.2) this.masonry(ctx, land.masonryOf(site.building), site, age);
      this.shock(ctx, land, site, age);
    }
    if (t >= HIT) {
      const age = t - HIT - this.peakDelay(land);
      if (age >= 0 && age < 0.85 && !calm.matches) {
        ctx.fillStyle = "rgba(255,225,165," + (1 - age / 0.85) + ")";
        ctx.fillRect(0, -land.extra, land.width, land.height + land.extra);
      }
    }
    if (t > HIT + 2) this.ash(ctx, land, now);
  }

  private incoming(ctx: CanvasRenderingContext2D, site: Meteor, extra: number, age: number) {
    const approach = clamp(1 + age / 3);
    const p = 0.46 * clamp((age + site.flight) / (site.flight - 3)) + 0.54 * approach ** 1.6;
    const x = Math.round(site.x + site.drift * (1 - p));
    const y = Math.round((5 - extra) * (1 - p) + (site.y - 5) * p);
    const r = Math.round(2 + (site.radius - 2) * p);
    const t = age + site.flight;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(Math.sign(site.drift), 1);
    for (let j = 3; j >= 1; j--) {
      ctx.fillStyle = "#ff782318";
      for (let k = -r - j * 6; k <= r + j * 6; k++) {
        const w = Math.round(Math.sqrt((r + j * 6) ** 2 - k * k));
        ctx.fillRect(-w, k, w * 2, 1);
      }
    }
    for (let i = 0; i < 46; i++) {
      const u = (t * 0.94 + noise(i, 0, 715)) % 1;
      const size = 1 + (i % 3);
      ctx.fillStyle = i % 3 ? "#ffad3c" : "#ffe6af";
      ctx.fillRect(Math.round(u * 150), Math.round(-u * 48 + (noise(i, 1, 715) - 0.5) * r * 3), size * 2, size);
    }
    this.rock(ctx, 0, 0, r, t);
    ctx.restore();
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
    const cos = Math.cos(t * 0.92), sin = Math.sin(t * 0.92);
    for (let a = -r - 2; a <= r + 2; a++)
      for (let b = -r - 2; b <= r + 2; b++) {
        const d = Math.hypot(a, b) / r + noise((a + r) >> 1, (b + r) >> 1, 812) * 0.19;
        if (d > 1.16) continue;
        const u = Math.round(a * cos - b * sin);
        const v = Math.round(a * sin + b * cos);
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

  /** 지붕과 탑을 원래 서 있던 자리에서 떼어 낸다. 떨어진 조각은 먼지 속으로 가라앉는다. */
  private masonry(ctx: CanvasRenderingContext2D, tile: HTMLCanvasElement, site: Meteor, age: number) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = clamp((2.2 - age) * 2);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 5; col++) {
        const sx = Math.floor(col * tile.width / 5), sy = Math.floor(row * tile.height / 3);
        const w = Math.floor((col + 1) * tile.width / 5) - sx, h = Math.floor((row + 1) * tile.height / 3) - sy;
        const spin = noise(col, row, site.radius) - 0.5;
        const offset = sx + w / 2 - tile.width / 2;
        const x = site.x + offset + age * (offset * 1.8 + spin * 37);
        const y = site.y - tile.height + sy + h / 2 - age * (36 + 36 * (spin + 0.5)) + 31 * age * age;
        if (y > site.y + h / 2) continue;
        ctx.save();
        ctx.translate(Math.round(x), Math.round(y));
        ctx.rotate(Math.round(age * spin * 14) * Math.PI / 12);
        ctx.drawImage(tile, sx, sy, w, h, -Math.floor(w / 2), -Math.floor(h / 2), w, h);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /** 충돌구에서 앞쪽 비탈까지 갈라진다. 불빛이 식은 뒤에도 같은 자리에 검은 틈이 남는다. */
  private fissures(ctx: CanvasRenderingContext2D, site: Meteor, age: number, height: number) {
    const depth = height - site.y;
    const end = Math.min(depth, Math.floor(age * 48));
    const heat = clamp(1 - age / 18);
    for (const branch of [-1, 0, 1]) {
      let previous = site.x;
      const bend = (i: number) => noise(i, branch + 2, site.radius) - 0.5;
      for (let j = 0; j <= end; j++) {
        const segment = Math.floor(j / 7);
        const t = (j % 7) / 7;
        const jag = (bend(segment) * (1 - t) + bend(segment + 1) * t) * Math.min(13, j * 0.7);
        const x = Math.round(site.x + branch * j * (1.2 + site.radius / 38) + jag);
        const left = Math.min(previous, x);
        const w = 2 + Math.abs(x - previous) + Math.floor(3 * (1 - j / depth));
        ctx.fillStyle = "#35252d";
        ctx.fillRect(left, site.y + j, w, 1);
        if (heat > 0.08) {
          ctx.fillStyle = heat > 0.63 ? "#ffb748" : heat > 0.3 ? "#dc6338" : "#8c4838";
          ctx.fillRect(left + 1, site.y + j, Math.max(1, w - 3), 1);
        }
        previous = x;
      }
    }
  }

  /** 먼지 기둥은 충돌구에서 부풀어 올라 같은 바람에 기울고, 마지막 불씨가 식으면 걷힌다. */
  private plume(ctx: CanvasRenderingContext2D, site: Meteor, age: number) {
    const last = Math.min(30, Math.floor(age / 0.48));
    ctx.save();
    for (let i = Math.max(0, last - 11); i <= last; i++) {
      const t = age - i * 0.48;
      if (t > 5.3) continue;
      const drift = noise(i, site.radius, 807);
      const x = site.x + (8 + 3 * drift) * t + (drift - 0.5) * 20;
      const y = site.y - 5 - 13 * t;
      const r = Math.round((4 + 3.8 * t) * site.radius / 22);
      ctx.globalAlpha = clamp(t * 3) * clamp(1 - t / 5.3) * (1 - i / 43);
      for (let band = -r; band <= r; band += 2) {
        const span = Math.round(Math.sqrt(r * r - band * band));
        const left = Math.round(x - span);
        ctx.fillStyle = band < -r / 2 ? "#95716b" : "#503c48";
        ctx.fillRect(left, Math.round(y + band), 2 * span, 2);
        ctx.fillStyle = t < 1.2 ? "#ff9d50" : t < 2.2 ? "#a9624e" : "#6c5056";
        ctx.fillRect(left, Math.round(y + band), Math.ceil(span * (1.2 - drift * 0.4)), 2);
      }
    }
    ctx.restore();
  }

  /** 양쪽으로 퍼져 나가며 모든 것을 쓸어 가는 먼지 벽. */
  private shock(ctx: CanvasRenderingContext2D, land: Land, site: Meteor, t: number) {
    const reach = t * land.shockSpeed;
    if (reach > land.width) return;
    for (const way of [-1, 1])
      for (let k = 0; k < 46; k++) {
        const x = Math.round(site.x + way * (reach - k));
        if (x < 0 || x >= land.width) continue;
        const travel = clamp(Math.abs(x - site.x) / 44);
        const floor = site.y + (land.shockFloor(x) - site.y) * travel;
        const tall = (1 - k / 46) * 22 * (0.6 + 0.4 * noise(k >> 1, Math.floor(t * 8), 475));
        for (let y = 0; y < tall + 8; y += 2) {
          if (noise(k, y, 476) < 0.35 + k / 80) continue;
          ctx.fillStyle = ["#e8d3ae", "#c4a27c", "#8d7160"][(k + y) % 3];
          ctx.fillRect(x, Math.round(floor + 8 - y), 2, 2);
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
