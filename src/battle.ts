/** 쳐들어온 적과 막는 병사. 언제 오고 물러나는지는 Rust가 정하고, 여기서는 보여 주기만 한다. */
import { ART, GY, H, noise, shadow, widthOf, type Sheet } from "./art";
import type { Effects } from "./effects";
import { LANDMARK, type Land } from "./land";
import type { Battle } from "./state";

type GunKind = "treb" | "cannon" | "tank";
type Fighter = { sprite: string; x: number; line: number; /** 땅에서 앞으로 나온 도트. */ lane: number; delay: number; foe: boolean };
type Gun = { kind: GunKind; x: number; line: number; lane: number; fired: number };
type Boss = { kind: "dragon" | "overlord"; x: number; y: number; state: "come" | "burn" | "fall" | "leave"; since: number };
type Jet = { x: number; y: number; way: 1 | -1; /** 다음 폭탄을 떨어뜨릴 자리. */ drop: number };
type Ship = { sprite: "pirateship" | "carrier"; x: number; acted: number };
type Hero = { x: number; y: number; flip: boolean };

/** 한 단계에 새로 나타나는 것. */
type Wave = { foes?: string[]; guns?: GunKind[]; jets?: number; ship?: Ship["sprite"]; boss?: Boss["kind"] };
type Army = { guard: string; guards: number; shot: "arrow" | "tracer"; air?: "jet" | "drone"; /** 오류 2, 3, 4, 5번째. */ waves: [Wave, Wave, Wave, Wave] };

const ARMIES: Record<string, Army> = {
  camp: {
    guard: "man/camp/2",
    guards: 2,
    shot: "arrow",
    waves: [{ foes: ["wolf", "wolf", "wolf"] }, { foes: ["bear", "wolf", "wolf"] }, { foes: ["bear", "bear"] }, { foes: ["mammoth"] }],
  },
  village: {
    guard: "guard/bow",
    guards: 2,
    shot: "arrow",
    waves: [{ foes: ["wolf", "foe/torch", "foe/sword"] }, { foes: ["foe/torch", "foe/spear", "foe/sword", "foe/torch"] }, { foes: ["bear", "bear", "foe/torch"] }, { foes: ["giant"] }],
  },
  medieval: {
    guard: "guard/bow",
    guards: 3,
    shot: "arrow",
    waves: [
      { foes: ["foe/shield", "foe/torch", "foe/spear", "foe/sword", "foe/spear"] },
      { foes: ["foe/torch", "foe/sword", "foe/shield", "foe/torch"], guns: ["treb"] },
      { foes: ["siege"] },
      { boss: "dragon" },
    ],
  },
  capital: {
    guard: "guard/bow",
    guards: 3,
    shot: "arrow",
    waves: [
      { foes: ["foe/pirate/0", "foe/pirate/1", "foe/pirate/2", "foe/pirate/1", "foe/pirate/0"] },
      { foes: ["foe/pirate/2", "foe/pirate/1", "foe/pirate/2"], guns: ["cannon", "cannon"] },
      { ship: "pirateship" },
      { boss: "dragon" },
    ],
  },
  modern: {
    guard: "man/modern/3",
    guards: 3,
    shot: "tracer",
    waves: [{ foes: ["foe/rifle", "foe/rifle", "foe/rifle", "foe/rifle"], guns: ["tank"] }, { guns: ["tank"], jets: 2 }, { ship: "carrier" }, { boss: "overlord" }],
  },
  future: {
    guard: "man/future/3",
    guards: 3,
    shot: "tracer",
    air: "drone",
    waves: [{ foes: ["foe/bot", "foe/bot", "foe/bot", "foe/bot"] }, { foes: ["foe/bot", "foe/bot"], guns: ["tank"], jets: 3 }, { ship: "carrier" }, { boss: "overlord" }],
  },
};

