import { railOpen } from "./freight";
import { tourFrame } from "./tour";
import { Garden, setSeason } from "./garden";
import { drawMoon, upperSky, skyMotion, driftingLeaves } from "./atmosphere";
/** 띠에 마을을 그린다. 배경은 가끔만 새로 만들고, 그 위에 움직이는 것을 얹는다. */
import { ART, ERAS, GY, H, RISE, Sheet, bellLane, clamp, noise, pen, type Rgb } from "./art";
import { Hazards } from "./disaster";
import { celebrate, festivalAt, greeting } from "./festival";
import { drawBoard, BOARD_SPACE } from "./board";
import { Dogs, type Scene } from "./dogs";
import { Doom } from "./doom";
import { Effects } from "./effects";
import { Folk } from "./folk";
import { LANDMARK, Land, SEA, eraOf, nextEra, type Plan } from "./land";
import { daylight, lightAt, type Light, type Weather } from "./sky";
import type { View } from "./state";
import { speak, t } from "./tongue";

const BUSY_MS = 125;
/** 아무도 일하지 않고 눈만 내릴 때. 비는 빨라서 `BUSY_MS`로 그려야 빗줄기로 보인다. */
const SNOW_MS = 250;
const IDLE_MS = 500;
const HOUR = 3_600_000;
/** 산에서 항구까지 다 보이는 가장 좁은 너비(도트). `frame.rs`의 `TOWN_DOTS`와 같아야 한다. */
const TOWN = 920;

const canvas = document.getElementById("strip") as HTMLCanvasElement;
const ctx = pen(canvas);
const land = new Land();
const garden = new Garden();
let dogs = new Dogs();
let folk = new Folk();
let hazards = new Hazards();
let doom = new Doom();
let effects = new Effects();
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
let shown: Plan = { era: "", points: -1, damage: 0, path: "read", ruin: 0 };
let nextFall = 0,
  hitAt = 0;

/** 1도트가 물리 픽셀의 정수배가 되게 맞춘다. 배율 125%에서 2.5픽셀이 되면 도트 크기가 들쭉날쭉해진다. */
function layout() {
  if (!view) return;
  const scale = window.devicePixelRatio;
  const [wide, high] = [window.innerWidth * scale, window.innerHeight * scale];
  // 확대해도 부두와 상태판 사이에 앞쪽 항로를 확보한다.
  const fit = wide / TOWN;
  land.solid = view.options.mode === "window";
  // 창은 마을이 다 들어가는 가장 큰 도트로 그리고 남는 높이를 하늘로 채운다.
  const dot = land.solid ? Math.max(1, Math.floor(Math.min(fit, high / H))) : Math.min(view.dot, fit);
  const width = Math.max(1, Math.ceil(wide / dot));
  canvas.width = width;
  if (land.solid) land.extra = Math.max(0, Math.ceil(high / dot) - H);
  else land.extra = view.options.size === "large" ? 88 : view.options.size === "medium" ? 44 : 0;
  canvas.height = H + land.extra;
  ctx.setTransform(1, 0, 0, 1, 0, land.extra);
  composed = -1e9;
  canvas.style.width = `${(width * dot) / scale}px`;
  canvas.style.height = `${((H + land.extra) * dot) / scale}px`;
  if (width === land.width) return;
  land.resize(width);
  shown.era = "";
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
  // 해 뜨고 지는 시각이 철마다 달라, 고른 새벽과 노을도 거기에 맞춘다.
  const { rise, set } = daylight(date);
  const fixed = { dawn: rise + 0.25, morning: 9, day: 12.5, afternoon: 16, dusk: set - 0.2, night: 22, midnight: 0, predawn: 4 }[
    option
  ];
  if (fixed !== undefined) return fixed;
  if (option === "lunarDay") return (6 + performance.now() / 2000) % 24;
  if (option === "cycle") return (date.getTime() / 60_000) % 24;
  return date.getHours() + date.getMinutes() / 60;
}

function wanted(): Plan {
  const { built, options, path } = view!;
  const real = { era: eraOf(built), points: built, damage: shown.damage, path, ruin: shown.ruin };
  // 세상이 끝나는 동안에는 고른 시대가 아니라 실제 마을을 보여 준다.
  if (options.era === "auto" || doom.active) return real;
  const era = options.era === "cycle" ? ERAS[Math.floor(Date.now() / 600_000) % ERAS.length].id : options.era;
  // 고른 시대는 다 자란 모습으로 보여 준다.
  if (!ART.eras[era]) return real;
  return { ...real, era, points: (nextEra(era)?.at ?? 1e6) - 1 };
}

