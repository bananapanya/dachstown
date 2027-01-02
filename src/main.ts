/** 띠에 마을을 그린다. 배경은 가끔만 새로 만들고, 그 위에 움직이는 것을 얹는다. */
import { GY, H, Sheet, bellLane, clamp, noise, pen, type Rgb } from "./art";
import { drawMoon, upperSky, skyMotion, driftingLeaves } from "./atmosphere";
import { Hazards } from "./disaster";
import { celebrate, festivalAt, greeting } from "./festival";
import { openBoard, readHistory } from "./board";
import { addButtons } from "./buttons";
import { Dogs } from "./dogs";
import { Doom } from "./doom";
import { Effects } from "./effects";
import { Folk } from "./folk";
import { inside, inspectionCard } from "./inspection";
import { LANDMARK, type Land, type Plan } from "./land";
import { setSeason } from "./season";
import { daylight, lightAt, type Light, type Weather } from "./sky";
import type { View } from "./state";
import { eraOf, nextEra, theme, wear, type Frame, type Life, type Theme } from "./theme";
import { known, load } from "./themes/load";
import { openArchipelago } from "./themes/archipelago";
import { speak, t } from "./tongue";
import { tourFrame } from "./tour";

const MOTION_MS = 1000 / 30;
const AMBIENT_MS = 1000 / 15;
/** 걷기, 물결, 불꽃의 도트 그림은 초당 여덟 장을 기준으로 만든다. */
const POSE_MS = 125;
const IDLE_MS = 500;
const HOUR = 3_600_000;
/** 산에서 항구까지 다 보이는 가장 좁은 너비(도트). `frame.rs`의 `TOWN_DOTS`와 같아야 한다. */
const TOWN = 920;

const canvas = document.getElementById("strip") as HTMLCanvasElement;
const ctx = pen(canvas);
const showHint = inspectionCard();
/** 테마를 입을 때 새로 만든다. */
let land: Land;
let life: Life;
let folk: Folk;
let dogs: Dogs;
let hazards: Hazards;
let doom: Doom;
let effects: Effects;
/** 밤에 어두워지는 벌, 닥스가 묻히지 않게 덜 어두워지는 벌, 늘 밝은 벌. */
let sheet: Sheet, hero: Sheet, glow: Sheet;

let view: View | null = null;
let light: Light;
let weather: Weather = "clear";
let tick = 0;
let last = performance.now();
let timer: number | undefined;
let animation: number | undefined;
let nextFrameAt = 0;
let composed = -1e9;
let livelyUntil = 0;
/** 화면에 보이는 마을. 실제 값을 연출에 맞춰 뒤따라간다. */
const nowhere: Plan = { era: "", points: -1, damage: 0, path: "read", ruin: 0 };
let shown = nowhere;
let nextFall = 0,
  hitAt = 0;

let board: ReturnType<typeof openBoard> | undefined;
let overBoard = false;

/** 사진을 찍는 동안. 띠에서도 비치지 않는 하늘을 높게 그린다. */
let posing = false;

/** 1도트가 물리 픽셀의 정수배가 되게 맞춘다. 배율 125%에서 2.5픽셀이 되면 도트 크기가 들쭉날쭉해진다. */
function layout() {
  if (!view) return;
  const scale = window.devicePixelRatio;
  const [wide, high] = [window.innerWidth * scale, window.innerHeight * scale];
  const fit = wide / TOWN;
  const windowed = view.options.mode === "window";
  land.solid = posing || windowed;
  canvas.toggleAttribute("data-tauri-drag-region", windowed && !aimed);
  // 창은 마을이 다 들어가는 가장 큰 도트로 그리고 남는 높이는 지형과 하늘에 쓴다. 띠는 사진을 찍는 동안에도
  // 도트를 바꾸지 않는다. 너비가 달라지면 배와 주민이 처음부터 다시 나온다.
  const dot = windowed ? Math.max(1, Math.floor(Math.min(fit, high / H))) : Math.min(view.dot, fit);
  const width = Math.max(1, Math.ceil(wide / dot));
  canvas.width = width;
  const steps = (value: string) => value === "large" ? 2 : value === "medium" ? 1 : 0;
  const spare = Math.max(0, Math.ceil(high / dot) - H);
  // 띠의 하늘과 지형은 따로 고른다. 창에서는 지형을 먼저 펼친 뒤 남는 자리를 하늘로 채운다.
  const ground = windowed ? Math.min(spare, H) : steps(view.options.depth) * H / 2;
  land.extra = posing ? 88 : windowed ? spare - ground : steps(view.options.size) * 44;
  canvas.height = H + ground + land.extra;
  ctx.setTransform(1, 0, 0, 1, 0, land.extra);
  composed = -1e9;
  canvas.style.width = `${(width * dot) / scale}px`;
  canvas.style.height = `${(canvas.height * dot) / scale}px`;
  pointer = townPoint(pointerAt);
  showHint();
  if (width === land.width && H + ground === land.height) return;
  const sameWidth = width === land.width;
  land.resize(width, H + ground);
  if (sameWidth && shown.era) {
    // 시야만 바뀌면 이동 중인 주민, 전투와 복구 진행을 그대로 둔다.
    land.build(shown);
    return;
  }
  shown = { ...shown, era: "" };
  folk.clear();
  life.clear();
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
  const era = options.era === "cycle" ? theme.eras[Math.floor(Date.now() / 600_000) % theme.eras.length].id : options.era;
  // 고른 시대는 다 자란 모습으로 보여 준다.
  if (!theme.art.eras[era]) return real;
  return { ...real, era, points: (nextEra(era)?.at ?? 1e6) - 1 };
}

