/** 사람, 동물, 배, 차. 세션과 상관없이 마을에 사는 것들. */
import { GY, RISE, noise, shadow, widthOf, type Sheet } from "./art";
import type { Land } from "./land";
import type { Path, Pc } from "./state";
import type { Weather } from "./sky";

type Walker = {
  sprite: string;
  x: number;
  from: number;
  to: number;
  target: number;
  speed: number;
  wait: number;
  flip: boolean;
  hidden: boolean;
  seed: number;
  person: boolean;
  /** 땅에서 앞으로 나온 도트. 클수록 가깝다. */ lane: number;
};
type Cart = { x: number; way: 1 | -1; loaded: boolean };
type Boat = { sprite: string; x: number; y: number; going: "in" | "stay" | "out"; until: number };

const random = (low: number, high: number) => low + Math.random() * (high - low);

export class Folk {
  private people: Walker[] = [];
  private animals: Walker[] = [];
  private boats: Boat[] = [];
  private carts: Cart[] = [];
  private lastCart = -1e9;
  private era = "";
  private lastBoat = -1e9;
  private flock = { x: -200, y: 14 + RISE, next: 0 };

  /** 닥스보다는 뒤에서 다닌다. 찻길이 있으면 건너편 인도에 머문다. 앞줄 건물보다 뒤에 서면 가려진다. */
  private lane(land: Land, seed: number, kind: number) {
    return Math.floor(noise(seed, kind, 432) * (land.era.path === "road" ? 7.99 : kind ? 9.99 : 17.99));
  }

  /** 화면 폭이 바뀌면 자리를 새로 정한다. */
  clear() {
    this.era = "";
  }

  /** 도시가 자라면 사람이 는다. */
  settle(era: string, land: Land) {
    const [from, to] = land.era.city.map((x) => land.x(x));
    if (era !== this.era) {
      this.era = era;
      this.people = [];
      this.boats = [];
      this.carts = [];
      this.lastBoat = -1e9;
      this.animals = land.era.animals.map(([sprite, x, range], i) => {
        const at = land.x(x);
        return {
          sprite,
          x: at,
          from: at - range,
          to: at + range,
          target: at,
          speed: 3,
          wait: random(0, 9),
          flip: i % 2 > 0,
          hidden: false,
          seed: i,
          person: false,
          lane: this.lane(land, i, 0),
        };
      });
    }
    const count = Math.min(16, 2 + Math.round(land.standing.length * 0.55));
    while (this.people.length < count) {
      const i = this.people.length;
      const kid = i % 6 === 5;
      // 셋에 하나는 광장에 모여 있다.
      const square = land.x(land.era.spots.plaza) + 4;
      const x = i % 3 ? random(from + 6, to - 16) : square + random(-30, 30);
      const range = kid || i % 3 === 0 ? 30 : 70;
      this.people.push({
        sprite: kid ? `kid/${i % 3}` : `man/${era}/${i % land.era.folk}`,
        x,
        from: Math.max(from + 4, x - range),
        to: Math.min(to - 14, x + range),
        target: x,
        speed: kid ? 9 : random(3.5, 6),
        wait: random(0, 8),
        flip: false,
        hidden: false,
        seed: i,
        person: true,
        lane: this.lane(land, i, 1),
      });
    }
    this.people.length = count;
  }

  update(land: Land, now: number, dt: number, dark: number, weather: Weather, evacuating: boolean, seaClosed: boolean, pc: Pc | null) {
    const homes = land.era.homes.map((x) => land.x(x));
    const wet = weather === "rain" || weather === "snow";
    for (const w of [...this.people, ...this.animals]) {
      const share = evacuating ? 0 : dark > 0.7 ? 0.25 : wet ? 0.45 : 1;
      const inside = w.person ? noise(w.seed, 1, 430) >= share : evacuating && w.x > land.x(land.era.city[0]) - 60;
      if (inside) {
        // 사람은 가장 가까운 집으로 들어간다. 동물은 성문 쪽으로 달아난다.
        const home = homes.reduce((a, b) => (Math.abs(b - w.x) < Math.abs(a - w.x) ? b : a));
        w.target = home;
        if (Math.abs(w.x - home) < 2) w.hidden = true;
        w.wait = 0;
      } else if (w.hidden) {
        w.hidden = false;
        w.wait = random(0, 3);
        w.target = random(w.from, w.to);
      }
      if (w.hidden) continue;
      if (w.wait > 0) {
        w.wait -= dt;
        continue;
      }
      const far = w.target - w.x;
      const step = w.speed * (evacuating ? 5 : 1) * dt;
      if (Math.abs(far) <= step) {
        w.x = w.target;
        w.target = random(w.from, w.to);
        w.wait = random(2, w.person ? 9 : 14);
      } else {
        w.x += Math.sign(far) * step;
        w.flip = far < 0;
      }
    }
    if (seaClosed) this.boats = [];
    else if (land.era.path || land.standing.length > 4) this.sail(land, now, dt, pc);
    if (land.era.path || land.standing.length > 4) this.haul(land, now, dt, evacuating);
    if (now > this.flock.next) {
      this.flock.x += 7 * dt;
      if (this.flock.x > land.width + 30) this.flock = { x: -30, y: random(8, 20) + RISE, next: now + random(20_000, 90_000) };
    }
  }

