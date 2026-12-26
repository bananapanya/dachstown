/** 띠에 마을을 그린다. 배경은 가끔만 새로 만들고, 그 위에 움직이는 것을 얹는다. */
import { ART, ERAS, GY, H, RISE, Sheet, bellLane, noise, pen, type Rgb } from "./art";
import { ARRIVE, War } from "./battle";
import { Dogs, type Scene } from "./dogs";
import { Effects } from "./effects";
import { Folk } from "./folk";
import { Land, SEA, eraOf, nextEra, type Plan } from "./land";
import { lightAt, type Light, type Weather } from "./sky";
import type { View } from "./state";

const BUSY_MS = 125;
/** 아무도 일하지 않고 비나 눈만 내릴 때. */
const WET_MS = 250;
const IDLE_MS = 500;
const HOUR = 3_600_000;
/** 부서진 자리에 불이 남아 있는 시간. */
const BURN = 40_000;

const canvas = document.getElementById("strip") as HTMLCanvasElement;
const ctx = pen(canvas);
const land = new Land();
const dogs = new Dogs();
const folk = new Folk();
const war = new War();
const effects = new Effects();
/** 밤에 어두워지는 벌, 닥스가 묻히지 않게 덜 어두워지는 벌, 늘 밝은 벌. */
const [sheet, hero, glow] = [new Sheet(), new Sheet(), new Sheet()];

let view: View | null = null;
let light: Light;
let weather: Weather = "clear";
let tick = 0;
let last = performance.now();
let timer: number | undefined;
let composed = -1e9;
let livelyUntil = 0;
/** 화면에 보이는 마을. 실제 값을 연출에 맞춰 뒤따라간다. */
let shown: Plan = { era: "", points: -1, damage: 0 };
let nextFall = 0;
let burning: { x: number; w: number; until: number }[] = [];

/** 1도트가 물리 픽셀의 정수배가 되게 맞춘다. 배율 125%에서 2.5픽셀이 되면 도트 크기가 들쭉날쭉해진다. */
function layout() {
  if (!view) return;
  const scale = window.devicePixelRatio;
  const { dot } = view;
  const width = Math.max(1, Math.ceil((window.innerWidth * scale) / dot));
  canvas.width = width;
  canvas.height = H;
  canvas.style.width = `${(width * dot) / scale}px`;
  canvas.style.height = `${(H * dot) / scale}px`;
  if (width === land.width) return;
  land.resize(width);
  shown.era = "";
  burning = [];
  folk.clear();
  follow(performance.now());
}

/** 옵션이 `auto`나 `cycle`이 아니면 고른 값이다. */
function chooseWeather(option: string, date: Date): [Weather, boolean] {
  if (option === "cycle") return [(["clear", "cloud", "rain", "snow"] as const)[Math.floor(date.getTime() / 300_000) % 4], false];
  if (option !== "auto") return [option as Weather, false];
  const at = (block: number): Weather => {
    const r = noise(block, 1, 450);
    const wet = date.getMonth() === 11 || date.getMonth() < 2 ? "snow" : "rain";
    return r < 0.55 ? "clear" : r < 0.8 ? "cloud" : wet;
  };
  const block = Math.floor(date.getTime() / (3 * HOUR));
  // 비가 갠 뒤 잠깐 무지개가 뜬다.
  const rainbow = at(block) === "clear" && at(block - 1) === "rain" && date.getTime() % (3 * HOUR) < 20 * 60_000;
  return [at(block), rainbow];
}

function chooseHour(option: string, date: Date) {
  const fixed = { dawn: 7, day: 12.5, dusk: 18.2, night: 22 }[option];
  if (fixed !== undefined) return fixed;
  if (option === "cycle") return (date.getTime() / 60_000) % 24;
  return date.getHours() + date.getMinutes() / 60;
}

function wanted(): Plan {
  const { built, options } = view!;
  const real = eraOf(built);
  if (options.era === "auto") return { era: real, points: built, damage: shown.damage };
  const era = options.era === "cycle" ? ERAS[Math.floor(Date.now() / 600_000) % ERAS.length].id : options.era;
  // 고른 시대는 다 자란 모습으로 보여 준다.
  if (!ART.eras[era]) return { era: real, points: built, damage: shown.damage };
  return { era, points: (nextEra(era)?.at ?? 1e6) - 1, damage: shown.damage };
}

