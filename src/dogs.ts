/** 켜진 세션들. 세션 하나가 닥스훈트 한 마리다. */
import { GY, bellLane, noise, shadow, widthOf, type Era, type Sheet } from "./art";
import type { Effects } from "./effects";
import type { Land } from "./land";
import type { Session } from "./state";

const HATS = ["blue", "red", "yellow", "green", "purple", "white"];
/** 도구가 빠르게 바뀌어도 이보다 자주 옮겨 다니지 않는다. */
const SETTLE = 6000;
const NAP = 25_000;
const enum Pose {
  Stand,
  Walk,
  Dip = 3,
  Up,
  Wag,
  Sleep,
  Plank,
  Water = 9,
}

type Dog = {
  session: Session;
  seed: number;
  look: string;
  x: number;
  target: number;
  /** 땅에서 앞으로 나온 도트. 클수록 가깝다. */
  lane: number;
  flip: boolean;
  /** 지금 가 있거나 가는 곳. */
  goal: string;
  moved: number;
  idleSince: number;
  carry: "plank" | "water" | null;
  gone: boolean;
  pups: number[];
};

export type Scene = {
  land: Land;
  right: number;
  now: number;
  dt: number;
  tick: number;
  /** 불이 난 자리. */ fires: number[];
  /** 짓고 있는 자리. */ site: number | null;
  /** 세상이 끝나는 동안 숨을 자리. */ shelter: number | null;
};

export class Dogs {
  private list: Dog[] = [];
  /** 종을 치는 중인지. */
  ringing = false;

  get busy() {
    return this.list.some((d) => d.gone || d.session.doing !== "idle" || Math.abs(d.x - d.target) > 1);
  }

  sync(sessions: Session[], land: Land, now: number, first: boolean) {
    for (const dog of this.list) {
      const session = sessions.find((s) => s.id === dog.session.id);
      dog.gone = !session;
      if (!session) continue;
      if (session.doing === "idle" && dog.session.doing !== "idle") dog.idleSince = now;
      dog.session = session;
    }
    for (const session of sessions) {
      if (this.list.some((d) => d.session.id === session.id)) continue;
      const seed = parseInt(session.id, 16) % 9973;
      const used = this.list.map((d) => d.look.split("/")[2]);
      const hats = HATS.map((_, i) => HATS[(seed + i) % HATS.length]);
      const hat = hats.find((h) => !used.includes(h)) ?? hats[0];
      const home = this.home(land, seed);
      this.list.push({
        session,
        seed,
        look: `dog/${session.codex ? "black" : "cream"}/${hat}`,
        x: home,
        target: home,
        lane: this.lane(land, seed, "home"),
        flip: false,
        goal: "home",
        moved: -SETTLE,
        idleSince: first ? now - NAP : now,
        carry: null,
        gone: false,
        pups: [],
      });
    }
  }

  /** 턴을 끝낸 닥스가 자재를 공사장으로 나른다. */
  deliver(now: number) {
    const dog = this.list.find((d) => d.session.doing === "idle" && now - d.idleSince < 8000 && !d.carry);
    if (dog) {
      dog.carry = "plank";
      dog.moved = -SETTLE;
    }
  }

  private home(land: Land, seed: number) {
    const homes = land.era.homes;
    return land.x(homes[seed % homes.length]);
  }

  /** 사람들보다 앞줄에 선다. 찻길이 있으면 이쪽 인도로 나온다. 물가와 불은 바로 앞까지 간다. */
  private lane(land: Land, seed: number, goal: string) {
    if (goal === "web") return 0;
    if (goal === "bell") return bellLane(land.era) + 1;
    if (goal === "fire") return 2;
    return land.era.path === "road" ? 19 + (seed % 5) : 11 + (seed % 3) * 4;
  }