/** 실제 상태를 화면이 뒤따라가게 한다. 달라졌으면 땅을 다시 만든다. */
function follow(now: number) {
  const first = shown.points < 0;
  const target = view!.damage;
  let damage = shown.damage;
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
  const next = { ...wanted(), damage, ruin: doom.ruin(now, land) };
  if ((Object.keys(next) as (keyof Plan)[]).every((k) => next[k] === shown[k])) return;

  const before = { plan: shown, standing: land.standing };
  shown = next;
  land.build(shown);
  composed = -1e9;
  folk.settle(shown.era, land);
  life.settle(shown);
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
      if (!was.ruined) hazards.hurricane?.lift(was, now);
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

/** 마을을 처음부터 다시 연다. 테마를 갈아입거나 전체 순환을 켜고 끌 때다. */
function reopen() {
  showHint();
  board?.resetFrames();
  ({ land, life } = theme.open());
  folk = new Folk();
  dogs = new Dogs();
  hazards = new Hazards();
  doom = new Doom();
  effects = new Effects();
  view = null;
  shown = nowhere;
  composed = -1e9;
  tour = null;
  tourStart = performance.now();
  tourTick = -1;
  setSeason();
}

function dress(next: Theme) {
  wear(next);
  [sheet, hero, glow] = [new Sheet(next.art), new Sheet(next.art), new Sheet(next.art)];
  sourceView = null;
  reopen();
}

/** 마지막으로 받은 마을. 테마의 그림을 읽는 사이에 온 것 중에서는 가장 새것만 쓴다. */
let latest: View | null = null;
let islands: ReturnType<typeof openArchipelago> | null = null;
let skyDrag: HTMLElement | null = null;

// Apply the effect once to the composited scene. Window controls and saved photos stay clear.
function setTransparency(value: string) {
  const match = /^(all|top)(15|30|40|50|70|100)$/.exec(value);
  const alpha = match ? 1 - Number(match[2]) / 100 : 1;
  const surface = islands?.frame ?? canvas;
  surface.style.opacity = match?.[1] === "all" ? String(alpha) : "";
  const mask = match?.[1] === "top"
    ? `linear-gradient(to bottom, rgba(0,0,0,${alpha}), black 72%)` : "";
  surface.style.setProperty("-webkit-mask-image", mask);
  surface.style.maskImage = mask;
}

function receive(next: View) {
  latest = next;
  const id = known(next.options.theme);
  if (id === "archipelago") {
    if (!islands) {
      board?.destroy(); board = undefined; overBoard = false;
      aim(null);
      showHint();
      pointerAt = null;
      view = sourceView = null; tour = null; pointer = null;
      wake(); canvas.hidden = true;
      islands = openArchipelago(id => { void tell?.("visit",{id}).catch(console.error); });
    }
    speak(next.english);
    const windowed=next.options.mode === "window";
    document.body.classList.toggle("sky-window",windowed);
    if (windowed && !skyDrag) {
      skyDrag=document.createElement("div"); skyDrag.className="sky-drag";
      skyDrag.setAttribute("data-tauri-drag-region",""); document.body.insertBefore(skyDrag,canvas);
    } else if (!windowed) { skyDrag?.remove(); skyDrag=null; }
    islands.update(next);
    setTransparency(next.options.transparency);
    return;
  }
  if (islands) {
    aim(null); islands.close(); islands=null; skyDrag?.remove(); skyDrag=null;
    document.body.classList.remove("sky-window"); canvas.hidden=false;
    if (theme?.id === id) reopen();
  }
  setTransparency(next.options.transparency);
  if (id === theme?.id) show(next);
  else
    void load(id).then((ready) => {
      if (latest !== next) return;
      dress(ready);
      show(next);
    });
}

function show(next: View) {
  const now = performance.now();
  if (sourceView && Boolean(next.options.tour) !== Boolean(sourceView.options.tour)) reopen();
  sourceView = next;
  board ??= openBoard({
    visit: id => { void tell?.("visit", {id}).catch(console.error); },
    readHistory: detail => readHistory(detail, sourceView!),
  });
  board.update(next);
  speak(next.english);
  if (next.options.tour) advanceTour(now);
  else applyView(next);
  wake();
}

function advanceTour(now: number) {
  tourTick = Math.floor((now - tourStart) / 500);
  const next = tourFrame(sourceView!, (now - tourStart) / 1000);
  if (next.season !== tour?.season) {
    setSeason(next.season);
    shown = { ...shown, era: "" };
  }
  tour = next;
  applyView(next.view);
}

function applyView(next: View) {
  const now = performance.now();
  const first = view === null;
  const gained = view !== null && next.points > view.points;
  const wasVisible = view?.visible ?? false;
  const resized = next.dot !== view?.dot || next.options.size !== view?.options.size ||
    next.options.depth !== view?.options.depth || next.options.mode !== view?.options.mode;
  view = next;
  if (overBoard && !next.options.board) point(pointerAt);
  if (!next.visible) showHint();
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

function tourLabel() {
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
  if (hazards.finishStorm(now)) composed = -1e9;
  if (tour && Math.floor((now - tourStart) / 500) !== tourTick) advanceTour(now);
  const dt = Math.min(0.6, (now - last) / 1000);
  last = now;
  tick = Math.floor(now / POSE_MS);
  follow(now);
  const { options, past } = view!;
  const pc = options.pc ? view!.pc : null;
  const quick = tour || options.time === "cycle" || options.weather === "cycle";
  if (now - composed > (options.time === "lunarDay" ? 120 : doom.busy(now) || tour ? 600 : quick ? 3000 : 10_000)) compose(now);

  doom.update(land, now, effects);
  const fleeing = hazards.active || hazards.storm || doom.active;
  const right = land.width;
  const scene: Frame = {
    sessions: view!.dogs,
    right,
    probe: !posing && !fleeing && !doom.busy(now) && pointer && pointer.x < right ? { ...pointer } : undefined,
    land,
    now,
    dt,
    tick,
    fires: hazards.fires(land, now),
    site: land.site ? land.site.x : null,
    shelter: doom.active || hazards.storm ? 100 : null,
    plan: shown,
    light,
    weather,
    pc,
    sheet,
    hero,
    effects,
    fleeing,
    storm: hazards.storm,
    ending: doom.busy(now),
    over: doom.impacted(now),
    resting: !tour && view!.dogs.every((dog) => dog.doing === "idle"),
    touring: tour !== null,
  };
  folk.update(land, dt, light.dark, weather, fleeing);
  life.update(scene);
  dogs.update(scene);

  ctx.clearRect(0, -land.extra, land.width, land.height + land.extra);
  ctx.save();
  doom.shake(ctx, now, land);
  upperSky(ctx, land, light, weather, now);
  ctx.drawImage(land.canvas, 0, 0);
  drawMoon(ctx, land, light, weather);
  if (!doom.busy(now) && !hazards.storm) skyMotion(ctx, land, light, weather, now, tour?.sky);
  life.floor(ctx, scene);
  hazards.hurricane?.behind(ctx, land, now, light.dark);
  // 충돌 뒤에는 폐허와 먼지층만 그린다. 통신량과 상관없이 모든 운항을 중단한다.
  if (scene.over) {
    showHint();
    aim(null, overBoard);
    ctx.drawImage(land.front, 0, 0);
    ctx.drawImage(land.canopy, 0, 0);
    doom.draw(ctx, land, now);
    ctx.restore();
    tourLabel();
    return;
  }
  machines(now, pc?.cpu ?? 1);
  if (!fleeing) builders(now);
  life.far(ctx, scene);

  if (pc?.gpu) energy(now, pc.gpu);
  if (past > 0) sheet.draw(ctx, "relic", 0, 4, 13);
  const event = doom.busy(now) || hazards.active ? null : tour ? tour.festival : festivalAt(new Date());
  if (event) celebrate(ctx, land, now, effects, event);
  life.behind(ctx, scene);
  folk.draw(ctx, sheet, tick, true);
  ctx.drawImage(land.front, 0, 0);
  if (shown.ruin < 0.5 && shown.points >= 2) cargo(scene);
  life.among(ctx, scene);
  folk.draw(ctx, sheet, tick, false);
  ctx.drawImage(land.canopy, 0, 0);
  life.near(ctx, scene);
  fires(now, pc?.cpu ?? 1);
  hazards.draw(ctx, land, now, hero, shown.era);
  effects.draw(ctx, now, light.dark > 0.6);
  ctx.drawImage(land.bell, 0, 0);
  bell(now);
  if (!doom.busy(now) && !hazards.storm && event !== "spring" && weather !== "snow") driftingLeaves(ctx, land, now, light.dark);
  dogs.draw(ctx, hero, scene, effects);
  if (!doom.busy(now) && !hazards.active) dogs.bubbles(ctx, scene, greeting(event, now), effects, life);
  dogs.point(pointer);
  aim(overBoard ? null : dogs.door, overBoard);
  const dogCard = !posing && dogs.card(ctx, scene);
  showHint(dogCard ? undefined : scene.probe?.hint, pointerAt);
  ctx.restore();
  tourLabel();
  if (doom.busy(now)) doom.draw(ctx, land, now);
  else if (hazards.storm) return;
  else if (weather === "rain") rain(now);
  else if (weather === "snow") snow(now);
  else if (light.dark > 0.75) fireflies();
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
}
const smoked = new Map<object, number>();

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
function cargo(scene: Frame) {
  const [x, sprite] = land.era.cargo;
  const stock = life.stock?.(scene);
  const w = stock ? stock.image.width + 1 : sprite === "crate" ? 6 : 7;
  const h = stock ? stock.image.height - 1 : sprite === "crate" ? 5 : 4;
  const memory = scene.pc?.memory ?? 1;
  const count = [1, 3, 6, 11][memory];
  let placed = 0;
  for (let row = 0; placed < count; row++) {
    const wide = memory === 3 ? 5 - row : 3 - row;
    for (let i = 0; i < Math.max(1, wide) && placed < count; i++, placed++) {
      const left = Math.round(land.x(x) + (i + row / 2) * w), foot = 8 - row * h;
      if (!stock) {
        sheet.draw(ctx, sprite, i + row, left, foot);
        continue;
      }
      const top = GY + foot - stock.image.height;
      ctx.drawImage(stock.image, left, top);
      if (inside(scene.probe, left, top, w, stock.image.height)) {
        scene.probe.hint = {
          title: stock.name,
          detail: scene.pc ? t("창고 · 메모리 ", "Warehouse · Memory ") + scene.pc.now[1] + "%" : t("창고", "Warehouse"),
          sample: stock.image,
        };
      }
    }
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
    const ground = GY + 1 + noise(i, round & 255, 453) * (land.height - GY - 2);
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
    const y = 16 - land.extra + p * (GY + noise(i, 4, 454) * (land.height - GY) - 16 + land.extra);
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

/** 마우스가 있는 자리(도트). 닥스가 걸어와 마우스 밑에 설 수도 있어 기억해 둔다. */
let pointer: { x: number; y: number } | null = null;
let pointerAt: [number, number] | null = null;

function townPoint(at: [number, number] | null) {
  if (!at) return null;
  const box = canvas.getBoundingClientRect();
  const dot = box.width / canvas.width;
  return { x: (at[0] - box.left) / dot, y: (at[1] - box.top) / dot - land.extra };
}

/** `at`은 화면 왼쪽 위에서 잰 CSS 픽셀이다. */
function point(at: [number, number] | null) {
  if (islands) { aim(null,islands.interactive(at)); return; }
  if (!view || !dogs) return;
  pointerAt = at;
  overBoard = Boolean(at && document.elementFromPoint(...at)?.closest(".town-monitor"));
  pointer = overBoard ? null : townPoint(at);
  if (!pointer) showHint();
  if (dogs.point(pointer)) wake();
  aim(overBoard ? null : dogs.door, overBoard);
}

/** 앱의 명령(`door.rs`). 브라우저 미리보기에는 열 세션이 없다. */
let tell: ((command: "aim" | "visit", args: { id: string | null; interactive?: boolean }) => Promise<unknown>) | undefined;
let aimed: string | null = null;
let sceneControl = false;

/** 누르면 열리는 닥스 위에서만 클릭을 받는다. 그동안은 창도 끌리지 않는다. */
function aim(id: string | null, interactive=false) {
  if (id === aimed && interactive === sceneControl) return;
  sceneControl=interactive;
  aimed = id;
  canvas.style.cursor = id ? "pointer" : "";
  canvas.toggleAttribute("data-tauri-drag-region", !id && view?.options.mode === "window");
  void tell?.("aim", { id, interactive });
}

/** 지금 마을을 PNG로 만든다. 한 번에 그리고 되돌려 화면에는 티가 나지 않는다. */
function photo(): Promise<Blob | null> {
  if (islands) return islands.photo();
  if (!view) return Promise.resolve(null);
  posing = true;
  layout();
  frame();
  const dot = Math.max(2, Math.round(view.dot));
  const copy = document.createElement("canvas");
  [copy.width, copy.height] = [canvas.width * dot, canvas.height * dot];
  const pencil = copy.getContext("2d")!;
  pencil.imageSmoothingEnabled = false;
  pencil.drawImage(canvas, 0, 0, copy.width, copy.height);
  posing = false;
  layout();
  frame();
  return new Promise((done) => copy.toBlob(done, "image/png"));
}

function frameInterval(now: number, view: View) {
  const pace = life.pace(shown.points);
  const lively =
    (pace === "busy" && !hazards.storm) ||
    tour ||
    view.options.time === "lunarDay" ||
    dogs.busy ||
    folk.moving ||
    hazards.active ||
    effects.busy ||
    view.damage !== shown.damage ||
    weather === "rain" ||
    doom.busy(now) ||
    now < livelyUntil;
  return lively ? MOTION_MS : weather === "snow" || pace !== "still" ? AMBIENT_MS : IDLE_MS;
}

function paint(stamp: number) {
  animation = undefined;
  if (!view?.visible) return;
  if (stamp + 1 >= nextFrameAt) {
    frame();
    const interval = frameInterval(stamp, view);
    board?.recordFrame(stamp, canvas.width, canvas.height, interval);
    // 그리는 데 걸린 시간이 쌓이지 않게 화면 갱신 시각에 맞춘다. 밀린 장면은 건너뛴다.
    nextFrameAt = (nextFrameAt && stamp - nextFrameAt < interval ? nextFrameAt : stamp) + interval;
    if (interval > MOTION_MS) {
      timer = setTimeout(requestPaint, Math.max(0, nextFrameAt - performance.now() - 12));
      return;
    }
  }
  requestPaint();
}

function requestPaint() {
  if (animation === undefined) animation = requestAnimationFrame(paint);
}

function wake() {
  clearTimeout(timer);
  nextFrameAt = 0;
  if (view?.visible) requestPaint();
  else if (animation !== undefined) {
    cancelAnimationFrame(animation);
    animation = undefined;
  }
}

// 띠에는 마우스가 닿지 않아 `pointer.rs`가 대신 알려 준다.
document.addEventListener("pointermove", (event) => point([event.clientX, event.clientY]));
document.documentElement.addEventListener("pointerleave", () => point(null));
canvas.addEventListener("click", (event) => {
  // 띠가 자리를 전해 듣기 전에 눌렀을 수 있다.
  point([event.clientX, event.clientY]);
  if (aimed) void tell?.("visit", { id: aimed }).catch(console.error);
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());

window.addEventListener("resize", () => {
  layout();
  wake();
});

if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  Object.assign(window, { photo });
  (await import("./demo")).start(receive);
} else {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  tell = invoke;
  await listen<View>("town", (event) => receive(event.payload));
  await listen<[number, number] | null>("pointer", (event) => point(event.payload));
  await listen("photo", async () => {
    const image = await photo();
    if (image) await invoke("photo", await image.arrayBuffer());
  });
  const now = await invoke<View | null>("ready");
  if (now && !latest) receive(now);
  await addButtons();
}