/** 앞줄에서 물러난 거리(음수면 도시 안 도로까지 들어간다), 뒤따르는 간격, 다시 쏘기까지, 당기는 시간, 포탄이 나가는 자리. */
const GUNS: Record<GunKind, { back: number; gap: number; lane: number; load: number; throw: number; muzzle: [number, number] }> = {
  treb: { back: 130, gap: 0, lane: 3, load: 3600, throw: 450, muzzle: [16, -34] },
  cannon: { back: 62, gap: 24, lane: 8, load: 3000, throw: 0, muzzle: [17, 0] },
  tank: { back: -30, gap: -38, lane: 11, load: 2400, throw: 0, muzzle: [27, 0] },
};
/** 서서 싸울 때 세 번째 그림으로 내려치는 큰 적. */
const HUGE = new Set(["mammoth", "giant"]);

/** 적이 앞줄에 닿기까지의 시간. 그 전에는 건물이 무너지지 않는다. */
export const ARRIVE = 7000;

export class War {
  battle: Battle | null = null;
  private started = 0;
  private army = ARMIES.medieval;
  private fighters: Fighter[] = [];
  private guns: Gun[] = [];
  private jets: Jet[] = [];
  private ship: Ship | null = null;
  private boss: Boss | null = null;
  private heroes: Hero[] = [];
  private lastShot = 0;
  private raised = 1;

  get busy() {
    return this.battle !== null || this.boss !== null || this.ship !== null || [this.fighters, this.guns, this.jets, this.heroes].some((q) => q.length > 0);
  }
  /** 성 앞에서 적을 막는 줄. 싸우고 있을 때만 있다. */
  front(land: Land) {
    return this.battle?.phase === "fight" ? land.x(land.era.city[0]) - 6 : null;
  }
  /** 바다에 적의 배가 있다. */
  get atSea() {
    return this.ship !== null;
  }
  age(now: number) {
    return now - this.started;
  }

  sync(battle: Battle | null, era: string, land: Land, now: number, effects: Effects) {
    const before = this.battle;
    this.battle = battle;
    if (!battle) return;
    if (before?.id !== battle.id) {
      this.started = now;
      this.raised = 1;
      this.army = ARMIES[era] ?? ARMIES.medieval;
      [this.fighters, this.guns, this.jets, this.heroes] = [[], [], [], []];
      this.ship = this.boss = null;
    }
    if (battle.phase === "fight") while (this.raised < Math.min(5, battle.level)) this.reinforce(++this.raised, land, now);
    if (battle.phase === "won" && before?.phase !== "won") {
      const [from, to] = land.era.city.map((x) => land.x(x));
      effects.fireworks(from, to, now + 1200, 12 + battle.level * 3);
    }
  }

  /** 단계가 오를 때마다 새로운 적이 뒤따라온다. */
  private reinforce(level: number, land: Land, now: number) {
    const line = land.x(land.era.city[0]) - 22;
    const late = now - this.started;
    const add = (sprite: string, foe = true) => {
      const n = this.fighters.filter((f) => f.foe === foe).length;
      const lane = 3 + (n % 3) * 2;
      this.fighters.push(
        foe
          ? { sprite, x: 40 - n * 12, line: HUGE.has(sprite) ? line - 12 : line - n * 11 - noise(n, 1, 440) * 5, lane: HUGE.has(sprite) ? 8 : lane, delay: late + n * 180, foe }
          : { sprite, x: land.x(land.era.homes[0]) + 60 + n * 20, line: line + 34 + n * 10, lane, delay: late + n * 250, foe },
      );
    };
    const wave = this.army.waves[level - 2];
    wave.foes?.forEach((sprite) => add(sprite));
    if (level === 2) for (let i = 0; i < this.army.guards; i++) add(this.army.guard, false);
    for (const kind of wave.guns ?? []) {
      const n = this.guns.length;
      const { back, gap, lane } = GUNS[kind];
      this.guns.push({ kind, x: -30 - n * 34, line: Math.max(150 - n * gap, line - back - n * gap), lane: lane - (n % 2) * 4, fired: 0 });
    }
    for (let i = 0; i < (wave.jets ?? 0); i++) this.launch(land, 1, -60 - i * 130);
    if (wave.ship) this.ship = { sprite: wave.ship, x: land.width + 8, acted: now };
    if (wave.boss) this.boss = { kind: wave.boss, x: -50, y: wave.boss === "dragon" ? -28 : -7, state: "come", since: now };
  }