  private goal(dog: Dog, scene: Scene): [string, number | null] {
    const { land, now } = scene;
    const era: Era = land.era;
    const { doing, spot } = dog.session;
    if (dog.gone) return ["home", this.home(land, dog.seed)];
    if (doing === "wait") return ["bell", land.x(era.bell) - 5];
    if (scene.shelter !== null) return ["shelter", scene.shelter + (dog.seed % 40)];
    if (dog.carry === "plank" && scene.site !== null) return ["site", scene.site - 6];
    if (doing === "work" && spot) return [spot, land.x(era.spots[spot])];
    if (doing === "idle" && scene.fires.length) return ["fire", scene.fires[0] - 14];
    // 생각하는 동안은 일하던 자리에 그대로 있는다.
    if (doing === "think") return dog.goal in era.spots ? [dog.goal, null] : ["plaza", land.x(era.spots.plaza)];
    // 쉴 때는 광장에 있다가 집 앞에서 자고, 가끔 일어나 걷는다.
    const calm = now - dog.idleSince;
    if (calm < NAP) return ["plaza", land.x(era.spots.plaza)];
    const turn = Math.floor(now / 60_000);
    if (noise(dog.seed, turn, 420) < 0.2) return ["stroll", land.x(era.city[0] + 20 + noise(dog.seed, turn, 421) * (era.city[1] - era.city[0] - 50))];
    return ["home", this.home(land, dog.seed)];
  }

  update(scene: Scene) {
    const { now, dt } = scene;
    const crowd = new Map<string, number>();
    this.ringing = false;
    this.list = this.list.filter((dog) => !(dog.gone && Math.abs(dog.x - dog.target) < 2 && dog.goal === "home"));
    for (const dog of this.list) {
      const [goal, at] = this.goal(dog, scene);
      const urgent = goal === "bell" || goal === "fire" || goal === "shelter" || dog.gone;
      if (goal !== dog.goal && !urgent && now - dog.moved < SETTLE) {
        crowd.set(dog.goal, (crowd.get(dog.goal) ?? 0) + 1);
      } else {
        if (goal !== dog.goal) dog.moved = now;
        dog.goal = goal;
        // 같은 곳에 모이면 좌우로 비켜 선다.
        const n = crowd.get(goal) ?? 0;
        crowd.set(goal, n + 1);
        const side = Math.ceil(n / 2) * (n % 2 ? -14 : 14);
        // 화면이 좁아 일터가 잘리면 끝에서라도 보이게 한다.
        if (at !== null) dog.target = Math.max(2, Math.min(at + side, scene.right - 18));
      }
      dog.target = Math.min(dog.target, scene.right - 18);
      const far = dog.target - dog.x;
      const speed = 16 + Math.min(34, Math.abs(far) / 7);
      if (Math.abs(far) <= speed * dt) {
        dog.x = dog.target;
        if (dog.carry === "plank" && dog.goal === "site") dog.carry = null;
        if (dog.goal === "bell" && dog.session.doing === "wait") this.ringing = true;
      } else {
        dog.x += Math.sign(far) * speed * dt;
        dog.flip = far < 0;
      }
      const deep = this.lane(scene.land, dog.seed, dog.goal) - dog.lane;
      dog.lane += Math.sign(deep) * Math.min(Math.abs(deep), 8 * dt);
      if (dog.carry === "plank" && scene.site === null) dog.carry = null;
      const count = Math.min(4, dog.session.pups);
      while (dog.pups.length < count) dog.pups.push(dog.x);
      dog.pups.length = count;
      dog.pups.forEach((x, i) => {
        const behind = dog.x + (dog.flip ? 14 + i * 9 : -10 - i * 9);
        const reach = 40 * dt;
        dog.pups[i] = Math.abs(behind - x) <= reach ? behind : x + Math.sign(behind - x) * reach;
      });
    }
  }

  draw(ctx: CanvasRenderingContext2D, sheet: Sheet, scene: Scene, effects: Effects) {
    let ringer = false;
    for (const dog of [...this.list].sort((a, b) => a.lane - b.lane)) {
      const rings = dog.goal === "bell" && dog.session.doing === "wait" && Math.abs(dog.target - dog.x) <= 0.5;
      const lane = Math.round(dog.lane);
      ctx.translate(0, lane);
      this.one(ctx, sheet, scene, effects, dog, lane, rings && !ringer);
      ctx.translate(0, -lane);
      ringer ||= rings;
    }
  }

