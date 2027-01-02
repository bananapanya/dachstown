/** 켜진 세션들. 세션 하나가 닥스훈트 한 마리다. */
import { GY, bellLane, noise, shadow, widthOf, type Era, type Sheet } from "./art";
import type { Effects } from "./effects";
import type { DogRoad, Land } from "./land";
import { cheer } from "./festival";
import { t } from "./tongue";
import type { Session, Notice } from "./state";
import { theme, type Life } from "./theme";

const korean = {
  read: ["파일 읽는 중", "단서 찾는 중!", "여기 좀 볼게"],
  edit: ["수정 중이야", "한 줄 더!", "다듬고 있어"],
  run: ["명령 실행 중", "결과 기다려!", "돌려 볼게"],
  web: ["검색 중이야", "자료 찾는 중", "더 찾아볼게"],
  play: ["친구 부를게!", "같이 하자!", "나눠서 할게"],
  plaza: ["일하는 중", "맡겨 줘!", "진행 중이야"],
  think: ["생각 중…", "음, 잠깐만", "방법을 찾자"],
  idle: ["잠깐 쉴게", "산책 갈까?", "다음 일 줘!", "간식 시간!"],
  wait: ["승인해 줘!", "승인 기다려!"],
  error: ["오류가 났어", "앗, 실패했어!"],
  done: ["작업 끝!", "한 건 완료!", "다 했어!"],
  commit: ["커밋 완료!", "커밋 성공!", "변경 기록 완료!"],
  push: ["푸시 성공!", "푸시 완료!", "원격에 보냈어!"],
};
const english: typeof korean = {
  read: ["Reading files", "On the scent!", "Let me look"],
  edit: ["Editing", "One more line!", "Polishing"],
  run: ["Running it", "Wait for it!", "Trying it out"],
  web: ["Searching", "Looking it up", "Digging more"],
  play: ["Calling pals!", "Team up!", "Splitting it"],
  plaza: ["Working", "Leave it to me!", "On it"],
  think: ["Thinking…", "Hmm, one sec", "Making a plan"],
  idle: ["Quick break", "Walkies?", "What's next?", "Snack time!"],
  wait: ["Approve me!", "Need your OK!"],
  error: ["Got an error", "Oops, failed!"],
  done: ["All done!", "One more done!", "Finished!"],
  commit: ["Committed!", "Commit done!", "It's in git!"],
  push: ["Pushed!", "Push done!", "It's upstream!"],
};
/** 마우스를 올린 닥스의 상태를 적는 말. 말풍선과 달리 꾸미지 않는다. */
const labels = {
  korean: {
    work: "작업 중",
    think: "생각 중",
    wait: "승인 대기",
    idle: "쉬는 중",
    error: "오류",
    open: "누르면 열기",
    read: "읽기",
    edit: "편집",
    run: "명령",
    web: "웹",
    play: "서브에이전트",
    plaza: "그 밖의 도구",
  },
  english: {
    work: "Working",
    think: "Thinking",
    wait: "Waiting for approval",
    idle: "Resting",
    error: "Error",
    open: "Click to open",
    read: "Reading",
    edit: "Editing",
    run: "Running commands",
    web: "Web",
    play: "Subagents",
    plaza: "Other tools",
  },
};

/** `3분`, `2시간 5분`. */
function lasted(ms: number) {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  if (h >= 24) return t(`${Math.floor(h / 24)}일`, `${Math.floor(h / 24)}d`);
  if (h) return t(`${h}시간${m ? ` ${m}분` : ""}`, `${h}h${m ? ` ${m}m` : ""}`);
  return minutes ? t(`${m}분`, `${m}m`) : t("방금", "just now");
}

/** 폭을 넘는 글은 끝을 줄인다. */
function fit(ctx: CanvasRenderingContext2D, text: string, width: number) {
  if (ctx.measureText(text).width <= width) return text;
  const letters = [...text];
  while (letters.length && ctx.measureText(letters.join("") + "…").width > width) letters.pop();
  return letters.join("").trimEnd() + "…";
}