  private launch(land: Land, way: 1 | -1, x: number) {
    const [from, to] = land.era.city.map((q) => land.x(q));
    const n = this.jets.length;
    this.jets.push({ x, y: -36 + (n % 3) * 5, way, drop: way > 0 ? from + 20 + n * 25 : to - 40 - n * 25 });
  }

  update(land: Land, now: number, dt: number, effects: Effects) {
    const fight = this.battle?.phase === "fight";
    const age = this.age(now);
    const home = land.x(land.era.homes[0]) + 40;
    for (const f of this.fighters) {
      if (age < f.delay) continue;
      const goal = fight ? f.line : f.foe ? -60 : home;
      const speed = f.foe ? (fight ? 46 : 60) : 30;
      const far = goal - f.x;
      f.x = Math.abs(far) <= speed * dt ? goal : f.x + Math.sign(far) * speed * dt;
    }
    if (!fight) this.fighters = this.fighters.filter((f) => (f.foe ? f.x > -55 : Math.abs(f.x - home) > 2));
    const front = land.x(land.era.city[0]) - 22;
    if (fight && age > ARRIVE - 1500 && now - this.lastShot > 340 && this.fighters.length) {
      this.lastShot = now;
      const n = Math.floor(now / 340);
      const back = noise(n, 1, 441) < 0.35;
      const [guard, foe] = [front + 38 + noise(n, 2, 441) * 24, front - 4 - noise(n, 3, 441) * 60];
      const { shot } = this.army;
      effects.add(shot, back ? foe : guard, GY - 2, shot === "arrow" ? 900 : 320, now, 0, back ? guard : foe, GY + 1);
    }
    this.shoot(fight, front, now, dt, effects);
    this.bomb(land, fight, now, dt, effects);
    this.sail(land, fight, now, dt, effects);
    this.fly(land, now, dt, effects);
  }

  private shoot(fight: boolean, front: number, now: number, dt: number, effects: Effects) {
    if (!fight) {
      for (const gun of this.guns) gun.x -= 50 * dt;
      this.guns = this.guns.filter((gun) => gun.x > -40);
      return;
    }
    this.guns.forEach((gun, i) => {
      gun.x = Math.min(gun.line, gun.x + 36 * dt);
      const spec = GUNS[gun.kind];
      if (gun.x < gun.line || now - gun.fired < spec.load + i * 370) return;
      gun.fired = now;
      const hit = (gun.kind === "tank" ? gun.x + 60 : front + 30) + noise(Math.floor(now / 1000), 4 + i, 441) * 60;
      const [x, y] = [gun.x + spec.muzzle[0], GY + spec.muzzle[1] + (gun.kind === "treb" ? 0 : gun.lane - 9)];
      if (gun.kind === "tank") {
        effects.add("shell", x, y, 260, now, 0, hit, GY - 8);
        effects.add("blast", hit, GY - 8, 600, now, 260);
      } else {
        effects.add("stone", x, y, 1100, now, spec.throw, hit, GY - 6);
        effects.add("dust", hit, GY - 2, 700, now, spec.throw + 1100, hit + 8);
      }
    });
  }

