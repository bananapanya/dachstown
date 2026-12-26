/** 쳐들어온 적과 막는 병사. 언제 오고 물러나는지는 Rust가 정하고, 여기서는 보여 주기만 한다. */
import { ART, GY, H, RISE, noise, shadow, widthOf, type Sheet } from "./art";
import type { Effects } from "./effects";
import { LANDMARK, type Land } from "./land";
import type { Battle } from "./state";

type Fighter = { sprite: string; x: number; line: number; /** 땅에서 앞으로 나온 도트. */ lane: number; delay: number; foe: boolean };
type Dragon = { x: number; y: number; state: "come" | "burn" | "fall" | "leave"; since: number };

/** 적이 앞줄에 닿기까지의 시간. 그 전에는 건물이 무너지지 않는다. */
export const ARRIVE = 7000;
const TREB = { load: 3600, throw: 450 };

export class War {
  battle: Battle | null = null;
  private started = 0;
  private fighters: Fighter[] = [];
  private dragon: Dragon | null = null;
  private treb: { x: number; line: number; fired: number } | null = null;
  private lastArrow = 0;
  private raised = 0;

  get busy() {
    return this.battle !== null || this.fighters.length > 0 || this.dragon !== null;
  }
  /** 성 앞에서 적을 막는 줄. 싸우고 있을 때만 있다. */
  front(land: Land) {
    return this.battle?.phase === "fight" ? land.x(land.era.city[0]) - 6 : null;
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
      this.raised = 0;
      this.fighters = [];
      this.dragon = null;
      this.treb = null;
    }
    if (battle.level > this.raised && battle.phase === "fight") this.reinforce(battle.level, era, land, now);
    if (battle.phase === "won" && before?.phase !== "won") {
      const [from, to] = land.era.city.map((x) => land.x(x));
      effects.fireworks(from, to, now + 1200, 12 + battle.level * 3);
    }
  }

  /** 단계가 오를 때마다 새로운 적이 뒤따라온다. */
  private reinforce(level: number, era: string, land: Land, now: number) {
    const line = land.x(land.era.city[0]) - 22;
    const late = now - this.started;
    const add = (sprite: string, foe = true) => {
      const n = this.fighters.filter((f) => f.foe === foe).length;
      const gate = land.x(land.era.homes[0]);
      this.fighters.push(
        foe
          ? { sprite, x: 40 - n * 12, line: line - n * 11 - noise(n, 1, 440) * 5, lane: 3 + (n % 3) * 2, delay: late + n * 180, foe }
          : { sprite, x: gate + 60 + n * 20, line: line + 34 + n * 10, lane: 3 + (n % 3) * 2, delay: late + n * 250, foe },
      );
    };
    const tribal = era === "camp" || era === "village";
    if (this.raised < 2) {
      if (tribal) ["wolf", "wolf", "wolf"].forEach((s) => add(s));
      else if (era !== "modern") ["foe/shield", "foe/torch", "foe/spear", "foe/sword", "foe/spear"].forEach((s) => add(s));
      const guard = era === "camp" ? "man/camp/2" : era === "modern" ? "man/modern/3" : "guard/bow";
      for (let i = 0; i < (tribal ? 2 : 3); i++) add(guard, false);
    }
    if (level >= 3 && this.raised < 3 && era !== "modern") {
      ["foe/torch", "foe/sword", "foe/shield", "foe/torch"].forEach((s) => add(s));
      if (!tribal) this.treb = { x: -30, line: Math.max(150, line - 130), fired: 0 };
    }
    if (level >= 4 && this.raised < 4 && !tribal && era !== "modern") add("siege");
    // 현대 도시에는 걸어오는 적 대신 용이 날아온다.
    if (level >= (era === "modern" ? 2 : 5) && !this.dragon) this.dragon = { x: -50, y: -28, state: "come", since: now };
    this.raised = level;
  }

  update(land: Land, now: number, dt: number, effects: Effects) {
    const phase = this.battle?.phase;
    const fight = phase === "fight";
    const age = this.age(now);
    for (const f of this.fighters) {
      if (age < f.delay) continue;
      const goal = fight ? f.line : f.foe ? -60 : land.x(land.era.homes[0]) + 40;
      const speed = f.foe ? (fight ? 46 : 60) : 30;
      const far = goal - f.x;
      f.x = Math.abs(far) <= speed * dt ? goal : f.x + Math.sign(far) * speed * dt;
    }
    if (!fight) {
      this.fighters = this.fighters.filter((f) => (f.foe ? f.x > -55 : Math.abs(f.x - land.x(land.era.homes[0]) - 40) > 2));
      if (this.treb && (this.treb.x -= 50 * dt) < -40) this.treb = null;
    }
    const front = land.x(land.era.city[0]) - 22;
    if (fight && age > ARRIVE - 1500 && now - this.lastArrow > 340 && this.fighters.length) {
      this.lastArrow = now;
      const n = Math.floor(now / 340);
      const back = noise(n, 1, 441) < 0.35;
      const [guard, foe] = [front + 38 + noise(n, 2, 441) * 24, front - 4 - noise(n, 3, 441) * 60];
      effects.add("arrow", back ? foe : guard, GY - 2, 900, now, 0, back ? guard : foe, GY + 1);
    }
    if (this.treb && fight) {
      this.treb.x = Math.min(this.treb.line, this.treb.x + 34 * dt);
      if (this.treb.x === this.treb.line && now - this.treb.fired > TREB.load) {
        this.treb.fired = now;
        const hit = front + 30 + noise(Math.floor(now / 1000), 4, 441) * 60;
        effects.add("stone", this.treb.x + 16, 19 + RISE, 1100, now, TREB.throw, hit, GY - 6);
        effects.add("dust", hit, GY - 2, 700, now, TREB.throw + 1100, hit + 8);
      }
    }
    this.fly(land, now, dt, phase);
  }

  private fly(land: Land, now: number, dt: number, phase?: Battle["phase"]) {
    const d = this.dragon;
    if (!d) return;
    const landmark = land.standing.find((s) => s.piece.breaks === LANDMARK);
    const over = (landmark ? landmark.x : land.x(land.era.spots.plaza)) - 34;
    if (phase === "fight") {
      if (d.x < over) d.x = Math.min(over, d.x + 90 * dt);
      else if (d.state === "come") Object.assign(d, { state: "burn", since: now });
    } else {
      if (d.state === "come" || d.state === "burn") Object.assign(d, { state: phase === "won" ? "fall" : "leave", since: now });
      if (d.state === "fall") {
        d.x += 34 * dt;
        d.y += ((now - d.since) / 1000) * 40 * dt;
        if (d.y > H - GY + 20) this.dragon = null;
      } else {
        d.x += 100 * dt;
        d.y -= 10 * dt;
        if (d.x > land.width + 60) this.dragon = null;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, sheet: Sheet, glow: Sheet, now: number, tick: number) {
    const fight = this.battle?.phase === "fight";
    if (this.treb) {
      const since = now - this.treb.fired;
      const frame = since < TREB.throw ? 1 + Math.floor((since / TREB.throw) * 2) : since < 1400 ? 3 : 0;
      sheet.draw(ctx, "treb", frame, this.treb.x, 3);
    }
    for (const f of [...this.fighters].sort((a, b) => a.lane - b.lane)) {
      const there = Math.abs(f.x - f.line) < 1 && fight;
      const jump = there && (tick + Math.round(f.line)) % 7 === 0 ? -1 : 0;
      shadow(ctx, f.x, widthOf(f.sprite), f.lane);
      sheet.draw(ctx, f.sprite, there ? 0 : tick, f.x, f.lane + jump, f.foe ? !fight : fight);
    }
    if (this.dragon) {
      const { x, y, state, since } = this.dragon;
      const bob = state === "burn" ? [0, 1, 2, 1][tick % 4] : 0;
      if (state === "burn" && (now - since) % 4200 < 2400) glow.draw(ctx, "glow/breath", Math.min(2, Math.floor(((now - since) % 4200) / 200)), x + 25, y + 12 + bob);
      sheet.draw(ctx, "dragon", state === "fall" ? 2 : tick % ART.sprites.dragon[1].length, x, y + 20 + bob);
    }
  }
}