const HATS = ["blue", "red", "yellow", "green", "purple", "white"];
/** 도구가 빠르게 바뀌어도 이보다 자주 옮겨 다니지 않는다. */
const SETTLE = 6000;
const NAP = 25_000;
/** 마우스를 올렸을 때 나오는 글의 폭(도트). */
const CARD = 240;
/** 쉬는 닥스가 많아도 한 번에 이만큼만 말한다. */
const CHATTER = 2;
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
  queue: Notice[];
  party?: { kind: Notice["kind"]; start: number };
  changed: number;
  lastSoot: number;
  remark?: string;
  seed: number;
  look: string;
  x: number;
  target: number;
  /** 땅에서 앞으로 나온 도트. 클수록 가깝다. */
  lane: number;
  road?: DogRoad;
  climbing: boolean;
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
  private height = 0;
  /** 종을 치는 중인지. */
  ringing = false;

  get busy() {
    return this.list.some((d) => d.queue.length || d.party || d.gone || d.climbing || d.session.doing !== "idle" || Math.abs(d.x - d.target) > 1);
  }

  /** 마우스가 올라간 닥스. */
  private pointed: string | null = null;

  /** 마우스가 옮겨 간 자리(도트). 다시 그려야 하면 참이다. 겹쳐 있으면 앞에 선 닥스를 고른다. */
  point(at: { x: number; y: number } | null): boolean {
    const under = (dog: Dog) => {
      const foot = GY + Math.round(dog.lane);
      return at !== null && at.x >= dog.x - 3 && at.x <= dog.x + widthOf(dog.look) + 3 && at.y >= foot - 16 && at.y <= foot + 4;
    };
    const found = this.list.filter((d) => !d.gone && under(d)).sort((a, b) => b.lane - a.lane)[0];
    const next = found?.session.id ?? null;
    const changed = next !== this.pointed;
    this.pointed = next;
    return changed;
  }

  /** 누르면 열 수 있는 닥스에 마우스가 올라와 있으면 그 세션. */
  get door(): string | null {
    const dog = this.list.find((d) => d.session.id === this.pointed && !d.gone);
    return dog?.session.opens ? dog.session.id : null;
  }

  /** 마우스를 올린 닥스가 어느 세션이고 무엇을 얼마나 하고 있는지 적는다. */
  card(ctx: CanvasRenderingContext2D, scene: Scene) {
    const dog = this.list.find((d) => d.session.id === this.pointed && !d.gone);
    if (!dog) return false;
    const { doing, spot, error, codex, pups, since, name, project, opens } = dog.session;
    const names = t(labels.korean, labels.english);
    const join = (...parts: unknown[]) => parts.filter(Boolean).join(" · ");
    const more = join(opens && names.open, doing === "work" && spot && names[spot], error && names.error, pups > 0 && `${names.play} ${pups}`);
    const rows: [string, string][] = [
      [join(project, name), codex ? "#8edcff" : "#ffd298"],
      [join(codex ? "Codex" : "Claude Code", names[doing], since && lasted(Date.now() - since)), doing === "wait" ? "#ffd447" : "#f1f5fc"],
      [more, error ? "#ff9a8c" : "#f1f5fc"],
    ];
    ctx.save();
    ctx.font = 'bold 10px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    const lines = rows.filter(([text]) => text).map(([text, color]) => [fit(ctx, text, Math.min(CARD, scene.right - 14)), color]);
    const w = Math.ceil(Math.max(...lines.map(([text]) => ctx.measureText(text).width))) + 12;
    const h = lines.length * 12 + 5;
    const head = GY + Math.round(dog.lane) - 16;
    const x = Math.round(Math.max(1, Math.min(scene.right - w - 1, dog.x + widthOf(dog.look) / 2 - w / 2)));
    const y = Math.max(1 - scene.land.extra, head - h - 2);
    ctx.fillStyle = "#17203bf2";
    ctx.fillRect(x, y + 1, w, h - 2);
    ctx.fillRect(x + 1, y, w - 2, h);
    ctx.fillStyle = codex ? "#8edcff" : "#ffd298";
    ctx.fillRect(x + 2, y + 3, 2, h - 6);
    lines.forEach(([text, color], i) => {
      ctx.fillStyle = color;
      ctx.fillText(text, x + 7, y + 12 + i * 12);
    });
    ctx.restore();
    return true;
  }

  private seen = new Map<string, number>();

  sync(all: Session[], land: Land, now: number, first: boolean) {
    // 집에 들어간 닥스는 세션이 끝난 것처럼 걸어 들어가고, 다시 일하면 집에서 나온다.
    const sessions = all.filter((s) => !s.away);
    for (const dog of this.list) {
      const session = sessions.find((s) => s.id === dog.session.id);
      dog.gone = !session;
      if (!session) continue;
      if (session.doing === "idle" && dog.session.doing !== "idle") dog.idleSince = now;
      const old = dog.session;
      if (old.doing !== session.doing || old.spot !== session.spot || old.error !== session.error || old.pups !== session.pups) {
        dog.changed = now;
        dog.remark =
          session.pups > old.pups
            ? t("지원군 왔다!", "Backup's here!")
            : old.doing === "wait" && session.doing === "work"
              ? t("다시 출발!", "Off we go!")
              : undefined;
      }
      dog.session = session;
    }
    for (const [index, session] of sessions.entries()) {
      if (this.list.some((d) => d.session.id === session.id)) continue;
      const seed = parseInt(session.id, 16) % 9973;
      const used = this.list.map((d) => d.look.split("/")[2]);
      const hats = HATS.map((_, i) => HATS[(seed + i) % HATS.length]);
      const hat = hats.find((h) => !used.includes(h)) ?? hats[0];
      const road = session.doing === "wait" ? undefined : land.dogRoad?.(index, sessions.length);
      const home = Math.min(this.home(land, seed), (road?.right ?? land.width) - 18);
      this.list.push({
        session,
        changed: now,
        lastSoot: -Infinity,
        queue: [],
        seed,
        look: `dog/${session.codex ? "black" : "cream"}/${hat}`,
        x: home,
        target: home,
        lane: road ? this.foot(land, road, home) : this.lane(land, seed, "home"),
        road,
        climbing: false,
        flip: false,
        goal: "home",
        moved: -SETTLE,
        idleSince: first ? now - NAP : now,
        carry: null,
        gone: false,
        pups: [],
      });
    }
    for (const [key, at] of this.seen) if (now - at > 65000) this.seen.delete(key);
    for (const dog of this.list) {
      if (dog.gone) continue;
      for (const note of dog.session.notices ?? []) {
        const key = dog.session.id + ":" + note.kind + ":" + note.key;
        if (this.seen.has(key)) continue;
        this.seen.set(key, now);
        if (Date.now() - note.at > 30000) continue;
        dog.queue.push(note);
        if (note.kind === "done") {
          dog.carry = "plank";
          dog.moved = -SETTLE;
        }
      }
      dog.queue = dog.queue.slice(-8);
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

  private foot(land: Land, road: DogRoad, x: number) {
    return Math.min(land.height - 4, road.foot(x + 8)) - GY;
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
    if (noise(dog.seed, turn, 420) < 0.2)
      return ["stroll", land.x(era.city[0] + 20 + noise(dog.seed, turn, 421) * (era.city[1] - era.city[0] - 50))];
    return ["home", this.home(land, dog.seed)];
  }

  update(scene: Scene) {
    const { now, dt } = scene;
    const crowd = new Map<string, number>();
    this.ringing = false;
    this.list = this.list.filter((dog) => !(dog.gone && Math.abs(dog.x - dog.target) < 2 && dog.goal === "home"));
    const resized = this.height !== scene.land.height;
    this.height = scene.land.height;
    const active = this.list.reduce((n, dog) => n + Number(!dog.gone), 0);
    let index = 0;
    for (const dog of this.list) {
      const previousRoad = dog.road;
      const road = dog.gone ? (resized ? undefined : previousRoad) : scene.land.dogRoad?.(index++, active);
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
      // 승인 종, 소화, 피난, 공사 현장은 실제 사건이 일어나는 높이에 둔다.
      const upstairs = dog.goal === "bell" || dog.goal === "fire" || dog.goal === "shelter" || dog.goal === "site";
      dog.road = upstairs ? undefined : road;
      dog.target = Math.min(dog.target, (dog.road?.right ?? scene.right) - 18, scene.right - 18);
      const far = dog.target - dog.x;
      const speed = 16 + Math.min(34, Math.abs(far) / 7);
      if (Math.abs(far) <= speed * dt) {
        dog.x = dog.target;
      } else {
        dog.x += Math.sign(far) * speed * dt;
        dog.flip = far < 0;
      }
      const lane = dog.road ? this.foot(scene.land, dog.road, dog.x) : this.lane(scene.land, dog.seed, dog.goal);
      const deep = lane - dog.lane;
      const changingRoad = dog.climbing || !!previousRoad || !!dog.road;
      const pace = changingRoad ? 40 : 8;
      dog.lane += resized ? deep : Math.sign(deep) * Math.min(Math.abs(deep), pace * dt);
      dog.climbing = changingRoad && Math.abs(lane - dog.lane) > 0.5;
      if (dog.x === dog.target && !dog.climbing) {
        if (dog.carry === "plank" && dog.goal === "site") dog.carry = null;
        if (dog.goal === "bell" && dog.session.doing === "wait") this.ringing = true;
      }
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
      const rings = !dog.climbing && dog.goal === "bell" && dog.session.doing === "wait" && Math.abs(dog.target - dog.x) <= 0.5;
      const lane = Math.round(dog.lane);
      ctx.translate(0, lane);
      this.one(ctx, sheet, scene, effects, dog, lane, rings && !ringer);
      ctx.translate(0, -lane);
      ringer ||= rings;
    }
  }

  /** 닥스마다 자기 소식을 순서대로 말한다. 같은 일터에서는 말풍선 자리를 나눈다. */
  bubbles(ctx: CanvasRenderingContext2D, scene: Scene, greeting: string[] | null, effects: Effects, life: Life) {
    const { now, right } = scene;
    const dogs = this.list.filter((d) => !d.gone);
    let reply = 0;
    const occupied: { x: number; y: number; w: number }[] = [];
    ctx.save();
    ctx.font = 'bold 10px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    // 사람이 많은 곳에서는 같은 닥스가 매번 가장 좋은 자리를 차지하지 않는다.
    const rotation = Math.floor(now / 4200) % Math.max(1, dogs.length);
    dogs.push(...dogs.splice(0, rotation));
    const spoken = (dog: Dog) => now - dog.changed + dog.seed * 239;
    const cycle = (dog: Dog) => 10500 + (dog.seed % 3500);
    // 먼저 말하기 시작한 닥스가 끝까지 말한다. 순서를 돌리면 말풍선이 중간에 바뀐다.
    const chatting = dogs
      .filter((d) => d.session.doing === "idle" && spoken(d) % cycle(d) <= 3800)
      .sort((a, b) => (spoken(b) % cycle(b)) - (spoken(a) % cycle(a)))
      .slice(0, CHATTER);
    const urgency = (dog: Dog) => (dog.session.doing === "wait" || dog.session.error ? 2 : dog.party || dog.queue.length ? 1 : 0);
    dogs.sort((a, b) => urgency(b) - urgency(a));
    for (const dog of dogs) {
      const { doing, spot, error, codex, id } = dog.session;
      // 말풍선 대신 `card`가 나온다.
      if (id === this.pointed) continue;
      const urgent = doing === "wait" || error;
      const tip = Math.round(dog.x) + 7;
      const head = GY + Math.round(dog.lane) - 16;
      if (dog.party && now - dog.party.start >= 4200) dog.party = undefined;
      if (!urgent && !dog.party) {
        while (dog.queue.length && Date.now() - dog.queue[0].at > 30000) dog.queue.shift();
        const note = dog.queue.shift();
        if (note) {
          dog.party = { kind: note.kind, start: now };
          life.celebrate?.(note.kind, now);
          if (note.kind === "push") effects.fireworks(Math.max(10, tip - 145), Math.min(right, tip + 145), now, 8, scene.land.extra);
        }
      }
      if (dog.party && !urgent) cheer(ctx, tip, head, now - dog.party.start, dog.party.kind, dog.seed, right);
      if (doing !== "idle" || error) {
        ctx.fillStyle = "#222238";
        ctx.fillRect(tip - 3, head, 7, 4);
        ctx.fillStyle = codex ? "#8edcff" : "#ffd298";
        ctx.fillRect(tip - 2, head + 1, 2, 2);
        ctx.fillStyle = error ? "#ff5545" : doing === "wait" ? "#ffd447" : doing === "think" ? "#dba1ff" : "#70f3a6";
        ctx.fillRect(tip + 1, head + 1, 2, 2);
      }
      const age = now - dog.changed;
      const greets = greeting !== null && reply < greeting.length;
      if (!urgent && !dog.party && !greets) {
        if (doing === "idle" ? !chatting.includes(dog) : age > 4300 && spoken(dog) % cycle(dog) > 3800) continue;
      }
      const pick = (choices: string[]) => choices[(dog.seed + Math.floor(spoken(dog) / cycle(dog))) % choices.length];
      const key = doing === "wait" ? "wait" : error ? "error" : (dog.party?.kind ?? (doing === "work" ? (spot ?? "plaza") : doing));
      const lines = t(korean, english);
      const text =
        urgent || dog.party ? pick(lines[key]) : (age < 3200 && dog.remark) || (greeting && greeting[reply++]) || pick(lines[key]);
      const w = Math.ceil(ctx.measureText(text).width) + 8;
      let box;
      for (const rise of [0, 17, 34]) {
        const y = head - 18 - rise;
        if (y < 1 - scene.land.extra) continue;
        for (const offset of [0, -1, 1, -2, 2]) {
          const x = Math.max(1, Math.min(right - w - 1, tip - Math.floor(w / 2) + offset * Math.ceil(w * 0.55)));
          if (occupied.some((b) => Math.abs(b.y - y) < 16 && x < b.x + b.w + 2 && x + w + 2 > b.x)) continue;
          box = { x, y, w };
          break;
        }
        if (box) break;
      }
      if (!box) continue;
      occupied.push(box);
      const { x, y } = box;
      const anchor = Math.round(Math.max(x + 4, Math.min(tip, x + w - 5)));
      const fill = urgent ? "#ffdd98" : dog.party ? "#dfffc2" : codex ? "#d4f3ff" : "#fff1c8";
      const steps = Math.max(head - y - 15, Math.abs(tip - anchor), 1);
      for (let j = 0; j < steps; j++) {
        const u = Math.round(anchor + ((tip - anchor) * j) / steps),
          v = Math.round(y + 13 + ((head - y - 15) * j) / steps);
        if (occupied.some((b) => v >= b.y && v < b.y + 14 && u >= b.x && u < b.x + b.w)) continue;
        ctx.fillStyle = "#292333";
        ctx.fillRect(u - 1, v, 3, 1);
        ctx.fillStyle = fill;
        ctx.fillRect(u, v, 1, 1);
      }
      ctx.fillStyle = "#292333";
      ctx.fillRect(x, y + 1, w, 12);
      ctx.fillRect(x + 1, y, w - 2, 14);
      ctx.fillStyle = fill;
      ctx.fillRect(x + 1, y + 1, w - 2, 12);
      ctx.fillStyle = codex ? "#3b8bb8" : "#d18b32";
      ctx.fillRect(x + 1, y + 2, 2, 10);
      ctx.fillStyle = "#241e2f";
      ctx.fillText(text, x + 4, y + 11);
    }
    ctx.restore();
  }
  private one(
    ctx: CanvasRenderingContext2D,
    sheet: Sheet,
    { now, tick, land }: Scene,
    effects: Effects,
    dog: Dog,
    lane: number,
    ringer: boolean,
  ) {
    const { x, session, seed } = dog;
    const hat = session.doing === "work" && session.spot && theme.workHats?.[session.spot];
    const look = hat ? `dog/${session.codex ? "black" : "cream"}/${hat}` : dog.look;
    const moving = dog.climbing || Math.abs(dog.target - x) > 0.5;
    shadow(ctx, x, widthOf(look), 0);
    dog.pups.forEach((at, i) =>
      sheet.draw(
        ctx,
        session.codex ? "pup/black" : "pup/cream",
        moving ? tick + i : 0,
        at,
        (dog.road && !dog.climbing ? this.foot(land, dog.road, at - 4) - lane : 0) +
          (moving || (tick + i * 3) % 14 > 1 ? 0 : -2),
        dog.flip,
      ),
    );
    const dots = (n: number) => {
      ctx.fillStyle = "#ffffff";
      for (let k = 0; k < n; k++) ctx.fillRect(Math.round(x) + 3 + k * 3, GY - 11, 2, 2);
    };
    if (session.error && now - dog.lastSoot >= 625) {
      effects.add("soot", x + 14, GY + lane - 6, 1800, now);
      dog.lastSoot = now;
    }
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