/** 실제 상태를 화면이 뒤따라가게 한다. 달라졌으면 땅을 다시 만든다. */
function follow(now: number) {
  const first = shown.points < 0;
  const target = view!.damage;
  let damage = shown.damage;
  hazards.vortex?.track(land, now, damage, target);
  const approaching = hazards.approaching(now);
  if (first || shown.era === "" || doom.active) {
    damage = target;
    hitAt = nextFall = 0;
  } else if (target <= damage) {
    hitAt = 0;
    if (target < damage && now >= nextFall) {
      damage = Math.max(target, damage - 0.25);
      nextFall = now + 280;
    }
  } else if (!approaching && now >= nextFall) {
    if (!hitAt && hazards.active) {
      hitAt = now + 650;
    } else if (now >= hitAt) {
      damage = Math.min(target, Math.floor(damage) + 1);
      hitAt = 0;
      nextFall = now + (hazards.fire && damage < 4 ? 1250 : 500);
    }
  }
  const next = { ...wanted(), damage, ruin: doom.ruin(now, land.width) };
  if ((Object.keys(next) as (keyof Plan)[]).every((k) => next[k] === shown[k])) return;

  const before = { plan: shown, standing: land.standing };
  shown = next;
  land.build(shown);
  composed = -1e9;
  folk.settle(shown.era, land);
  if (first || before.plan.era === "") return;
  livelyUntil = now + 20_000;
  if (before.plan.era !== shown.era || shown.ruin) {
    if (view!.options.era === "auto" && !doom.busy(now)) {
      const [from, to] = land.era.city.map((x) => land.x(x));
      effects.fireworks(from, to, now, 24, land.extra);
    }
    return;
  }
  for (const s of land.standing) {
    const was = before.standing.find((q) => q.piece === s.piece);
    const middle = s.x + s.piece.w / 2;
    if (!was || (was.ruined && !s.ruined)) {
      effects.add("spark", middle, GY + (s.piece.lane ?? 0), 1600, now);
    } else if (s.up > was.up) {
      effects.add("spark", middle, GY + (s.piece.lane ?? 0) - s.up * s.piece.h, 650, now);
    } else if (s.ruined && s.up < was.up) {
      if (!was.ruined) hazards.vortex?.lift(was, now);
      const foot = GY + (s.piece.lane ?? 0);
      effects.add("debris", middle, foot, 1350, now, 0, s.piece.w, (foot - s.piece.y) * was.up);
      effects.collapse(s.x, s.piece.w, now);
    }
  }
}

let tour: ReturnType<typeof tourFrame> | null = null;
let sourceView: View | null = null;
let tourStart = 0,
  tourTick = -1;

function receive(next: View) {
  const now = performance.now();
  if (Boolean(next.options.tour) !== Boolean(sourceView?.options.tour)) {
    dogs = new Dogs();
    hazards = new Hazards();
    doom = new Doom();
    effects = new Effects();
    folk = new Folk();
    view = null;
    shown.era = "";
    shown.points = -1;
    shown.damage = 0;
    shown.ruin = 0;
    composed = -1e9;
    tourStart = now;
    tourTick = -1;
    tour = null;
    setSeason();
  }
  sourceView = next;
  speak(next.english);
  if (next.options.tour) advanceTour(now);
  else applyView(next);
  schedule(0);
}

function advanceTour(now: number) {
  tourTick = Math.floor((now - tourStart) / 500);
  const next = tourFrame(sourceView!, (now - tourStart) / 1000);
  if (next.season !== tour?.season) {
    setSeason(next.season);
    shown.era = "";
  }
  tour = next;
  applyView(next.view);
}

function applyView(next: View) {
  const now = performance.now();
  const first = view === null;
  const gained = view !== null && next.points > view.points;
  const wasVisible = view?.visible ?? false;
  const resized = next.dot !== view?.dot || next.options.size !== view?.options.size || next.options.mode !== view?.options.mode;
  view = next;
  doom.sync(next.doom, now);
  if (resized) layout();
  const storm = hazards.storm;
  hazards.sync(next.event, now);
  if (storm !== hazards.storm) composed = -1e9;
  follow(now);
  dogs.sync(next.dogs, land, now, first);
  if (gained) {
    livelyUntil = now + 15_000;
  }
  if (next.visible && !wasVisible) last = now;
}