  /** 전투기는 도시를 가로지르며 폭탄을 떨어뜨리고, 싸움이 끝날 때까지 되돌아온다. */
  private bomb(land: Land, fight: boolean, now: number, dt: number, effects: Effects) {
    const [from, to] = land.era.city.map((x) => land.x(x));
    for (const jet of this.jets) {
      jet.x += jet.way * 150 * dt;
      if (fight && (jet.x - jet.drop) * jet.way > 0) {
        if (jet.drop > from && jet.drop < to) {
          const hit = jet.x + 10 + jet.way * 24;
          effects.add("bomb", jet.x + 10, GY + jet.y, 700, now, 0, hit, GY - 4);
          effects.add("blast", hit, GY - 4, 700, now, 700);
        }
        jet.drop += jet.way * 85;
      }
      const out = jet.way > 0 ? jet.x > land.width + 120 : jet.x < -150;
      if (out && fight) Object.assign(jet, jet.way > 0 ? { x: -150, drop: from + 20 + noise(Math.floor(now), 1, 442) * 50 } : { x: land.width + 120, drop: to - 20 - noise(Math.floor(now), 2, 442) * 50 });
    }
    if (!fight) this.jets = this.jets.filter((jet) => jet.x > -40 && jet.x < land.width + 40);
  }

  private sail(land: Land, fight: boolean, now: number, dt: number, effects: Effects) {
    const ship = this.ship;
    if (!ship) return;
    const berth = Math.max(land.shore + 24, land.width - widthOf(ship.sprite) - (ship.sprite === "carrier" ? 6 : 60));
    if (!fight) {
      ship.x += 45 * dt;
      if (ship.x > land.width + 8) this.ship = null;
      return;
    }
    ship.x = Math.max(berth, ship.x - 30 * dt);
    if (ship.x > berth || now - ship.acted < 2600) return;
    ship.acted = now;
    if (ship.sprite === "carrier") {
      if (this.jets.length < 4) this.launch(land, -1, ship.x + 40);
      return;
    }
    const hit = land.x(land.era.city[1]) - 20 - noise(Math.floor(now / 1000), 3, 442) * 80;
    effects.add("stone", ship.x + 4, GY + 6, 1300, now, 0, hit, GY - 6);
    effects.add("blast", ship.x + 2, GY + 7, 350, now);
    effects.add("dust", hit, GY - 2, 700, now, 1300, hit + 8);
  }

  /** 하늘에서 오는 마지막 적. 상징 건물로 간다. */
  private fly(land: Land, now: number, dt: number, effects: Effects) {
    const phase = this.battle?.phase;
    const d = this.boss;
    if (d) {
      const landmark = land.standing.find((s) => s.piece.breaks === LANDMARK);
      // 좁은 화면에서는 상징 건물이 잘려도 끝까지 보이는 자리에 선다.
      const over = Math.min((landmark ? landmark.x : land.x(land.era.spots.plaza)) - (d.kind === "dragon" ? 34 : 66), land.width - 74);
      if (phase === "fight") {
        if (d.x < over) d.x = Math.min(over, d.x + 90 * dt);
        else if (d.state === "come") {
          Object.assign(d, { state: "burn", since: now });
          if (d.kind === "overlord") this.heroes = [0, 1, 2].map((i) => ({ x: land.width + 20 + i * 40, y: -30 - i * 6, flip: true }));
        }
        if (d.state === "burn" && this.heroes.length && now % 1400 < dt * 1000) effects.add("spark", d.x + 13, GY + d.y - 10, 600, now);
      } else {
        if (d.state === "come" || d.state === "burn") Object.assign(d, { state: phase === "won" ? "fall" : "leave", since: now });
        if (d.state === "fall") {
          d.x += 34 * dt;
          d.y += ((now - d.since) / 1000) * 40 * dt;
          if (d.y > H - GY + (d.kind === "dragon" ? 20 : 48)) this.boss = null;
        } else {
          d.x += 100 * dt;
          d.y -= 10 * dt;
          if (d.x > land.width + 60) this.boss = null;
        }
      }
    }
    const around = phase === "fight" && d ? d : null;
    this.heroes.forEach((hero, i) => {
      const turn = now / 700 + i * 2.1;
      const [x, y] = around ? [around.x + 6 + Math.cos(turn) * 40, around.y - 18 + Math.sin(turn * 1.3) * 13] : [land.width + 60, -40];
      const [dx, dy] = [x - hero.x, y - hero.y];
      const step = Math.min(1, (130 * dt) / Math.max(1, Math.hypot(dx, dy)));
      if (Math.abs(dx) > 1) hero.flip = dx < 0;
      hero.x += dx * step;
      hero.y += dy * step;
    });
    if (!around) this.heroes = this.heroes.filter((hero) => hero.x < land.width + 30);
  }

