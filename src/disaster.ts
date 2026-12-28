import { drawFire, fireSites } from "./fire";
import { clamp, GY, H, noise, type Sheet } from "./art";
import { Vortex } from "./vortex";
import type { Land } from "./land";
import type { Disaster } from "./state";

export class Hazards {
  private event: Disaster | null = null;
  private start = 0;
  vortex: Vortex | null = null;

  sync(event: Disaster | null, now: number) {
    if (event?.id !== this.event?.id) this.start = now;
    if (event?.kind !== "hurricane" || event.phase !== "active") this.vortex = null;
    else if (!this.vortex || this.event?.id !== event.id) this.vortex = new Vortex();
    this.event = event;
  }

  get active() {
    return this.event?.phase === "active";
  }
  get storm() {
    return this.active && this.event?.kind === "hurricane";
  }
  get fire() {
    return this.active && this.event?.kind === "fire";
  }

  approaching(now: number) {
    return this.active && now - this.start < 3000;
  }

  fires(land: Land, now: number) {
    if (!this.fire) return [];
    const t = (now - this.start) / 1000;
    return fireSites(land, this.event!.level)
      .filter((s) => t >= s.lit && t < 7.2 + s.lit * 1.24)
      .map((s) => s.x);
  }

  draw(ctx: CanvasRenderingContext2D, land: Land, now: number, sheet: Sheet, era: string) {
    if (!this.active) return;
    const t = (now - this.start) / 1000;
    const strength = clamp(t / 2) * Math.min(1, 0.55 + this.event!.level * 0.09);
    const dot = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    ctx.save();
    ctx.globalAlpha = strength;
    if (this.fire) {
      drawFire(ctx, dot, sheet, era, fireSites(land, this.event!.level), t);
    } else {
      const height = land.height + land.extra;
      dot(0, -land.extra, land.width, height, "#142d5366");
      // 수평으로 빠르게 흐르는 구름 띠와 바다에서 밀려오는 포말.
      for (let i = 0; i < land.width / 6; i++) {
        const x = land.width - ((noise(i, 2, 822) * (land.width + 70) + t * (35 + (i % 4) * 12)) % (land.width + 70));
        dot(x, -land.extra, 50, 4 + Math.floor(noise(i, 1, 823) * 11), i % 2 ? "#32446188" : "#586b8688");
      }
      for (let i = 0; i < ((land.width / 3) * height) / H; i++) {
        const y = ((noise(i, 3, 824) * height + t * 64) % height) - land.extra;
        const x = land.width - ((noise(i, 4, 825) * land.width + t * 155) % land.width);
        for (let k = 0; k < 3; k++) dot(x - 2 * k, y + k, 2, 1, "#d2eff688");
      }
      for (let i = 0; i < 55; i++) {
        const x = land.width - ((noise(i, 5, 826) * land.width + t * 105) % land.width);
        const y = 25 + noise(i, 6, 827) * 28 + Math.sin(t * 5 + i) * 7;
        dot(x, y, 3, 2, i % 2 ? "#a57c47" : "#7d923b");
        dot(x + 5, y, 12, 1, "#e0eef45c");
      }
      for (let x = land.shore + 4; x < land.width; x += 2) {
        const crest = Math.max(0, Math.sin(x / 10 + t * 4)) ** 3;
        const y = GY + 8 - Math.round(crest * 11);
        dot(x, y, 2, 12, "#365e8ec0");
        dot(x, y, 2, 2, "#d3f8ff");
        if (crest > 0.75) dot(x - 3, y - 3, 2, 1, "#ffffff");
      }
    }
    ctx.restore();
    this.vortex?.draw(ctx, now, t, land.extra);
  }
}
