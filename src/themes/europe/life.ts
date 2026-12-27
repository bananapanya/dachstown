/** 유럽 문명에 사는 것들. 산 아래 밭과 정원, 찻길, 항구, 하늘의 비행기. */
import { GY, H, RISE, clamp, noise, type Sheet } from "../../art";
import { SEA } from "../../land";
import type { Frame, Life } from "../../theme";
import { railOpen } from "./freight";
import { Garden } from "./garden";
import { Harbor } from "./harbor";
import type { EuropeLand } from "./land";

export class EuropeLife implements Life {
  private garden = new Garden();
  private harbor = new Harbor();
  /** 재난 중에 서둘러 빠져나간 거리와, 빠져나가서 아직 돌아오지 않은 차. */
  private rush = 0;
  private fled = new Set<number>();

  constructor(private land: EuropeLand) {}

  settle({ era }: { era: string }) {
    this.harbor.settle(era);
  }

  clear() {
    this.harbor.clear();
  }

  update(frame: Frame) {
    this.harbor.update(this.land, frame.now, frame.dt, frame.fleeing, closed(frame), frame.pc);
  }

  floor(ctx: CanvasRenderingContext2D, frame: Frame) {
    const { plan, light, weather, now, tick, sheet, fleeing } = frame;
    this.water(ctx, tick, light.dark);
    if (frame.over) return;
    if (plan.ruin < 0.45) this.garden.draw(ctx, sheet, this.land, plan.era, plan.points, now, light, weather === "snow", fleeing);
    // 앞바다 풍력 발전기의 날개가 불빛 앞에서 돈다.
    this.lighthouse(ctx, plan.era, now, tick);
  }

  far(ctx: CanvasRenderingContext2D, frame: Frame) {
    if (this.railway && !frame.ending) this.plane(ctx, frame.sheet, frame.now);
    if (!closed(frame)) this.harbor.drawSea(ctx, frame.sheet, this.land, frame.tick, frame.light.dark, frame.now);
  }

  behind() {}

  among(ctx: CanvasRenderingContext2D, frame: Frame) {
    if (this.land.era.path === "road" && this.land.standing.some((s) => s.piece.name === "tunnel")) this.traffic(ctx, frame);
    this.harbor.drawCarts(ctx, frame.sheet, this.land, frame.plan.path, frame.tick);
  }

  near(ctx: CanvasRenderingContext2D, frame: Frame) {
    const { plan, right, now, light, hero, resting } = frame;
    if (plan.points >= 4) this.harbor.drawFerry(ctx, hero, this.land, right, now, light.dark, plan.points, closed(frame), resting);
  }

  /** 열차는 자주 그려야 미끄러지듯 달린다. 아무도 일하지 않으면 배와 열차가 부두에서 쉰다. */
  pace(points: number) {
    if (points >= railOpen && !this.harbor.moored) return "busy";
    return points >= 4 ? "slow" : "still";
  }

  /** 산 어귀의 터널이 온전한지. */
  private get railway() {
    return this.land.era.path === "road" && this.land.standing.some((s) => s.piece.name === "tunnel" && s.up === 1 && !s.ruined);
  }

  /** 물결과 폭포. */
  private water(ctx: CanvasRenderingContext2D, tick: number, dark: number) {
    const { land } = this;
    const [spark, dim] = dark > 0.6 ? ["#5a78b8", "#34508a"] : ["#d8f3f8", "#8fd0e2"];
    const beat = tick >> 2;
    for (let i = 0; i < (land.width - land.shore) / 4; i++) {
      // 가까울수록 물결이 길다.
      const d = Math.floor(noise(i, beat, 460) ** 1.5 * (H - GY + SEA)) - SEA;
      const from = land.coast(d) + 3;
      ctx.fillStyle = d < 8 ? spark : dim;
      ctx.fillRect(Math.floor(from + noise(i, beat, 461) * (land.width - from)), GY + d, 2 + Math.max(0, d >> 2), 1);
    }
    ctx.fillStyle = dark > 0.6 ? "#7f9ad0" : "#ffffff";
    for (let i = 0; i < 5; i++) ctx.fillRect(66 + (i % 3), 22 + RISE + ((tick * 2 + i * 7) % 31), 1, 2);
  }

  private lighthouse(ctx: CanvasRenderingContext2D, era: string, now: number, tick: number) {
    const tower = this.land.standing.find((s) => s.piece.name === "lighthouse" && s.up === 1 && !s.ruined);
    if (!tower) return;
    const x = tower.x + 7;
    if (era === "medieval") {
      ctx.fillStyle = tick % 3 ? "#ffb320" : "#ff7331";
      ctx.fillRect(x - 1, GY - 31 - (tick % 3), 2, 4 + (tick % 3));
      ctx.fillStyle = "#fff178";
      ctx.fillRect(x, GY - 29, 1, 3);
    } else if (era === "modern" || era === "industrial") {
      const reach = Math.round(43 * Math.cos(now / 1250));
      ctx.fillStyle = "rgba(255,242,176,0.42)";
      for (let i = 0; i < Math.abs(reach); i++) {
        const r = Math.floor(i / 9);
        ctx.fillRect(x + Math.sign(reach) * i, GY - 24 - r, 1, r * 2 + 1);
      }
    }
  }

  private plane(ctx: CanvasRenderingContext2D, sheet: Sheet, now: number) {
    const { width } = this.land;
    const flight = ((now / 1000) % 80) * 34;
    if (flight < width) sheet.draw(ctx, "plane", 0, width - flight, -40 - RISE / 2 + (flight / width) * 6, true);
  }

  private traffic(ctx: CanvasRenderingContext2D, { plan, now, dt, fleeing, sheet }: Frame) {
    const { land, fled } = this;
    if (fleeing && fled.size < 6) this.rush += 90 * dt;
    // 산 어귀의 터널에서 나와 마을을 지나 다리 건너 항구로 들어간다.
    const [from, to] = [104, land.bridgeEnd ?? land.shore];
    const t = now / 1000;
    const lane = to - from;
    const cars =
      plan.era === "future" ? ["pod0", "bus0", "pod1", "bus1", "pod2", "pod0"] : ["car0", "bus0", "car1", "bus1", "car2", "car0"];
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, 0, lane, H);
    ctx.clip();
    const list = cars.flatMap((car, i) => {
      const left = i % 2 === 1;
      const at = (t * (13 + i * 2) + i * lane * 0.23 + this.rush) % (lane + 200);
      if (at > lane) {
        if (fleeing) fled.add(i);
        else fled.delete(i);
      }
      if (at > lane || fled.has(i)) return [];
      const x = left ? to - at : from + at - 26;
      const y = land.deck(x + 10);
      return [{ car, left, x, y: y + (left ? 4 : 0) * clamp(y / 12) - (car.startsWith("pod") ? 1 : 0) }];
    });
    for (const { car, left, x, y } of list.sort((a, b) => a.y - b.y)) sheet.draw(ctx, car, 0, x, y, left);
    ctx.restore();
  }
}

/** 해상에 위험이 닥쳤거나 아직 배가 없다. */
const closed = ({ plan, ending, storm }: Frame) => ending || storm || plan.points < 4;