/** 실제 상태를 화면이 뒤따라가게 한다. 달라졌으면 땅을 다시 만든다. */
function follow(now: number) {
  const first = shown.points < 0;
  const target = view!.damage;
  let damage = shown.damage;
  const fighting = war.battle?.phase === "fight" && war.age(now) < ARRIVE;
  if (first || target < damage) damage = target;
  else if (target > damage && !fighting && now >= nextFall) {
    damage++;
    nextFall = now + 900;
  }
  const next = { ...wanted(), damage };
  if (next.era === shown.era && next.points === shown.points && damage === shown.damage) return;

  const before = { plan: shown, standing: land.standing };
  shown = next;
  land.build(shown);
  composed = -1e9;
  folk.settle(shown.era, land);
  if (first || before.plan.era === "") return;
  livelyUntil = now + 20_000;
  if (before.plan.era !== shown.era) {
    if (view!.options.era === "auto") {
      const [from, to] = land.era.city.map((x) => land.x(x));
      effects.fireworks(from, to, now, 24);
    }
    burning = [];
    return;
  }
  for (const s of land.standing) {
    const was = before.standing.find((q) => q.piece === s.piece);
    const middle = s.x + s.piece.w / 2;
    if (!was || (was.ruined && !s.ruined)) {
      effects.add("spark", middle, GY, 1600, now);
      burning = burning.filter((b) => b.x !== s.x);
    } else if (s.ruined && !was.ruined) {
      effects.collapse(s.x, s.piece.w, now);
      burning.push({ x: s.x, w: s.piece.w, until: now + BURN });
    }
  }
}

function receive(next: View) {
  const now = performance.now();
  const first = view === null;
  const gained = view !== null && next.points > view.points;
  const wasVisible = view?.visible ?? false;
  const resized = next.dot !== view?.dot;
  view = next;
  if (resized) layout();
  war.sync(next.battle, shown.era || eraOf(next.built), land, now, effects);
  follow(now);
  dogs.sync(next.dogs, land, now, first);
  if (gained) {
    dogs.deliver(now);
    livelyUntil = now + 15_000;
  }
  if (next.visible && !wasVisible) last = now;
  schedule(0);
}

function compose(now: number) {
  const { options } = view!;
  const date = new Date();
  let rainbow: boolean;
  [weather, rainbow] = chooseWeather(options.weather, date);
  light = lightAt(chooseHour(options.time, date), date, weather, land.width);
  land.compose(light, weather, date.getTime() / 9000, rainbow);
  const bright = (low: Rgb) => light.mul.map((v, i) => v + (low[i] - v) * light.dark) as Rgb;
  sheet.tint(light.mul);
  hero.tint(bright([0.86, 0.88, 0.98]));
  composed = now;
}

function frame() {
  const now = performance.now();
  const dt = Math.min(0.6, (now - last) / 1000);
  last = now;
  tick++;
  follow(now);
  const { options, pc, trophies } = view!;
  const quick = options.time === "cycle" || options.weather === "cycle";
  if (now - composed > (quick ? 3000 : 10_000)) compose(now);

  war.update(land, now, dt, effects);
  burning = burning.filter((b) => now < b.until);
  const scene: Scene = {
    land,
    now,
    dt,
    tick,
    front: war.front(land),
    fires: burning.map((b) => b.x),
    site: land.site ? land.site.x : null,
  };
  folk.update(land, now, dt, light.dark, weather, war.battle?.phase === "fight", war.atSea, pc);
  dogs.update(scene);

  ctx.clearRect(0, 0, land.width, H);
  ctx.drawImage(land.canvas, 0, 0);
  water();
  machines(now, dt, pc?.cpu ?? 1);
  folk.drawSea(ctx, sheet, land, tick, light.dark);
  cargo(pc?.memory ?? 1);
  if (trophies > 0) for (let i = 0; i < Math.min(3, trophies); i++) sheet.draw(ctx, "skull", 0, land.x(land.era.bell) + 26 + i * 17);
  folk.draw(ctx, sheet, tick);
  fires(now, pc?.cpu ?? 1);
  war.draw(ctx, sheet, hero, glow, now, tick);
  effects.draw(ctx, now, light.dark > 0.6);
  ctx.drawImage(land.bell, ...land.bellAt);
  bell(now);
  dogs.draw(ctx, hero, scene, effects);
  if (weather === "rain" || weather === "snow") fall(now);
  else if (light.dark > 0.75) fireflies();
}

