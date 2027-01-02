/** 산에서 항구까지 오가는 수레, 네트워크만큼 드나드는 배, 앞바다의 큰 배. */
import { GY, RISE, noise, shadow, widthOf, type Sheet } from "../../art";
import { random } from "../../folk";
import type { Path, Pc } from "../../state";
import type { Frame } from "../../theme";
import { inside } from "../../inspection";
import { t } from "../../tongue";
import type { EuropeLand } from "./land";
import { Shipping, freighter } from "./ships";

type Cart = { x: number; way: 1 | -1; loaded: boolean };
type Boat = { x: number; y: number; going: "in" | "stay" | "out"; until: number };

export class Harbor {
  private boats: Boat[] = [];
  private carts: Cart[] = [];
  private lastCart = -1e9;
  private era = "";
  private lastBoat = -1e9;
  private flock = { x: -200, y: 14 + RISE, next: 0 };

  clear() {
    this.era = "";
  }

  settle(era: string) {
    if (era === this.era) return;
    this.era = era;
    this.boats = [];
    this.carts = [];
    this.lastBoat = -1e9;
  }

  update(land: EuropeLand, now: number, dt: number, evacuating: boolean, seaClosed: boolean, pc: Pc | null) {
    if (seaClosed) this.boats = [];
    else if (land.era.path || land.standing.length > 4) this.sail(land, now, dt, pc);
    if (land.era.path || land.standing.length > 4) this.haul(land, now, dt, evacuating);
    if (now > this.flock.next) {
      this.flock.x += 7 * dt;
      if (this.flock.x > land.width + 30) this.flock = { x: -30, y: random(8, 20) + RISE, next: now + random(20_000, 90_000) };
    }
  }

  /** 산에서 캔 것을 마을을 지나 항구로 나르고, 빈 수레로 돌아온다. 찻길이 생기면 차가 대신한다. */
  private haul(land: EuropeLand, now: number, dt: number, evacuating: boolean) {
    if (land.era.path === "road") {
      this.carts = [];
      return;
    }
    const [from, to] = [108, (land.bridgeEnd ?? land.shore - 8) - 26];
    if (!evacuating && this.carts.length < 2 && now - this.lastCart > 26_000) {
      this.lastCart = now;
      this.carts.push(
        this.lastCart && this.carts.length ? { x: from, way: 1, loaded: true } : { x: random(from, to), way: 1, loaded: true },
      );
    }
    for (const cart of this.carts) {
      cart.x += cart.way * (evacuating ? 40 : 9) * dt;
      if (cart.x > to) Object.assign(cart, { x: to, way: -1, loaded: false });
    }
    this.carts = this.carts.filter((cart) => cart.x >= from);
  }

  drawCarts(ctx: CanvasRenderingContext2D, sheet: Sheet, land: EuropeLand, path: Path, tick: number) {
    for (const cart of this.carts) {
      const name = land.era.path ? `cart/${cart.loaded ? path : "none"}` : "sled";
      const y = land.deck(cart.x + widthOf(name) / 2) + 1;
      if (y > 0) shadow(ctx, cart.x, widthOf(name), y);
      sheet.draw(ctx, name, tick >> 1, cart.x, y, cart.way < 0);
    }
  }

  /** 받는 양만큼 배가 들어오고, 보내는 양만큼 나간다. 해상에 위험이 닥치면 모두 달아난다. */
  private sail(land: EuropeLand, now: number, dt: number, pc: Pc | null) {
    const dock = land.shore + 55;
    const out = land.width + 6;
    const [down, up] = pc ? [pc.down, pc.up] : [0, 0];
    const count = (going: string) => this.boats.filter((b) => b.going === going).length;
    const launch = (going: "in" | "out", y: number) => {
      this.boats.push({ x: going === "in" ? out : dock, y, going, until: 0 });
      this.lastBoat = now;
    };

    if (now - this.lastBoat > 7000) {
      if (count("in") < down) launch("in", 7 + (this.boats.length % 2) * 4);
      else if (count("out") < up) launch("out", 2);
    }
    for (const boat of this.boats) {
      if (boat.going === "in") {
        boat.x -= 9 * dt;
        if (boat.x <= dock) Object.assign(boat, { going: "stay", until: now + 6000 });
      } else if (boat.going === "out") boat.x += 9 * dt;
      else if (now > boat.until) boat.going = "out";
    }
    this.boats = this.boats.filter((b) => b.x <= out);
  }

  /** 화면 안쪽 항로를 왕복하는 대표 선박. 네트워크 화물선과 다른 앞쪽 수로를 쓴다. */
  private shipping = new Shipping();
  /** 배와 열차가 부두에 서서 쉬는 중인지. */
  get moored() {
    return this.shipping.resting;
  }
  drawFerry(ctx: CanvasRenderingContext2D, land: EuropeLand, frame: Frame, closed: boolean) {
    this.shipping.draw(ctx, land, frame, closed);
  }
  drawSea(ctx: CanvasRenderingContext2D, land: EuropeLand, { sheet, tick, light: { dark }, now, pc, probe }: Frame) {
    for (const b of [...this.boats].sort((a, b) => a.y - b.y)) {
      const inbound = b.going !== "out";
      freighter(ctx, this.era, b.x, b.y, inbound, b.going !== "stay", now, dark);
      if (pc && inside(probe, Math.round(b.x), GY + b.y - 12, 24, 14)) {
        const rate = pc.now[inbound ? 3 : 4] / 10;
        probe.hint = { title: inbound ? t("네트워크 수신", "Network receive") : t("네트워크 송신", "Network send"), detail: rate.toFixed(1) + " MB/s" };
      }
    }
    if (land.era.crossing && land.bridgeEnd) sheet.draw(ctx, "fisher", 0, land.x(806));
    if (dark < 0.6) {
      for (let i = 0; i < 3; i++) {
        const t = tick / 60 + i * 2;
        sheet.draw(
          ctx,
          "gull",
          (tick + i * 5) % 16 < 5 ? 1 : 0,
          land.x(810) + i * 44 + Math.sin(t) * 26,
          -30 + i * 4 + Math.sin(t * 2.3) * 4,
        );
      }
      for (let i = 0; i < 3; i++)
        sheet.draw(ctx, "bird", (tick + i * 2) % 8 < 3 ? 1 : 0, this.flock.x + i * 9, this.flock.y - GY + ((i * 5) % 7));
    }
    const leap = tick % 170;
    if (leap < 8)
      sheet.draw(
        ctx,
        "fish",
        0,
        land.shore + 60 + noise(Math.floor(tick / 170), 1, 431) * 140 + leap,
        14 - Math.sin((leap / 8) * Math.PI) * 7,
      );
  }
}
