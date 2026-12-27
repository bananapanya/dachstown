import { clamp, GY, type Sheet } from "../../art";
import { theme } from "../../theme";
import { RAIL, type EuropeLand } from "./land";
import { freight, railStart, railOpen, exchange, pickup as pick, release as drop, depart } from "./freight";

const ease = (v: number) => {
  const p = clamp(v);
  return p * p * (3 - 2 * p);
};
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
type Point = { x: number; y: number };
const lerp = (a: Point, b: Point, p: number) => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p) });

// 부두 좌표계. 물가가 x=0, 앞쪽 접안면이 x=46이다.
const floor = GY + 15;
const berth = 52;
const upgrades = [4, 46, 214, 485, railOpen, 1300, 1740];

export function voyage(t: number, right: number, shore: number) {
  // 부두를 향해 접안하고, 밧줄과 발판이 걷히면 바다 쪽으로 돌아선다.
  const inbound = t < 27;
  const travel = clamp(inbound ? (5 - t) / 5 : (t - 27) / 9);
  const x = berth + Math.round((right - shore + 12 - berth) * travel ** 2);
  return { x, inbound, speed: travel, link: Math.min(ease(t - 5), ease(27 - t)) };
}

export function drawPort(
  ctx: CanvasRenderingContext2D,
  sheet: Sheet,
  land: EuropeLand,
  era: string,
  points: number,
  now: number,
  t: number,
  dark: number,
  closed: boolean,
  ship: Point & { width: number; inbound: boolean },
  link: number,
  dispatch: boolean,
  resting: boolean,
) {
  const age = theme.eras.findIndex((e) => e.id === era);
  const tier = age > 0 && points < upgrades[age] ? age - 1 : age;
  const camp = tier === 0,
    wood = tier < 2,
    steam = tier === 4,
    industrial = tier >= 5,
    auto = tier === 6;
  const width = industrial ? 10 : 7;
  const night = dark > 0.55;
  const iron = night ? "#1c233c" : "#384354",
    gold = night ? "#c18a3d" : "#ffb735";
  const glow = auto ? "#68ffff" : "#ffed93";
  const beam = auto ? "#94cfe2" : steam ? "#379084" : industrial ? gold : "#995128";
  const lift = tier >= 3;
  ctx.save();
  ctx.translate(land.shore, 0);
  const r = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const line = (x: number, y: number, b: number, d: number, color: string) => {
    const count = Math.max(1, Math.ceil(Math.max(Math.abs(b - x), Math.abs(d - y))));
    for (let i = 0; i <= count; i++) r(mix(x, b, i / count), mix(y, d, i / count), 1, 1, color);
  };
  const light = (x: number, y: number) => {
    if (night) r(x - 2, y - 2, 6, 6, auto ? "#48ffff33" : "#ffc54b42");
    r(x, y, 2, 2, glow);
  };
  const person = (id: number, x: number, y: number, walk: boolean, flip = false) => {
    r(x - 2, y, 6, 1, "#25253c77");
    sheet.draw(ctx, "man/" + era + "/" + id, walk && !resting ? Math.floor(now / 140) : 0, x - 2, y - GY, flip);
    if (industrial) {
      r(x - 2, y - 10, 5, 2, gold);
      r(x - 3, y - 9, 7, 1, glow);
    }
  };
  const cargo = (p: Point, incoming: boolean) => {
    const x = p.x - Math.floor(width / 2),
      y = p.y - 6;
    const side = incoming ? "#206079" : "#933e2c",
      face = incoming ? "#38a7aa" : "#df6631",
      top = incoming ? "#91ece1" : "#ffbc62";
    r(x, y, width, 6, "#382536");
    r(x + 1, y + 1, width - 2, 4, face);
    r(x + 1, y - 1, width, 2, top);
    r(x + width - 1, y, width > 7 ? 2 : 1, 5, side);
    if (industrial) for (let i = 2; i < width - 1; i += 2) r(x + i, y + 1, 1, 4, side);
    else {
      line(x + 1, y + 1, x + width - 2, y + 4, "#ffdb8b");
      line(x + 1, y + 4, x + width - 2, y + 1, "#7d543c");
    }
  };

  // 부두 상판, 말뚝, 계선주와 방충재.
  const edge = camp ? Math.round(12 + 34 * clamp((points - 4) / 5)) : 46;
  const boards = wood ? (night ? "#855643" : "#cf9458") : night ? "#59617c" : "#a6a5a2";
  for (let x = 4; x <= edge; x += 10) {
    r(x, floor, 4, 9, "#452f37");
    r(x + 1, floor, 1, 8, wood ? "#946341" : "#808895");
    r(x - 2, floor + 8, 8, 1, "#7cd3ed");
  }
  for (let i = 0; i < 7; i++) r(-21 + i, floor + 2 - i, edge + 19, 1, boards);
  for (let u = -18; u < edge - 5; u += wood ? 4 : 9) line(u, floor + 2, u + 6, floor - 4, wood ? "#774832" : "#66637a");
  r(-20, floor + 3, edge + 18, 4, wood ? "#73402c" : iron);
  r(-20, floor + 3, edge + 18, 1, wood ? "#f9c879" : "#cad0d7");
  if (industrial) for (let u = -17; u < edge - 6; u += 6) line(u, floor + 6, u + 3, floor + 3, auto ? glow : gold);
  for (const u of [5, edge - 4]) {
    r(u, floor - 4, 3, 6, iron);
    r(u - 1, floor - 4, 5, 2, wood ? "#efb676" : gold);
    if (!wood) {
      r(u - 1, floor + 4, 5, 5, "#192037");
      r(u, floor + 5, 3, 2, "#565973");
    }
  }
  if (edge < 46) {
    ctx.restore();
    return;
  }
  // 창고의 지붕, 옆벽과 미닫이문. 초기에는 야적장만 둔다.
  if (!camp) {
    const wall = steam ? "#a84f39" : industrial ? "#728ca0" : wood ? "#bf7a42" : "#a87959";
    const roof = auto ? "#357ba7" : industrial ? "#305278" : wood ? "#ad532c" : "#9c3f3e";
    r(-27, floor - 17, 21, 15, wall);
    for (let j = 0; j < 6; j++) r(-6 + j, floor - 17 - j, 1, 15, iron);
    for (let j = 0; j < 8; j++) r(-29 + j, floor - 17 - j, 24, 1, j % 3 ? roof : industrial ? "#527899" : "#e98249");
    r(-22, floor - 25, 24, 1, auto ? glow : night ? "#9e8872" : "#f8cc94");
    r(-22, floor - 13, 12, 12, iron);
    const open = closed ? 0 : Math.min(ease(t - 3.5), ease((36 - t) * 2));
    for (let j = 0; j < 5 - Math.round(open * 4); j++) r(-21, floor - 13 + j * 2, 10, 1, night ? "#644e4d" : "#ad906e");
    if (open > 0.8) {
      r(-21, floor - 9, 9, 7, night ? "#f09a41" : "#553a38");
      r(-21, floor - 5, 4, 3, "#e2a154");
      r(-16, floor - 6, 4, 4, "#a56a34");
    }
    for (const u of [-25, -9]) light(u, floor - 14);
    if (tier >= 2) {
      r(0, floor - 25, 1, 20, iron);
      for (let j = 0; j < 11; j++)
        r(1 + j, floor - 25 + Math.round(Math.sin(j / 2 + now / 370)), 1, j < 6 ? 5 : 3, auto ? "#55ecfd" : "#e74941");
    }
  }
  if (!camp) {
    r(40, floor - 18, 2, 16, iron);
    r(38, floor - 19, 6, 2, beam);
    light(40, floor - 17);
  }
  // 왕도는 도르래와 목재 트러스, 산업 시대부터는 레일과 운전실이 있는 크레인.
  const rail = auto ? 12 : steam ? 18 : industrial ? 15 : 23;
  const reach = steam ? 85 : industrial ? 105 : 81;
  if (era === "capital" && !lift && points >= 415) {
    const height = Math.round(((floor - rail) * (points - 415)) / 70);
    for (const x of [15, 32]) {
      r(x, floor - height, 4, height, iron);
      r(x, floor - height, 2, height, beam);
    }
    for (let j = 10; j <= height; j += 10) line(17, floor - j, 32, floor - j + 9, beam);
  }
  if (lift) {
    const steel = auto ? "#425586" : industrial ? "#945327" : "#60342b";
    for (const x of [15, 32]) {
      r(x, rail, 4, floor - rail - 4, steel);
      r(x, rail, 2, floor - rail - 4, beam);
      r(x - 2, floor - 7, 8, 4, iron);
    }
    for (let y = rail + 4; y < floor - 14; y += 10) {
      line(17, y, 32, y + 9, steel);
      line(32, y, 17, y + 9, beam);
    }
    line(16, rail - 10, reach - 2, rail, iron);
    line(16, rail - 10, -8, rail, iron);
    r(15, rail - 10, 3, 11, beam);
    light(15, rail - 11);
    r(-9, rail, reach + 9, 5, iron);
    for (let i = -8; i < reach - 6; i += 7) {
      line(i, rail + 4, i + 3, rail, beam);
      line(i + 3, rail, i + 6, rail + 4, beam);
    }
    r(-10, rail, reach + 11, 1, auto ? glow : gold);
    r(-10, rail + 5, reach + 11, 1, beam);
    r(-8, rail + 6, 14, 6, steel);
    r(30, rail + 7, 11, 11, iron);
    r(31, rail + 8, 9, 6, night ? glow : "#93cfe1");
    r(35, rail + 8, 1, 6, iron);
    r(30, rail + 15, 11, 2, beam);
    if (steam) {
      // 권양기의 플라이휠과 석탄 더미
      r(-8, rail - 7, 12, 7, iron);
      r(-6, rail - 13, 4, 7, iron);
      r(-7, rail - 13, 6, 2, gold);
      for (let j = 0; j < 5; j++) r(-13 + j, floor - 4 - j, 12 - 2 * j, 1, j % 2 ? iron : "#241f30");
      for (let j = 0; j < 24; j++) {
        const a = (j * Math.PI) / 12;
        r(23 + 6 * Math.cos(a), rail + 14 + 6 * Math.sin(a), 2, 2, gold);
        if (j % 6 === 0)
          line(24, rail + 15, Math.round(24 + 6 * Math.cos(a + t * 2)), Math.round(rail + 15 + 6 * Math.sin(a + t * 2)), gold);
      }
    }
    light(reach - 2, rail + 1);
  }
  const wagons =
    points >= railStart && land.standing.some((s) => s.piece.name === "tunnel" && s.up === 1 && !s.ruined)
      ? freight(ctx, sheet, RAIL, GY, land.shore, era, points, t, dark, closed || !dispatch, resting)
      : null;
  if (closed) {
    ctx.restore();
    return;
  }

  const deck = ship.y - (age === 0 ? 4 : age === 1 ? 7 : era === "modern" ? 21 : era === "future" ? 13 : 10);
  const rampY = ship.y - (age === 0 ? 4 : age === 1 ? 7 : 10);
  if (link > 0) {
    const to = mix(43, ship.x + 10, link);
    for (let i = 0; i < 4; i++) line(43, floor + i, to, mix(floor, rampY, link) + i, i === 0 ? gold : i === 3 ? iron : boards);
    line(42, floor - 4, to, mix(floor - 4, rampY - 4, link), "#ead09b");
    line(43, floor - 2, ship.x + 4, ship.y - 3, iron);
  }

  // 한 번에 두 묶음을 내리고 두 묶음을 싣는다. 운송 중엔 출발지와 도착지 양쪽에서 뺀다.
  const slots = [-5, 7, 20, 32];
  const vessel = (i: number) => {
    const slot = (era === "modern" ? 33 : era === "future" ? 9 : age === 0 ? 6 : 8) + i * (industrial ? 11 : 8);
    return { x: ship.x + (ship.inbound ? ship.width - slot : slot), y: deck };
  };
  const legs = [27, 29, 31, 33.5];
  let from: Point, to: Point, p: number, imported: boolean;
  let start = { x: lift ? 26 : 13, y: floor };
  if (wagons) {
    const move = exchange(t);
    const location = (at: "ship" | "quay" | "wagon", i: number) =>
      at === "ship" ? vessel(i) : at === "wagon" ? wagons[i] : { x: slots[2 + i], y: floor };
    from = location(move.from, move.slot);
    to = location(move.to, move.slot);
    if (move.previous) start = location(move.previous, 1 - move.slot);
    p = move.phase;
    imported = move.from !== "wagon";
    for (const load of move.loads) {
      if (load.at === "hook") continue;
      const at = location(load.at, load.slot);
      if (load.at !== "wagon") {
        cargo(at, load.imported);
        continue;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(RAIL.mouth - land.shore, 0, land.shore, GY + 24);
      ctx.clip();
      cargo(at, load.imported);
      ctx.restore();
    }
  } else {
    const route = (n: number) => {
      const dock = { x: slots[n], y: floor },
        boat = vessel(n % 2);
      return n < 2 ? [boat, dock] : [dock, boat];
    };
    const job = clamp((t - 6) / 5, 0, 4);
    const index = Math.min(3, Math.floor(job));
    p = job - index;
    [from, to] = route(index);
    if (index) start = route(index - 1)[1];
    imported = index < 2;
    for (let i = 0; i < 4; i++) {
      const [a, b] = route(i);
      if (job - i < pick) cargo(a, i < 2);
      if (job - i >= drop && (i >= 2 || t < legs[i] + 0.7)) cargo(b, i < 2);
      if (i >= 2 && t >= legs[i] + 1.75) cargo(a, false);
    }
  }
  const carrying = p >= pick && p < drop;
  const u = clamp((p - pick) / (drop - pick));
  const moving = lerp(from, to, ease(u));
  const at = p < pick ? lerp(start, from, ease(p / pick)) : moving;
  const before = ease((t - 5) / 1);
  const after = ease((t - 25) / 2);
  const workerX = mix(mix(13, at.x, before), 13, after);
  if (lift) {
    const top = rail + 19;
    const trolley = p < pick ? mix(start.x, from.x, ease(p / 0.14)) : mix(from.x, to.x, ease((u - 0.24) / 0.52));
    const hookX = mix(mix(26, trolley, before), 26, ease(t - (wagons ? 23.8 : 25.8)));
    const hookY =
      p < pick
        ? mix(top, from.y, ease((p - 0.14) / 0.08))
        : p >= drop
          ? mix(to.y, top, ease((p - drop) / 0.16))
          : mix(from.y, top, ease(u / 0.24)) + (to.y - top) * ease((u - 0.76) / 0.24);
    const hook = { x: hookX, y: hookY };
    r(hook.x - 5, rail + 3, 11, 5, iron);
    r(hook.x - 4, rail + 4, 9, 2, beam);
    for (const dx of [-3, 3]) r(hook.x + dx, rail + 8, 1, Math.round(hook.y) - rail - 14, auto ? glow : iron);
    r(hook.x - 5, hook.y - 9, 11, 2, beam);
    r(hook.x - 4, hook.y - 7, 9, 1, iron);
    if (carrying) cargo(hook, imported);
    person(1, wagons ? 37 + Math.round(Math.sin(t * 1.5) * 3) : 11 + Math.round(Math.sin(t * 1.5) * 7), floor + 2, true);
  } else {
    const foot = mix(floor, rampY, clamp((workerX - 43) / 17));
    const back = p < pick ? start.x > from.x : from.x > to.x;
    person(0, workerX, foot, link === 1, back);
    if (carrying) {
      const raised = Math.min(ease(u * 6), ease((1 - u) * 6));
      cargo({ x: workerX + (back ? -3 : 3) * raised, y: mix(moving.y, foot - 8, raised) }, imported);
    }
  }
  // 창고와 부두를 오가는 인부가 출항 뒤 수입품을 정리하고 다음 화물을 준비한다.
  let runner = -17 + 8 * (1 + Math.sin(t * 1.7));
  let back = Math.cos(t * 1.7) < 0,
    load = -1;
  if (!wagons && t >= 26) {
    runner = -17;
    for (let i = 0; i < 4; i++) {
      const a = t - legs[i],
        incoming = i < 2;
      const pickup = incoming ? 0.7 : 0.15,
        place = incoming ? 1.85 : 1.75;
      if (a < 0 || a >= (incoming ? 2 : 2.5)) continue;
      const path = incoming
        ? ease(a / pickup) - ease((a - pickup) / (place - pickup))
        : ease((a - pickup) / (place - pickup)) - ease((a - place) / 0.75);
      runner = mix(-17, slots[i] - (industrial ? 6 : 0), path);
      back = a >= (incoming ? pickup : place);
      if (a >= pickup && a < place) load = i;
    }
  }
  if (wagons && t >= 7.5 && t < depart + 1.5) {
    ctx.restore();
    return;
  }
  if (industrial) {
    // 축전식 운반차의 포크를 짐 아래로 넣는다.
    r(runner - 7, floor - 2, 11, 5, iron);
    r(runner - 6, floor - 3, 8, 4, beam);
    r(runner + 2, floor - 9, 2, 10, iron);
    r(runner + 3, floor, 6, 1, beam);
    for (const dx of [-5, 1]) r(runner + dx, floor + 2, 3, 3, "#1c2232");
    if (auto) light(runner - 4, floor - 4);
    else person(2, runner - 3, floor - 2, false, false);
  } else person(2, runner, floor + 2, true, back);
  if (load >= 0) cargo({ x: runner + (industrial ? 6 : back ? -3 : 3), y: floor - (industrial ? 0 : 7) }, load < 2);
  ctx.restore();
}