/** 물결과 폭포. */
function water() {
  const [spark, dim] = light.dark > 0.6 ? ["#5a78b8", "#34508a"] : ["#d8f3f8", "#8fd0e2"];
  const beat = tick >> 2;
  for (let i = 0; i < (land.width - land.shore) / 4; i++) {
    // 가까울수록 물결이 길다.
    const d = Math.floor(noise(i, beat, 460) ** 1.5 * (H - GY + SEA)) - SEA;
    const from = land.coast(d) + 3;
    ctx.fillStyle = d < 8 ? spark : dim;
    ctx.fillRect(Math.floor(from + noise(i, beat, 461) * (land.width - from)), GY + d, 2 + Math.max(0, d >> 2), 1);
  }
  ctx.fillStyle = light.dark > 0.6 ? "#7f9ad0" : "#ffffff";
  for (let i = 0; i < 5; i++) ctx.fillRect(66 + (i % 3), 22 + RISE + ((tick * 2 + i * 7) % 31), 1, 2);
}

/** 도는 것과 굴뚝. CPU가 바쁠수록 빠르고 짙다. */
function machines(now: number, dt: number, cpu: number) {
  for (const s of land.standing) {
    const { rotor, smoke } = s.piece;
    if (rotor) {
      const turn = Math.floor((now / 1000) * [0.7, 1.6, 4, 8][cpu]);
      sheet.draw(ctx, land.era.path === "road" ? "turbine" : "rotor", turn, s.x + rotor[0] - s.piece.x, rotor[1] - GY);
    }
    if (smoke && !s.ruined && now - (smoked.get(s.piece) ?? 0) > [2600, 1500, 800, 420][cpu]) {
      smoked.set(s.piece, now);
      for (const [x, y] of smoke) effects.add("smoke", s.x + x - s.piece.x, y, 2600, now);
    }
  }
  if (land.era.path === "road") traffic(now, dt, war.battle?.phase === "fight");
}
const smoked = new Map<object, number>();

/** 전투 중에 서둘러 빠져나간 거리와, 빠져나가서 아직 돌아오지 않은 차. */
let rush = 0;
const fled = new Set<string>();

function traffic(now: number, dt: number, fight: boolean) {
  if (fight && fled.size < 5) rush += 90 * dt;
  const [from, to] = [land.x(292), land.x(722)];
  const t = now / 1000;
  const lane = to - from;
  ["car0", "bus0", "car1", "bus1", "car2"].forEach((car, i) => {
    const left = i % 2 === 1;
    const at = (t * (13 + i * 2) + i * lane * 0.23 + rush) % (lane + 200);
    if (at > lane - 26) {
      if (fight) fled.add(car);
      else fled.delete(car);
    }
    if (at > lane - 26 || fled.has(car)) return;
    sheet.draw(ctx, car, 0, left ? to - 26 - at : from + at, left ? 11 : 7, left);
  });
  // 기차는 역에 서 있다가 터널로 들어갔다 나온다.
  const trip = t % 70;
  const away = trip < 45 ? 0 : trip < 52 ? (trip - 45) * 14 : trip < 63 ? 98 : (70 - trip) * 14;
  ctx.save();
  ctx.beginPath();
  ctx.rect(106, 0, 200, H);
  ctx.clip();
  sheet.draw(ctx, "train", 0, 112 - away);
  ctx.restore();
  const flight = (t % 80) * 34;
  if (flight < land.width) sheet.draw(ctx, "plane", 0, land.width - flight, -40 - RISE / 2 + (flight / land.width) * 6, true);
}

/** 창고 앞의 짐. 메모리가 찰수록 쌓이고, 넘치면 길까지 흘러나온다. */
function cargo(memory: number) {
  const [x, sprite] = land.era.cargo;
  const w = sprite === "crate" ? 6 : 7;
  const count = [1, 3, 6, 11][memory];
  let placed = 0;
  for (let row = 0; placed < count; row++) {
    const wide = memory === 3 ? 5 - row : 3 - row;
    for (let i = 0; i < Math.max(1, wide) && placed < count; i++, placed++) sheet.draw(ctx, sprite, i + row, land.x(x) + (i + row / 2) * w, -row * (sprite === "logs" ? 4 : sprite === "box" ? 4 : 5));
  }
}

