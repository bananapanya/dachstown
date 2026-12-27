/** 사람과 동물. 세션과 상관없이 마을에 사는 것들. 어느 테마에서나 쓴다. */
import { noise, shadow, widthOf, type Sheet } from "./art";
import type { Land } from "./land";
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

export const random = (low: number, high: number) => low + Math.random() * (high - low);

export class Folk {
  private people: Walker[] = [];
  private animals: Walker[] = [];
  private era = "";

  get moving() {
    const walking = (w: Walker) => !w.hidden && w.wait <= 0;
    return this.people.some(walking) || this.animals.some(walking);
  }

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

  update(land: Land, dt: number, dark: number, weather: Weather, evacuating: boolean) {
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
  }

  /** 앞줄 건물에 가려지는 `behind`와 그 앞에 서는 이들을 나눠 그린다. */
  draw(ctx: CanvasRenderingContext2D, sheet: Sheet, tick: number, behind: boolean) {
    for (const w of [...this.animals, ...this.people].sort((a, b) => a.lane - b.lane)) {
      if (w.hidden || w.lane < 8 !== behind) continue;
      shadow(ctx, w.x, widthOf(w.sprite), w.lane);
      const moving = w.wait <= 0;
      sheet.draw(
        ctx,
        w.sprite,
        moving && w.person ? tick >> 1 : 0,
        w.x,
        w.lane - (!w.person && moving && tick % 4 < 2 ? 1 : 0),
        w.flip,
      );
    }
  }
}
