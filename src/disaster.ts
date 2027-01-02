import { drawFire, fireSites } from "./fire";
import { clamp, type Sheet } from "./art";
import { Hurricane } from "./hurricane";
import type { Land } from "./land";
import type { Disaster } from "./state";

export class Hazards {
  private event: Disaster | null = null;
  private start = 0;
  hurricane: Hurricane | null = null;

  sync(event: Disaster | null, now: number) {
    const fresh = event?.id !== this.event?.id || event?.kind !== this.event?.kind || (event?.phase === "active" && !this.active);
    if (fresh) this.start = now;
    if (event?.kind === "hurricane" && event.phase === "active") {
      if (fresh || !this.hurricane) this.hurricane = new Hurricane(now, event.level);
      else this.hurricane.strengthen(event.level);
    } else if (event?.kind === "fire" && event.phase === "active") this.hurricane = null;
    else this.hurricane?.easeOut(now);
    this.event = event;
  }

  get active() {
    return this.event?.phase === "active";
  }
  get storm() {
    return this.hurricane !== null;
  }
  /** 마지막 빗줄기가 걷히는 프레임에 바탕 하늘도 원래 날씨로 돌린다. */
  finishStorm(now: number) {
    if (!this.hurricane?.finished(now)) return false;
    this.hurricane = null;
    return true;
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
    this.hurricane?.front(ctx, land, now);
    if (!this.fire) return;
    const t = (now - this.start) / 1000;
    ctx.save();
    ctx.globalAlpha = clamp(t / 2) * Math.min(1, 0.55 + this.event!.level * 0.09);
    drawFire(ctx, (x, y, w, h, color) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    }, sheet, era, fireSites(land, this.event!.level), t);
    ctx.restore();
  }
}