  /** 한 번에 한 마리만 말한다. 승인을 기다리거나 오류가 난 세션이 우선이다. */
  bubbles(ctx: CanvasRenderingContext2D, scene: Scene, greeting: string | null) {
    const dogs = this.list.filter((d) => !d.gone);
    if (!dogs.length) return;
    const { now } = scene;
    const urgent = dogs.find((d) => d.session.doing === "wait") ?? dogs.find((d) => d.session.error);
    const speaker = urgent ?? dogs[Math.floor(now / 14500) % dogs.length];
    for (const dog of dogs) {
      const { doing, error, codex } = dog.session;
      if (doing === "idle" && !error) continue;
      const u = Math.round(dog.x) + 7,
        v = GY + Math.round(dog.lane) - 16;
      ctx.fillStyle = "#222238";
      ctx.fillRect(u - 3, v, 7, 4);
      ctx.fillRect(u - 1, v + 4, 3, 1);
      ctx.fillStyle = codex ? "#8edcff" : "#ffd298";
      ctx.fillRect(u - 2, v + 1, 2, 2);
      ctx.fillStyle = error ? "#ff5545" : doing === "wait" ? "#ffd447" : doing === "think" ? "#dba1ff" : "#70f3a6";
      ctx.fillRect(u + 1, v + 1, 2, 2);
    }
    if (!urgent && !greeting && now % 14500 > 3600) return;
    const { doing, spot, error, codex } = speaker.session;
    const jobs = { read: "읽는 중", edit: "수정 중", run: "명령 실행", web: "검색 중", play: "놀자!", plaza: "여기야!" };
    const text =
      doing === "wait"
        ? "승인해 줘!"
        : error
          ? "오류 발생!"
          : (greeting ?? (doing === "work" && spot ? jobs[spot] : doing === "think" ? "생각 중…" : "잠깐 쉴게"));
    ctx.save();
    ctx.font = 'bold 10px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    const w = Math.ceil(ctx.measureText(text).width) + 8;
    const tip = Math.round(speaker.x) + 7;
    const x = Math.max(1, Math.min(scene.right - w - 1, tip - Math.floor(w / 2)));
    const y = GY + Math.round(speaker.lane) - 34;
    ctx.fillStyle = "#292333";
    ctx.fillRect(x, y + 1, w, 12);
    ctx.fillRect(x + 1, y, w - 2, 14);
    ctx.fillRect(tip - 2, y + 14, 5, 1);
    ctx.fillRect(tip - 1, y + 15, 3, 1);
    ctx.fillStyle = urgent ? "#ffdd98" : codex ? "#d4f3ff" : "#fff1c8";
    ctx.fillRect(x + 1, y + 1, w - 2, 12);
    ctx.fillRect(tip - 1, y + 13, 3, 2);
    ctx.fillStyle = "#241e2f";
    ctx.fillText(text, x + 4, y + 11);
    ctx.restore();
  }
  private one(ctx: CanvasRenderingContext2D, sheet: Sheet, { now, tick }: Scene, effects: Effects, dog: Dog, lane: number, ringer: boolean) {
    const { x, look, session, seed } = dog;
    const moving = Math.abs(dog.target - x) > 0.5;
    shadow(ctx, x, widthOf(look), 0);
    dog.pups.forEach((at, i) =>
      sheet.draw(ctx, session.codex ? "pup/black" : "pup/cream", moving ? tick + i : 0, at, moving || (tick + i * 3) % 14 > 1 ? 0 : -2, dog.flip),
    );
    const dots = (n: number) => {
      ctx.fillStyle = "#ffffff";
      for (let k = 0; k < n; k++) ctx.fillRect(Math.round(x) + 3 + k * 3, GY - 11, 2, 2);
    };
    if (session.error && tick % 5 === 0) effects.add("soot", x + 14, GY + lane - 6, 1800, now);
    if (moving) {
      const base = dog.carry === "plank" ? Pose.Plank : dog.goal === "fire" ? Pose.Water : Pose.Walk;
      sheet.draw(ctx, look, base + (tick % 2), x, 0, dog.flip);
      return;
    }
    let pose = Pose.Stand;
    let flip = dog.flip;
    if (dog.goal === "bell" && session.doing === "wait") {
      flip = false;
      if (ringer) pose = tick % 4 < 2 ? Pose.Up : Pose.Stand;
      else pose = tick % 6 < 3 ? Pose.Wag : Pose.Stand;
    } else if (dog.goal === "fire") {
      flip = false;
      for (let k = 0; k < 7; k++) {
        ctx.fillStyle = k % 2 ? "#8fd6ea" : "#d0f2ff";
        ctx.fillRect(Math.round(x) + 13 + k * 2, GY - 3 - Math.floor((k * (9 - k)) / 3) + (tick % 2), 1, 1);
      }
    } else if (session.doing === "work" && dog.goal !== "shelter") pose = this.work(ctx, dog, tick);
    else if (session.doing === "think") {
      dots(Math.floor(now / 350) % 4);
      pose = (tick + seed) % 40 < 6 ? Pose.Wag : Pose.Stand;
    } else if (dog.goal === "home" && now - dog.idleSince >= NAP) {
      pose = Pose.Sleep;
      const z = Math.floor(now / 900 + seed) % 4;
      ctx.fillStyle = "#e8eefc";
      for (let k = 0; k < z; k++) {
        const [zx, zy] = [Math.round(x) + 12 + k * 3, GY - 6 - k * 3];
        ctx.fillRect(zx, zy, 2, 1);
        ctx.fillRect(zx + (k ? 0 : 1), zy + 1, 1, 1);
        ctx.fillRect(zx, zy + 2, 2, 1);
      }
    } else pose = (Math.floor(now / 500) + seed) % 9 < 2 ? Pose.Wag : Pose.Stand;
    sheet.draw(ctx, look, pose, x, 0, flip);
  }

