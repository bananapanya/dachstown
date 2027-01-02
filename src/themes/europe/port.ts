import { clamp, GY, type Sheet } from "../../art";
import { blue, copper, ice, slate, thatch, tile } from "./style";
import { season } from "../../season";
import { theme } from "../../theme";
import { inside, type Probe } from "../../inspection";
import { t as say } from "../../tongue";
import { stamp, trades } from "./trade";
import { bench, workshop } from "./workshop";
import { RAIL, type EuropeLand } from "./land";
import { freight, railStart, exchange, pickup as pick, release as drop, depart } from "./freight";

const ease = (v: number) => {
  const p = clamp(v);
  return p * p * (3 - 2 * p);
};
const mix = (a: number, b: number, p: number) => a + (b - a) * p;
type Point = { x: number; y: number };
const lerp = (a: Point, b: Point, p: number) => ({ x: mix(a.x, b.x, p), y: mix(a.y, b.y, p) });

// 건물과 같은 지붕 색을 캔버스용 문자열로 한 번만 만든다.
const roofs = [thatch, thatch, tile, blue, slate, ice, copper].map((ramp) => ramp.map((c) => "rgb(" + c.join(",") + ")"));

// 부두 좌표계. 물가가 x=0, 앞쪽 접안면이 x=46이다.
const floor = GY + 15;
const berth = 52;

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
  probe?: Probe,
) {
  const age = theme.eras.findIndex((e) => e.id === era);
  const { tier, lift } = land.port;
  const camp = tier === 0,
    wood = tier < 2,
    steam = tier === 4,
    industrial = tier >= 5,
    auto = tier === 6;
  const trade = trades[tier];
  const night = dark > 0.55;
  const iron = night ? "#1c233c" : "#344460",
    gold = night ? "#c18a3d" : "#ffb735";
  const glow = auto ? "#68ffff" : "#ffed93";
  const beam = auto
    ? night
      ? "#507199"
      : "#adcedd"
    : steam
      ? night
        ? "#285462"
        : "#449a91"
      : industrial
        ? gold
        : night
          ? "#553743"
          : "#774137";
  const timber = night ? "#39293e" : "#774137",
    plank = night ? "#805046" : "#b97449";
  const trim = night ? "#938890" : "#ffe6bb";
  ctx.save();
  ctx.translate(land.shore, 0);
  const r = (x: number, y: number, w: number, h: number, c: string) => {
    x = Math.round(x);
    y = Math.round(y);
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
    if (probe?.hint && inside(probe, land.shore + x, y, w, h)) probe.hint = undefined;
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
  const ageName = () => say(theme.eras[tier].name, theme.eras[tier].en);
  const cargo = (p: Point, incoming: boolean, clipped = false) => {
    const goods = incoming ? trade.incoming : trade.outgoing;
    const sprite = stamp(goods, night);
    const x = Math.round(p.x) - (sprite.width >> 1), y = Math.round(p.y) - sprite.height;
    ctx.drawImage(sprite, x, y);
    if (inside(probe, land.shore + x - 1, y - 1, sprite.width + 2, sprite.height + 2) && (!clipped || probe.x >= RAIL.mouth)) {
      probe.hint = {
        title: say(...goods.name),
        detail: ageName() + " · " + (incoming ? say("수입품", "Import") : say("수출품", "Export")),
        sample: stamp(goods, false),
      };
    }
  };

  // 부두 상판, 말뚝, 계선주와 방충재.
  const edge = camp ? Math.round(12 + 34 * clamp((points - 4) / 5)) : 46;
  const boards = wood ? (night ? "#855643" : "#cf9458") : night ? "#59617c" : "#a6a5a2";
  for (let x = 4; x <= edge; x += 10) {
    r(x, floor, 4, 9, "#452f37");
    r(x + 1, floor, 1, 8, wood ? "#946341" : "#808895");
    r(x - 2, floor + 8, 8, 1, night ? "#44668a" : "#89c9dc");
  }
  for (let i = 0; i < 7; i++) r(-21 + i, floor + 2 - i, edge + 19, 1, boards);
  if (camp) {
    for (let u = -20; u < edge - 2; u += 4) {
      const start = floor + 2 + (u % 3);
      for (let j = 0; j < 3; j++) line(u + j, start, u + j + 4, floor - 4, j === 0 ? timber : j === 1 ? trim : plank);
    }
  } else
    for (let u = -18; u < edge - 5; u += wood ? 4 : 9) line(u, floor + 2, u + 6, floor - 4, wood ? timber : night ? "#343553" : "#88899b");
  r(-20, floor + 3, edge + 18, 4, wood ? timber : iron);
  r(-20, floor + 3, edge + 18, 1, wood ? trim : night ? "#677694" : "#cad0d7");
  if (industrial) for (let u = -17; u < edge - 6; u += 6) line(u, floor + 6, u + 3, floor + 3, auto ? glow : gold);
  for (const u of [5, edge - 4]) {
    r(u, floor - 4, 3, 6, iron);
    r(u - 1, floor - 4, 5, 2, lift ? gold : "#efb676");
    if (lift) {
      r(u - 1, floor + 4, 5, 5, "#192037");
      r(u, floor + 5, 3, 2, "#565973");
    }
  }
  if (edge < 46) {
    ctx.restore();
    return;
  }
  workshop(r, floor, tier, closed ? 0 : t, night);
  if (inside(probe, land.shore + bench.x, floor - bench.height, bench.width, bench.height)) {
    probe.hint = {
      title: ageName() + " · " + say(...trade.shop),
      detail: say("수입 ", "Import · ") + say(...trade.incoming.name) + "  /  " + say("수출 ", "Export · ") + say(...trade.outgoing.name),
      sample: stamp(trade.outgoing, false),
    };
  }
  // 창고는 마을과 같은 2:1 옆벽을 갖는다. 판문은 양옆으로, 철제 셔터는 위로 열린다.
  if (!camp) {
    const historic = tier < 4;
    const wall = night ? (historic ? "#776073" : "#495171") : steam ? "#b45d42" : industrial ? "#adcedd" : wood ? "#f4d693" : "#ffe6bb";
    const [, shade, face, shine] = roofs[tier];
    const roof = night ? "#383756" : face;
    const seam = night ? "#252644" : shade;
    const ridge = season === "winter" ? (night ? "#92aac5" : "#e8f5fa") : night ? trim : shine;
    r(-28, floor - 18, 22, 17, iron);
    r(-27, floor - 17, 20, 15, wall);
    for (let j = 0; j < 6; j++) r(-7 + j, floor - 17 - ((j + 1) >> 1), 1, 15, iron);
    for (let j = 0; j < 8; j++) {
      const cut = industrial ? 0 : Math.floor(j / 2);
      const a = -29 + cut + (j >> 2),
        b = -6 - cut + (j >> 2);
      r(a, floor - 17 - j, b - a + 1, 1, j === 0 ? iron : j % 3 ? roof : seam);
      r(a, floor - 17 - j, 1, 1, ridge);
      const end = j <= 3 ? -6 + j * 2 : -Math.round(((j - 3) * (6 + cut)) / 4);
      if (end > b) r(b + 1, floor - 17 - j, end - b, 1, j <= 3 ? iron : seam);
      if (j === 7 || (j === 1 && season === "winter")) r(a, floor - 17 - j, b - a + 1, 1, auto ? glow : ridge);
      else if (j > 1 && !industrial) for (let i = a + 4 + (j % 2); i < b; i += 7) r(i, floor - 17 - j, 1, 1, j % 3 ? trim : roof);
    }
    for (const u of [-27, -9]) r(u, floor - 16, 2, 14, historic ? timber : iron);
    r(-23, floor - 14, 13, 13, iron);
    const open = closed ? 0 : Math.min(ease(t - 3.5), ease((36 - t) * 2));
    if (historic) {
      for (const sign of [-1, 1]) {
        const x = -17 + (sign < 0 ? -5 : 0) + sign * Math.round(5 * open);
        r(x, floor - 13, 5, 12, timber);
        for (const dx of [0, 2]) r(x + dx, floor - 12, 1, 10, plank);
        line(x, floor - 12, x + 4, floor - 3, trim);
        for (const dy of [-11, -4]) r(x, floor + dy, 5, 1, iron);
      }
      if (!wood)
        for (let j = 0; j < 6; j++) {
          r(-24 + j, floor - 17 - j, 15 - 2 * j, 1, wall);
          r(-24 + j, floor - 17 - j, 1, 1, timber);
          r(-10 - j, floor - 17 - j, 1, 1, timber);
        }
      r(-20, floor - 18, 6, 4, timber);
      r(-19, floor - 17, 4, 2, night ? glow : "#89c9dc");
      r(-17, floor - 17, 1, 2, timber);
    } else {
      for (let j = 0; j < 6 - Math.round(open * 5); j++) r(-22, floor - 13 + j * 2, 11, 1, night ? "#606585" : "#adcedd");
      for (let i = 0; i < 4; i++) r(-26 + i * 5, floor - 16, 4, 2, night ? glow : "#517491");
    }
    if (open > 0.8) {
      r(-21, floor - 9, 9, 7, night ? "#f09a41" : "#553a38");
      r(-21, floor - 5, 4, 3, "#e2a154");
      r(-16, floor - 6, 4, 4, "#a56a34");
    }
    for (const u of [-25, -9]) light(u, floor - 14);
    if (tier >= 2) {
      r(0, floor - 25, 1, 20, iron);
      for (let j = 0; j < 11; j++)
        r((closed ? -1 : 1) * (1 + j), floor - 25 + Math.round(Math.sin(j / 2 + now / (closed ? 90 : 370))), 1, j < 6 ? 5 : 3, auto ? "#55ecfd" : "#e74941");
    }
  }
  if (!camp) {
    r(40, floor - 18, 2, 16, iron);
    r(38, floor - 19, 6, 2, beam);
    light(40, floor - 17);
  }
  // 왕도의 세관은 돛천 차양 아래에서 짐을 검수한다. 부두 앞쪽은 인부가 오가도록 비운다.
  if (tier === 3) {
    const canvas = night ? "#a68a78" : "#fff1c1";
    const stripe = night ? "#653746" : "#b73939";
    for (const x of [12, 33]) {
      r(x, floor - 19, 2, 17, "#623a2b");
      r(x, floor - 19, 1, 17, "#bd7947");
      line(x + 1, floor - 12, x === 12 ? 18 : 29, floor - 17, "#67362d");
    }
    r(10, floor - 18, 27, 2, "#653127");
    for (let i = 0; i < 7; i++) {
      const cloth = i % 2 ? canvas : stripe;
      for (let j = 0; j < 7; j++) r(12 + 4 * i - Math.floor(j / 2), floor - 24 + j, 4, 1, cloth);
      r(9 + 4 * i, floor - 17, 4, 1, cloth);
      r(10 + 4 * i, floor - 16, 2, 1, cloth);
    }
    r(12, floor - 25, 28, 1, canvas);
    light(14, floor - 15);
    light(31, floor - 15);
  }
  // 화물 철도가 개통되면 증기 권양기를 가동한다.
  const rail = auto ? 12 : steam ? 18 : 15;
  const reach = steam && era === "industrial" ? 85 : 105;
  if (lift) {
    const steel = auto ? "#425586" : industrial ? "#945327" : "#60342b";
    for (const x of [15, 32]) {
      r(x, rail, 4, floor - rail - 4, steel);
      r(x, rail, 2, floor - rail - 4, beam);
      r(x - 2, floor - 7, 8, 4, iron);
    }
    if (auto) {
      for (const x of [16, 33]) {
        r(x, rail + 4, 1, floor - rail - 15, glow);
        for (let y = rail + 10; y < floor - 14; y += 9) r(x - 1, y, 4, 2, steel);
      }
    } else
      for (let y = rail + 4; y < floor - 14; y += 10) {
        line(17, y, 32, y + 9, steel);
        line(32, y, 17, y + 9, beam);
      }
    if (!auto) {
      line(16, rail - 10, reach - 2, rail, iron);
      line(16, rail - 10, -8, rail, iron);
      r(15, rail - 10, 3, 11, beam);
      light(15, rail - 11);
    } else {
      r(12, rail - 4, 27, 4, steel);
      r(15, rail - 6, 21, 3, beam);
      r(17, rail - 5, 17, 1, glow);
    }
    r(-9, rail, reach + 9, 5, iron);
    if (auto) {
      r(-8, rail + 1, reach + 6, 2, beam);
      for (let i = 1; i < reach - 4; i += 12) r(i, rail + 4, 5, 1, glow);
    } else
      for (let i = -8; i < reach - 6; i += 7) {
        line(i, rail + 4, i + 3, rail, beam);
        line(i + 3, rail, i + 6, rail + 4, beam);
      }
    r(-10, rail, reach + 11, 1, auto ? glow : gold);
    r(-10, rail + 5, reach + 11, 1, beam);
    r(-8, rail + 6, 14, 6, steel);
    if (auto) {
      r(32, rail + 6, 10, 4, steel);
      light(37, rail + 9);
    } else {
      r(30, rail + 7, 11, 11, iron);
      r(31, rail + 8, 9, 6, night ? glow : "#93cfe1");
      r(35, rail + 8, 1, 6, iron);
      r(30, rail + 15, 11, 2, beam);
    }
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
    age >= 4 && points >= railStart && land.standing.some((s) => s.piece.name === "tunnel" && s.up === 1 && !s.ruined)
      ? freight(ctx, sheet, RAIL, GY, land.shore, era, points, t, dark, closed || !dispatch, resting, probe)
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
    // 인양기의 레일 끝을 넘지 않도록 외륜선과 여객선은 부두 쪽 갑판을 쓴다.
    const first = era === "modern" ? 33 : era === "future" || era === "industrial" ? ship.width - 24 : age === 0 ? 6 : 8;
    const slot = first + i * (industrial ? 11 : 8);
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
      cargo(at, load.imported, true);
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
    const jaw = Math.round(hook.y) - (imported ? trade.incoming : trade.outgoing).pixels.length - 1;
    r(hook.x - 5, rail + 3, 11, 5, iron);
    r(hook.x - 4, rail + 4, 9, 2, beam);
    for (const dx of [-3, 3]) r(hook.x + dx, rail + 8, 1, jaw - rail - 8, auto ? glow : iron);
    r(hook.x - 5, jaw - 2, 11, 2, beam);
    r(hook.x - 4, jaw, 9, 1, iron);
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