function compose(now: number) {
  const { options } = view!;
  const date = new Date();
  let rainbow: boolean;
  [weather, rainbow] = chooseWeather(options.weather, date);
  if (hazards.storm) weather = "rain";
  light = lightAt(
    tour?.hour ?? chooseHour(options.time, date),
    date,
    weather,
    land.width,
    doom.gloom(now),
    tour ? undefined : options.phase,
  );
  for (const orb of [light.sun, light.moon]) if (orb) orb.y -= Math.round(land.extra * 0.64 * clamp((32 - orb.y) / 20));
  land.compose(light, weather, date.getTime() / 9000, rainbow);
  const bright = (low: Rgb) => light.mul.map((v, i) => v + (low[i] - v) * light.dark) as Rgb;
  sheet.tint(light.mul);
  hero.tint(bright([0.86, 0.88, 0.98]));
  composed = now;
}

function statusBoard() {
  if (view!.options.board) drawBoard(ctx, land.width, shown.era, view!.pc, view!.dogs);
  if (tour) {
    ctx.save();
    ctx.font = 'bold 10px "Malgun Gothic", sans-serif';
    const label = t("시연 · ", "Demo · ") + tour.label;
    const w = Math.ceil(ctx.measureText(label).width) + 9;
    ctx.fillStyle = "#17203bce";
    // 창에서는 왼쪽 위에 신호등 버튼이 있다.
    const x = land.solid ? (land.width - w) >> 1 : 3;
    ctx.fillRect(x, 3 - land.extra, w, 14);
    ctx.fillStyle = "#ffdf96";
    ctx.fillText(label, x + 4, 14 - land.extra);
    ctx.restore();
  }
}