  /** 산에서 캔 것을 마을을 지나 항구로 나르고, 빈 수레로 돌아온다. 찻길이 생기면 차가 대신한다. */
  private haul(land: Land, now: number, dt: number, evacuating: boolean) {
    if (land.era.path === "road") {
      this.carts = [];
      return;
    }
    const [from, to] = [108, (land.bridgeEnd ?? land.shore - 8) - 26];
    if (!evacuating && this.carts.length < 2 && now - this.lastCart > 26_000) {
      this.lastCart = now;
      this.carts.push(this.lastCart && this.carts.length ? { x: from, way: 1, loaded: true } : { x: random(from, to), way: 1, loaded: true });
    }
    for (const cart of this.carts) {
      cart.x += cart.way * (evacuating ? 40 : 9) * dt;
      if (cart.x > to) Object.assign(cart, { x: to, way: -1, loaded: false });
    }
    this.carts = this.carts.filter((cart) => cart.x >= from);
  }

  drawCarts(ctx: CanvasRenderingContext2D, sheet: Sheet, land: Land, path: Path, tick: number) {
    for (const cart of this.carts) {
      const name = land.era.path ? `cart/${cart.loaded ? path : "none"}` : "sled";
      const y = land.deck(cart.x + widthOf(name) / 2) + 1;
      if (y > 0) shadow(ctx, cart.x, widthOf(name), y);
      sheet.draw(ctx, name, tick >> 1, cart.x, y, cart.way < 0);
    }
  }

  /** 받는 양만큼 배가 들어오고, 보내는 양만큼 나간다. 해상에 위험이 닥치면 모두 달아난다. */
  private sail(land: Land, now: number, dt: number, pc: Pc | null) {
    const kind = land.era.boat;
    const dock = land.shore + 55;
    const out = land.width + 6;
    const [down, up] = pc ? [pc.down, pc.up] : [0, 0];
    const count = (going: string) => this.boats.filter((b) => b.going === going).length;
    const launch = (going: "in" | "out", y: number) => {
      const sprite = kind === "raft" ? kind : going === "out" ? "boat2" : "boat";
      this.boats.push({ sprite, x: going === "in" ? out : dock, y, going, until: 0 });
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
      else if (now > boat.until && (this.boats.length > 1 || boat.until === 0)) boat.going = "out";
    }
    this.boats = this.boats.filter((b) => b.x <= out);
  }

  /** 앞줄 건물에 가려지는 `behind`와 그 앞에 서는 이들을 나눠 그린다. */
  draw(ctx: CanvasRenderingContext2D, sheet: Sheet, tick: number, behind: boolean) {
    for (const w of [...this.animals, ...this.people].sort((a, b) => a.lane - b.lane)) {
      if (w.hidden || w.lane < 8 !== behind) continue;
      shadow(ctx, w.x, widthOf(w.sprite), w.lane);
      const moving = w.wait <= 0;
      sheet.draw(ctx, w.sprite, moving && w.person ? tick >> 1 : 0, w.x, w.lane - (!w.person && moving && tick % 4 < 2 ? 1 : 0), w.flip);
    }
  }

  /** 화면 안쪽 항로를 왕복하는 대표 선박. 네트워크 화물선과 다른 앞쪽 수로를 쓴다. */
  drawFerry(ctx: CanvasRenderingContext2D, sheet: Sheet, land: Land, right: number, now: number, dark: number) {
    const sprite = this.era === "medieval" ? "galleon" : land.era.boat;
    const scale = sprite === "ship" ? 1.38 : sprite === "galleon" ? 1.48 : 1.85;
    const w = Math.ceil(widthOf(sprite) * scale);
    const west = land.shore + 45,
      east = Math.max(west, right - w - 7);
    const phase = (now / (19000 + (east - west) * 105)) * Math.PI * 2;
    const x = Math.round(west + (east - west) * (0.5 - 0.5 * Math.cos(phase + 1.1)));
    const left = Math.sin(phase + 1.1) < 0;
    const y = GY + 20 + Math.round(Math.sin(now / 820));
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#16354a99";
    ctx.fillRect(x + 3, y, w - 5, 3);
    ctx.fillStyle = dark > 0.6 ? "#7cbadd" : "#d6fcff";
    for (let i = 0; i < 14; i++) {
      const k = (i * 5 + Math.floor(now / 180)) % 24;
      const u = left ? x + w - 8 + k : x + 6 - k;
      ctx.fillRect(u, y + 1 + (i % 3), (i % 4) + 1, 1);
    }
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    sheet.draw(ctx, sprite, 0, 0, -GY, left);
    ctx.restore();
  }
  drawSea(ctx: CanvasRenderingContext2D, sheet: Sheet, land: Land, tick: number, dark: number) {
    for (const b of [...this.boats].sort((a, b) => a.y - b.y)) sheet.draw(ctx, b.sprite, 0, b.x, b.y + ((tick >> 3) % 2), b.going === "in");
    if (land.era.crossing && land.bridgeEnd) sheet.draw(ctx, "fisher", 0, land.x(806));
    if (dark < 0.6) {
      for (let i = 0; i < 3; i++) {
        const t = tick / 60 + i * 2;
        sheet.draw(ctx, "gull", (tick + i * 5) % 16 < 5 ? 1 : 0, land.x(810) + i * 44 + Math.sin(t) * 26, -30 + i * 4 + Math.sin(t * 2.3) * 4);
      }
      for (let i = 0; i < 3; i++) sheet.draw(ctx, "bird", (tick + i * 2) % 8 < 3 ? 1 : 0, this.flock.x + i * 9, this.flock.y - GY + ((i * 5) % 7));
    }
    const leap = tick % 170;
    if (leap < 8)
      sheet.draw(ctx, "fish", 0, land.shore + 60 + noise(Math.floor(tick / 170), 1, 431) * 140 + leap, 14 - Math.sin((leap / 8) * Math.PI) * 7);
  }
}