  /** 바다에 뜬 배와 하늘의 전투기. 사람과 병사보다 먼저 그린다. */
  private drawFar(ctx: CanvasRenderingContext2D, sheet: Sheet, tick: number) {
    if (this.ship) sheet.draw(ctx, this.ship.sprite, 0, this.ship.x, 13 + ((tick >> 3) % 2), this.battle?.phase === "fight");
    for (const jet of this.jets) sheet.draw(ctx, this.army.air ?? "jet", tick, jet.x, jet.y, jet.way < 0);
  }

  /** `bright`는 밤에도 묻히지 않는 벌. 마지막 적과 영웅에게 쓴다. */
  draw(ctx: CanvasRenderingContext2D, sheet: Sheet, bright: Sheet, glow: Sheet, now: number, tick: number) {
    const fight = this.battle?.phase === "fight";
    this.drawFar(ctx, sheet, tick);
    const drawGun = (gun: Gun) => {
      const since = now - gun.fired;
      const { throw: pull } = GUNS[gun.kind];
      const moving = !fight || gun.x < gun.line;
      const frame = gun.kind === "treb" ? (since < pull ? 1 + Math.floor((since / pull) * 2) : since < 1400 ? 3 : 0) : since < 200 ? 2 : moving ? tick % 2 : 0;
      if (gun.kind !== "treb") shadow(ctx, gun.x, widthOf(gun.kind), gun.lane);
      sheet.draw(ctx, gun.kind, frame, gun.x, gun.lane);
    };
    const drawFighter = (f: Fighter) => {
      const there = Math.abs(f.x - f.line) < 1 && fight;
      const huge = HUGE.has(f.sprite);
      const jump = there && !huge && (tick + Math.round(f.line)) % 7 === 0 ? -1 : 0;
      shadow(ctx, f.x, widthOf(f.sprite), f.lane);
      sheet.draw(ctx, f.sprite, there ? (huge && tick % 12 < 5 ? 2 : 0) : tick % 2, f.x, f.lane + jump, f.foe ? !fight : fight);
    };
    const all = [...this.guns.map((q) => ({ lane: q.lane, draw: () => drawGun(q) })), ...this.fighters.map((q) => ({ lane: q.lane, draw: () => drawFighter(q) }))];
    for (const one of all.sort((a, b) => a.lane - b.lane)) one.draw();
    this.drawBoss(ctx, bright, glow, now, tick);
    this.heroes.forEach((hero, i) => bright.draw(ctx, `hero/${i}`, tick, hero.x, hero.y, hero.flip));
  }

  private drawBoss(ctx: CanvasRenderingContext2D, sheet: Sheet, glow: Sheet, now: number, tick: number) {
    if (!this.boss) return;
    const { kind, x, y, state, since } = this.boss;
    const bob = state === "burn" ? [0, 1, 2, 1][tick % 4] : 0;
    const beat = (now - since) % 4200;
    const cast = state === "burn" && beat < 2400;
    const reach = Math.min(2, Math.floor(beat / 200));
    if (kind === "dragon") {
      if (cast) glow.draw(ctx, "glow/breath", reach, x + 25, y + 12 + bob);
      sheet.draw(ctx, "dragon", state === "fall" ? 2 : tick % ART.sprites.dragon[1].length, x, y + 20 + bob);
      return;
    }
    const lift = bob >> 1;
    sheet.draw(ctx, "overlord", cast ? 2 : (tick >> 1) % 2, x, y + lift);
    if (cast) glow.draw(ctx, "glow/beam", reach, x + 36, y + lift);
  }
}