function frame() {
  const now = performance.now();
  if (tour && Math.floor((now - tourStart) / 500) !== tourTick) advanceTour(now);
  const dt = Math.min(0.6, (now - last) / 1000);
  last = now;
  tick++;
  follow(now);
  const { options, path, past } = view!;
  const pc = options.pc ? view!.pc : null;
  const quick = tour || options.time === "cycle" || options.weather === "cycle";
  if (now - composed > (options.time === "lunarDay" ? 120 : doom.busy(now) || tour ? 600 : quick ? 3000 : 10_000)) compose(now);

  doom.update(land, now, effects);
  const scene: Scene = {
    right: Math.max(24, land.width - (options.board ? BOARD_SPACE : 0)),
    land,
    now,
    dt,
    tick,
    fires: hazards.fires(land, now),
    site: land.site ? land.site.x : null,
    shelter: doom.active || hazards.storm ? 100 : null,
  };
  const seaClosed = doom.busy(now) || hazards.storm || shown.points < 4;
  folk.update(land, now, dt, light.dark, weather, hazards.active || doom.active, seaClosed, pc);
  dogs.update(scene);

  ctx.clearRect(0, -land.extra, land.width, H + land.extra);
  ctx.save();
  doom.shake(ctx, now);
  upperSky(ctx, land, light, weather, now);
  ctx.drawImage(land.canvas, 0, 0);
  drawMoon(ctx, land, light, weather);
  if (!doom.busy(now) && !hazards.storm) skyMotion(ctx, land, light, weather, now, tour?.sky);
  water();
  // 충돌 뒤에는 폐허와 먼지층만 그린다. 통신량과 상관없이 모든 운항을 중단한다.
  if (doom.impacted(now)) {
    ctx.drawImage(land.front, 0, 0);
    ctx.drawImage(land.canopy, 0, 0);
    doom.draw(ctx, land, now);
    ctx.restore();
    statusBoard();
    return;
  }
  if (shown.ruin < 0.45)
    garden.draw(ctx, sheet, land, shown.era, shown.points, now, light, weather === "snow", doom.active || hazards.active);
  machines(now, pc?.cpu ?? 1);
  if (!doom.active && !hazards.active) builders(now);
  if (!seaClosed) folk.drawSea(ctx, sheet, land, tick, light.dark, now);

  if (pc?.gpu) energy(now, pc.gpu);
  if (past > 0) sheet.draw(ctx, "relic", 0, 4, 13);
  const event = doom.busy(now) || hazards.active ? null : tour ? tour.festival : festivalAt(new Date());
  if (event) celebrate(ctx, land, now, effects, event);
  folk.draw(ctx, sheet, tick, true);
  ctx.drawImage(land.front, 0, 0);
  if (shown.ruin < 0.5 && shown.points >= 2) cargo(pc?.memory ?? 1);
  if (land.era.path === "road" && land.standing.some((s) => s.piece.name === "tunnel"))
    traffic(now, dt, hazards.active || doom.active);
  folk.drawCarts(ctx, sheet, land, path, tick);
  folk.draw(ctx, sheet, tick, false);
  ctx.drawImage(land.canopy, 0, 0);
  if (shown.points >= 4) folk.drawFerry(ctx, hero, land, scene.right, now, light.dark, shown.points, seaClosed, resting());
  fires(now, pc?.cpu ?? 1);
  hazards.draw(ctx, land, now, hero, shown.era);
  effects.draw(ctx, now, light.dark > 0.6);
  ctx.drawImage(land.bell, 0, 0);
  bell(now);
  if (!doom.busy(now) && !hazards.storm && event !== "spring" && weather !== "snow") driftingLeaves(ctx, land, now, light.dark);
  dogs.draw(ctx, hero, scene, effects);
  if (!doom.busy(now) && !hazards.active) dogs.bubbles(ctx, scene, greeting(event, now), effects);
  ctx.restore();
  statusBoard();
  if (doom.busy(now)) doom.draw(ctx, land, now);
  else if (hazards.storm) return;
  else if (weather === "rain") rain(now);
  else if (weather === "snow") snow(now);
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

/** 건설과 재난 복구. 발판 위 인부와 자재가 현재 공사 높이를 따라간다. */
function builders(now: number) {
  const site = land.standing.find((s) => s.ruined && s.up > 0 && s.up < 1) ?? land.site;
  if (!site || site.piece.h < 8 || site.piece.w < 9) return;
  const { piece: p, x, up } = site;
  const foot = GY + (p.lane ?? 0);
  const y = foot - Math.floor((foot - p.y) * up);
  const worker = Math.round(x + 2 + (p.w - 8) * (0.5 + 0.5 * Math.sin(now / 3200)));
  ctx.fillStyle = "#633f35";
  ctx.fillRect(worker - 2, y, 10, 2);
  sheet.draw(ctx, "man/" + shown.era + "/0", tick >> 1, worker, y - GY);
  ctx.fillStyle = "#ffcb36";
  ctx.fillRect(worker - 1, y - 9, 6, 2);
  const hook = Math.round(3 + Math.sin(now / 640) * 2);
  ctx.fillStyle = "#664431";
  ctx.fillRect(worker + 5, y - hook, 1, hook);
  ctx.fillStyle = "#c6d2d9";
  ctx.fillRect(worker + 4, y - hook, 4, 2);
  if (land.era.path === "road") {
    const mast = x + 2,
      top = Math.max(4, p.y - 6);
    const end = x + p.w - 2;
    ctx.fillStyle = "#e59830";
    ctx.fillRect(mast, top, 2, foot - top);
    ctx.fillRect(mast - 4, top, p.w + 4, 2);
    ctx.fillStyle = "#4d4953";
    ctx.fillRect(mast - 4, top + 2, 5, 3);
    const lift = Math.round((y - top - 5) * (0.5 + 0.45 * Math.cos(now / 1200)));
    ctx.fillRect(end, top + 2, 1, lift);
    ctx.fillStyle = "#b96736";
    ctx.fillRect(end - 3, top + lift + 2, 6, 3);
  } else {
    ctx.fillStyle = "#e5a257";
    for (let j = 0; j < 3; j++) ctx.fillRect(x - 1, foot - 2 - j * 2, 6 - j, 1);
  }
}
/** 도는 것과 굴뚝. CPU가 바쁠수록 빠르고 짙다. */
function machines(now: number, cpu: number) {
  for (const s of land.standing) {
    if (s.piece.name === "lighthouse" && s.up === 1 && !s.ruined) {
      const x = s.x + 7;
      if (shown.era === "medieval") {
        ctx.fillStyle = tick % 3 ? "#ffb320" : "#ff7331";
        ctx.fillRect(x - 1, GY - 31 - (tick % 3), 2, 4 + (tick % 3));
        ctx.fillStyle = "#fff178";
        ctx.fillRect(x, GY - 29, 1, 3);
      } else if (shown.era === "modern" || shown.era === "industrial") {
        const reach = Math.round(43 * Math.cos(now / 1250));
        ctx.fillStyle = "rgba(255,242,176,0.42)";
        for (let i = 0; i < Math.abs(reach); i++) {
          const r = Math.floor(i / 9);
          ctx.fillRect(x + Math.sign(reach) * i, GY - 24 - r, 1, r * 2 + 1);
        }
      }
    }
    const { rotor, smoke } = s.piece;
    if (rotor && !s.ruined) {
      const turn = Math.floor((now / 1000) * [0.7, 1.6, 4, 8][cpu]);
      sheet.draw(ctx, land.era.path === "road" ? "turbine" : "rotor", turn, s.x + rotor[0] - s.piece.x, rotor[1] - GY);
    }
    // 굴뚝마다 다른 때에 피어오른다.
    if (smoke && !smoked.has(s.piece)) smoked.set(s.piece, now - 2600 * noise(s.x, 1, 455));
    if (smoke && !s.ruined && now - smoked.get(s.piece)! > [2600, 1500, 800, 420][cpu]) {
      smoked.set(s.piece, now);
      for (const [x, y] of smoke) effects.add("smoke", s.x + x - s.piece.x, y, 2600, now);
    }
  }
  if (land.era.path !== "road" || !land.standing.some((s) => s.piece.name === "tunnel" && s.up === 1 && !s.ruined)) return;
  const t = now / 1000;
  const flight = (t % 80) * 34;
  if (flight < land.width && !doom.busy(now))
    sheet.draw(ctx, "plane", 0, land.width - flight, -40 - RISE / 2 + (flight / land.width) * 6, true);
}
const smoked = new Map<object, number>();

/** 재난 중에 서둘러 빠져나간 거리와, 빠져나가서 아직 돌아오지 않은 차. */
let rush = 0;
const fled = new Set<number>();

function traffic(now: number, dt: number, evacuating: boolean) {
  if (evacuating && fled.size < 6) rush += 90 * dt;
  // 산 어귀의 터널에서 나와 마을을 지나 다리 건너 항구로 들어간다.
  const [from, to] = [104, land.bridgeEnd ?? land.shore];
  const t = now / 1000;
  const lane = to - from;
  const cars =
    shown.era === "future" ? ["pod0", "bus0", "pod1", "bus1", "pod2", "pod0"] : ["car0", "bus0", "car1", "bus1", "car2", "car0"];
  ctx.save();
  ctx.beginPath();
  ctx.rect(from, 0, lane, H);
  ctx.clip();
  const list = cars.flatMap((car, i) => {
    const left = i % 2 === 1;
    const at = (t * (13 + i * 2) + i * lane * 0.23 + rush) % (lane + 200);
    if (at > lane) {
      if (evacuating) fled.add(i);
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

/** GPU가 바쁠수록 상징 건물에서 빛이 솟는다. */
function energy(now: number, gpu: number) {
  const source = land.standing.find((s) => s.piece.breaks === LANDMARK && !s.ruined);
  if (!source) return;
  const { piece, x } = source;
  for (let i = 0; i < [0, 5, 11, 20][gpu]; i++) {
    const p = (now / (2600 - gpu * 400) + noise(i, 1, 480)) % 1;
    const at = x + piece.w * (0.2 + 0.6 * noise(i, 2, 480)) + Math.sin(now / 500 + i) * 2;
    const y = piece.y + piece.h * 0.55 * noise(i, 3, 480) - p * 14;
    ctx.fillStyle = p < 0.35 ? "#e6fbff" : p < 0.7 ? "#8feaff" : "#5fb4ec";
    ctx.fillRect(Math.round(at), Math.round(y), 1, p < 0.5 ? 2 : 1);
  }
}

/** 창고 앞의 짐. 메모리가 찰수록 쌓이고, 넘치면 길까지 흘러나온다. */
function cargo(memory: number) {
  const [x, sprite] = land.era.cargo;
  const w = sprite === "crate" ? 6 : 7;
  const count = [1, 3, 6, 11][memory];
  let placed = 0;
  for (let row = 0; placed < count; row++) {
    const wide = memory === 3 ? 5 - row : 3 - row;
    for (let i = 0; i < Math.max(1, wide) && placed < count; i++, placed++)
      sheet.draw(ctx, sprite, i + row, land.x(x) + (i + row / 2) * w, 8 - row * (sprite === "crate" ? 5 : 4));
  }
}

function fires(now: number, cpu: number) {
  const beat = tick >> 1;
  const fire = land.era.fire;
  if (fire && shown.points > 0 && !shown.ruin) {
    const size = fire[1] ? ["small", "mid", "mid", "big"][cpu] : "small";
    const w = { small: 4, mid: 8, big: 14 }[size]!;
    glow.draw(ctx, `glow/fire/${size}`, beat, land.x(fire[0]) + 5 - w / 2, fire[2] - 1);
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

/** 가는 빗줄기. 저마다 정해진 땅에 떨어져 작은 파문을 남긴다. 분위기는 빗방울 수가 아니라 젖은 땅과 구름이 만든다. */
function rain(now: number) {
  for (let i = 0; i < land.width / 15; i++) {
    const fall = now / (620 + noise(i, 1, 451) * 260) + noise(i, 2, 451);
    const [round, p] = [Math.floor(fall), fall % 1];
    const x = noise(i, round & 255, 452) * land.width;
    const ground = GY + 1 + noise(i, round & 255, 453) * (H - GY - 2);
    if (p < 0.82) {
      const y = 22 - land.extra + (ground - 22 + land.extra) * (p / 0.82);
      const far = (ground - y) * 0.22;
      ctx.fillStyle = `rgba(206, 226, 240, ${0.16 + 0.26 * clamp((y - 22) / 26)})`;
      ctx.fillRect(Math.round(x + far + 0.6), Math.round(y - 5), 1, 3);
      ctx.fillRect(Math.round(x + far), Math.round(y - 2), 1, 3);
    } else {
      ctx.fillStyle = `rgba(214, 232, 244, ${0.55 * (1 - p) * 5})`;
      const r = p < 0.91 ? 1 : 2;
      ctx.fillRect(Math.round(x) - r, Math.round(ground), 1, 1);
      ctx.fillRect(Math.round(x) + r, Math.round(ground), 1, 1);
      if (r === 1) ctx.fillRect(Math.round(x), Math.round(ground) - 1, 1, 1);
    }
  }
}

/** 천천히 흔들리며 내려앉는 눈송이. */
function snow(now: number) {
  for (let i = 0; i < land.width / 11; i++) {
    const p = (now / (7000 + noise(i, 1, 454) * 5000) + noise(i, 2, 454)) % 1;
    const x = noise(i, 3, 454) * land.width + Math.sin(now / 1300 + i * 2) * 4 + p * 14;
    const y = 16 - land.extra + p * (GY + noise(i, 4, 454) * (H - GY) - 16 + land.extra);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.35 + 0.6 * clamp((y - 16) / 24)})`;
    ctx.fillRect(Math.round(x), Math.round(y), i % 7 ? 1 : 2, i % 7 ? 1 : 2);
  }
}

function fireflies() {
  ctx.fillStyle = "#d8f56a";
  const to = land.x(land.era.city[0]) - 8;
  for (let i = 0; i < 16; i++) {
    if (noise(i, tick >> 3, 462) < 0.45) continue;
    ctx.fillRect(
      Math.round(150 + noise(i, 1, 463) * (to - 150) + Math.sin(tick / 20 + i) * 5),
      Math.round(GY - 4 - noise(i, 2, 463) * 9 + Math.sin(tick / 13 + i * 2) * 2),
      1,
      1,
    );
  }
}

/** 일하는 세션이 하나도 없는지. 그동안 배와 열차는 부두에서 쉰다. */
function resting() {
  return !tour && view!.dogs.every((dog) => dog.doing === "idle");
}

function schedule(wait?: number) {
  clearTimeout(timer);
  if (!view?.visible) return;
  const lively =
    (shown.points >= railOpen && !hazards.storm && !folk.moored) ||
    tour ||
    view.options.time === "lunarDay" ||
    dogs.busy ||
    hazards.active ||
    effects.busy ||
    view.damage !== shown.damage ||
    weather === "rain" ||
    doom.busy(performance.now()) ||
    performance.now() < livelyUntil;
  const still = weather === "snow" || shown.points >= 4 ? SNOW_MS : IDLE_MS;
  timer = setTimeout(
    () => {
      frame();
      schedule();
    },
    wait ?? (lively ? BUSY_MS : still),
  );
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