  /** 일터마다 몇 가지 동작을 번갈아 한다. */
  private work(ctx: CanvasRenderingContext2D, dog: Dog, tick: number): Pose {
    const { x, seed } = dog;
    const spot = dog.session.spot;
    const act = Math.floor(noise(seed, Math.floor(tick / 48), 422) * 3);
    const side = dog.flip ? -4 : 13;
    const beat = tick % 4 < 2;
    if (spot === "read") {
      // 책장이 넘어간다.
      const page = tick % 8;
      ctx.fillStyle = "#8a5631";
      ctx.fillRect(Math.round(x) + side, GY - 1, 6, 1);
      ctx.fillStyle = "#fbf7ec";
      ctx.fillRect(Math.round(x) + side, GY - 2, 6, 1);
      if (page < 4) ctx.fillRect(Math.round(x) + side + 1 + page, GY - 4, 1, 2);
      return act === 0 ? (tick % 24 < 12 ? Pose.Dip : Pose.Stand) : act === 1 ? (tick % 16 < 3 ? Pose.Wag : Pose.Dip) : Pose.Stand;
    }
    if (spot === "web") {
      // 물가에서 소식을 건져 올린다.
      ctx.fillStyle = "#7a5236";
      for (let k = 0; k < 9; k++) ctx.fillRect(Math.round(x) + 11 + k, GY - 4 - (k >> 1), 1, 1);
      ctx.fillStyle = "#e6eef2";
      ctx.fillRect(Math.round(x) + 20, GY - 8, 1, 10 + (tick % 12 < 3 ? -3 : 0));
      dog.flip = false;
      return tick % 12 < 3 ? Pose.Wag : Pose.Stand;
    }
    if (spot === "play") return tick % 6 < 3 ? Pose.Wag : Pose.Dip;
    if (spot === "plaza") return tick % 20 < 6 ? Pose.Wag : tick % 20 < 9 ? Pose.Dip : Pose.Stand;
    if (act === 2 && tick % 48 > 40) return Pose.Wag;
    const colors = spot === "run" ? ["#ffd05a", "#9a9fab", "#c9c5bd"] : ["#fff3b0", "#ffd05a", "#e4e0d8"];
    for (let k = 0; k < 4; k++) {
      const a = (tick + k) % 4;
      ctx.fillStyle = colors[k % 3];
      ctx.fillRect(Math.round(x + side + (k - 1) * a * 0.8), Math.round(GY - 2 - a + a * a * 0.3), 1, 1);
    }
    return beat ? Pose.Dip : Pose.Stand;
  }

}