function fires(now: number, cpu: number) {
  const beat = tick >> 1;
  const fire = land.era.fire;
  if (fire) {
    const size = fire[1] ? ["small", "mid", "mid", "big"][cpu] : "small";
    const w = { small: 4, mid: 8, big: 14 }[size]!;
    glow.draw(ctx, `glow/fire/${size}`, beat, land.x(fire[0]) + 5 - w / 2, -1);
  }
  for (const b of burning) {
    const left = (b.until - now) / BURN;
    const size = left > 0.55 ? "big" : left > 0.25 ? "mid" : "small";
    // 성벽처럼 긴 것은 군데군데만 탄다.
    const step = Math.max(15, b.w / 6);
    for (let x = 2; x < b.w - 4; x += step) glow.draw(ctx, `glow/fire/${size}`, beat + Math.round(x), b.x + x, -2);
    if (tick % 6 === 0) effects.add("soot", b.x + b.w / 2, GY - 14, 2400, now);
  }
}

/** 닥스가 종을 치는 동안 종이 흔들리고 느낌표가 뜬다. */
function bell(now: number) {
  if (!dogs.ringing) return;
  const x = land.x(land.era.bell);
  const foot = GY + bellLane(land.era);
  const swing = Math.sin(now / 110) * 1.5;
  ["  y  ", " yYy ", " yYy ", "yyYyo", "  o  "].forEach((row, j) =>
    [...row].forEach((c, i) => {
      if (c === " ") return;
      ctx.fillStyle = { y: "#e0a93a", Y: "#ffe08a", o: "#9c6b1f" }[c]!;
      ctx.fillRect(x + 2 + i + Math.round(swing * j * 0.6), foot - 14 + j, 1, 1);
    }),
  );
  if (tick % 6 === 5) return;
  const y = foot - 24 + (tick % 6 < 2 ? 1 : 0);
  ctx.fillStyle = "#ff4a3f";
  ctx.fillRect(x + 4, y, 2, 4);
  ctx.fillRect(x + 4, y + 5, 2, 1);
}

function fall(now: number) {
  const snow = weather === "snow";
  const beat = now / BUSY_MS;
  ctx.fillStyle = snow ? "rgba(255, 255, 255, 0.9)" : "rgba(208, 230, 245, 0.75)";
  for (let i = 0; i < land.width / (snow ? 7 : 4); i++) {
    const speed = snow ? 0.5 + (i % 3) * 0.25 : 5 + (i % 3);
    const x = i * 37 + (snow ? Math.sin(beat / 14 + i) * 3 : beat * 2);
    ctx.fillRect(Math.floor(((x % land.width) + land.width) % land.width), Math.floor(i * 23 + beat * speed) % H, 1, snow ? 1 : 3);
  }
}

function fireflies() {
  ctx.fillStyle = "#d8f56a";
  const to = land.x(land.era.city[0]) - 8;
  for (let i = 0; i < 16; i++) {
    if (noise(i, tick >> 3, 462) < 0.45) continue;
    ctx.fillRect(Math.round(150 + noise(i, 1, 463) * (to - 150) + Math.sin(tick / 20 + i) * 5), Math.round(GY - 4 - noise(i, 2, 463) * 9 + Math.sin(tick / 13 + i * 2) * 2), 1, 1);
  }
}

function schedule(wait?: number) {
  clearTimeout(timer);
  if (!view?.visible) return;
  const lively = dogs.busy || war.busy || effects.busy || burning.length > 0 || view.damage !== shown.damage || performance.now() < livelyUntil;
  const still = weather === "rain" || weather === "snow" ? WET_MS : IDLE_MS;
  timer = setTimeout(() => {
    frame();
    schedule();
  }, wait ?? (lively ? BUSY_MS : still));
}

window.addEventListener("resize", () => {
  layout();
  schedule(0);
});

if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  (await import("./demo")).start(receive);
} else {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  await listen<View>("town", (event) => receive(event.payload));
  const now = await invoke<View | null>("ready");
  if (now && !view) receive(now);
}
