// 144 × 120 cells, feet at the bottom. A standing adventurer is 88 pixels tall.
export const rows = { mage: 0, dwarf: 1, archer: 2, hero: 3, thief: 4, cleric: 5 };
export type Actor = keyof typeof rows;
export type Action = "idle" | "walk" | "run" | "jump" | "attack" | "skill";
export const duration = { jump: 0.7, attack: 0.62, skill: 1.24 };

export function pose(action: Action, seconds: number) {
  let frame = 12;
  let lift = 0;
  let reach = 0;
  let stretch = 1;
  switch (action) {
    case "walk":
    case "run": {
      const run = action === "run";
      const step = seconds * (run ? 13 : 8);
      frame = (run ? 4 : 0) + Math.floor(step) % 4;
      const contact = Math.sin(Math.PI * (step + 0.5) / 2);
      lift = run ? 0.08 * Math.max(0, Math.cos(Math.PI * (step - 0.5))) : 0;
      stretch += 0.018 * (1 - 2 * contact ** 2);
      break;
    }
    case "jump": {
      const t = Math.min(1, Math.max(0, (seconds - 0.06) / 0.53));
      lift = 1.95 * t * (1 - t);
      frame = t === 0 || t === 1 ? 15 : t < 0.72 ? 14 : 6;
      break;
    }
    case "attack":
      frame = seconds < 0.09 ? 8 : seconds < 0.24 ? 9 : seconds < 0.39 ? 10 : seconds < 0.52 ? 11 : 8;
      reach = [0, -0.06, 0.22, 0.13][frame - 8];
      break;
    case "skill":
      frame = seconds < 0.15 ? 15 : seconds < 0.92 ? 13 : seconds < 1.12 ? 10 : 8;
      lift = 0.1 * Math.sin(Math.PI * Math.min(1, Math.max(0, (seconds - 0.15) / 0.77)));
      break;
    case "idle":
      stretch += Math.sin(seconds * 2.7) * 0.014;
  }
  return { frame, lift, reach, stretch };
}

export function cell(
  ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, row: number, frame: number,
  x: number, ground: number, size: number, facing: number, stretch = 1,
) {
  const half = Math.round(size * 72 / 88);
  const height = Math.round(size * stretch * 120 / 88);
  ctx.save();
  ctx.translate(Math.round(x), Math.round(ground));
  ctx.scale(facing, 1);
  ctx.drawImage(sheet, frame * 144, row * 120, 144, 120, -half, -height, 2 * half, height);
  ctx.restore();
}

const colors = {
  mage: "#6fffee", dwarf: "#ffac50", archer: "#86ffb5",
  hero: "#8fcaff", thief: "#ff859e", cleric: "#ffdf73",
};

// Draw in facing-relative coordinates. Effects are visual only.
function effect(ctx: CanvasRenderingContext2D, actor: Actor, skill: boolean, t: number, size: number) {
  const color = colors[actor];
  function dot(x: number, y: number, r = 1, ink = color) {
    ctx.fillStyle = ink;
    const d = Math.max(1, Math.round(size * r / 44));
    ctx.fillRect(Math.round(x * size - d / 2), Math.round(y * size - d / 2), d, d);
  }
  if (skill) {
    const charge = Math.min(1, t / 0.92);
    ctx.globalAlpha *= Math.min(1, t * 5, (duration.skill - t) * 5);
    for (let i = 0; i < 48; i++) {
      const a = i * Math.PI / 24 + t * 3;
      const r = 0.25 + 0.34 * charge;
      dot(Math.cos(a) * r, Math.sin(a) * r * 0.2 - 0.03, i % 6 ? 1 : 2, i % 6 ? color : "#fffce2");
    }
    for (let i = 0; i < 9; i++) {
      const p = (t + i / 9) % 1;
      const x = Math.cos(i * 4 + t * 2) * 0.48;
      dot(x, -p * 1.25, 1.7);
      dot(x, -p * 1.25, 0.8, "#fff");
    }
    if (actor === "cleric") {
      for (let i = -5; i <= 5; i++) {
        dot(0, -1.34 + i * 0.024, 1.5);
        if (Math.abs(i) < 4) dot(i * 0.024, -1.37, 1.5, "#fff7c4");
      }
      return;
    }
  }
  const p = (t - (skill ? 0.9 : 0.24)) / 0.32;
  if (p < 0 || p > 1) return;
  ctx.globalAlpha *= Math.min(1, (1 - p) * 4);
  if (actor === "dwarf" && skill) {
    for (let i = 0; i < 16; i++)
      dot(0.5 + p * i / 16, -Math.sin(p * Math.PI) * (i % 5) * 0.07, 2.5);
  } else if (actor === "mage" || actor === "archer" || actor === "cleric") {
    const spread = skill ? (actor === "archer" ? 2 : 1) : 0;
    for (let n = -spread; n <= spread; n++) {
      const x = 0.5 + p * 1.15;
      const y = -0.56 + n * p * 0.19;
      for (let i = 0; i < 12; i++) dot(x - i * 0.024, y, 1.6 - i * 0.09);
      dot(x, y, actor === "archer" ? 2 : 4);
      dot(x, y, 1.8, "#fff");
    }
  } else {
    const cuts = skill && actor === "thief" ? 3 : 1;
    for (let n = 0; n < cuts; n++) {
      for (let i = 0; i < 21; i++) {
        const a = (p - 0.5) * 2.5 - i * 0.04;
        const r = skill ? 0.99 : 0.72;
        const x = r * Math.cos(a) + n * 0.12;
        const y = -0.49 + Math.sin(a) * 0.53 + n * 0.1;
        dot(x, y, 3 - i / 9);
        dot(x, y, 1, "#fff");
      }
    }
  }
}

export function animate(
  ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, actor: Actor,
  action: Action, time: number, x: number, foot: number, size: number, facing: number,
) {
  const { frame, lift, reach, stretch } = pose(action, time);
  if (lift > 0) {
    const radius = Math.round(size * (0.26 - lift * 0.2));
    ctx.fillStyle = "#40376455";
    ctx.fillRect(Math.round(x) - radius, foot - 2, radius * 2, 3);
  }
  cell(ctx, sheet, rows[actor], frame, x + facing * size * reach, foot - lift * size, size, facing, stretch);
  if (action === "attack" || action === "skill") {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot));
    ctx.scale(facing, 1);
    effect(ctx, actor, action === "skill", time, size);
    ctx.restore();
  }
  return lift * size;
}

// A short practice routine between rests. Return to the same session anchor.
export function practice(seconds: number) {
  const t = seconds % 20;
  let action: Action = "idle", time = t, offset = 0;
  if (t < 1.5) {
    action = "walk";
    offset = t * 0.95;
  } else if (t < 10) {
    offset = 1.425;
    if (t < 1.5 + duration.jump) { action = "jump"; time = t - 1.5; }
    else if (t >= 4 && t < 4 + duration.attack) { action = "attack"; time = t - 4; }
    else if (t >= 7 && t < 7 + duration.skill) { action = "skill"; time = t - 7; }
  } else if (t < 11.5) {
    action = "walk";
    time = t - 10;
    offset = (11.5 - t) * 0.95;
  }
  return { action, time, offset, facing: t < 10 ? 1 : -1 };
}

// Coordinates in panoramas, independent of the current strip height.
export function cameraStart(previous: number, player: number, visible: number, total: number) {
  const next = Math.max(player - visible * 0.78, Math.min(previous, player - visible * 0.22));
  return Math.max(0, Math.min(total - visible, next));
}

// Positions and speeds are in route units. Lanes and leashes are in adventurer heights.
export type Companion = {
  x: number;
  /** Place in the party, or -1 while off duty in town. */
  lane: number;
  /** Where an off-duty companion is heading or staying. */
  home: number;
  facing: number;
  gait: "idle" | "walk" | "run";
  stride: number;
  /** The leader's heading being followed, 0 while standing. */
  trailing: number;
  /** Sent to the lane's own spot. Otherwise the companion stays where the walk ended. */
  placed: boolean;
  /** Seconds standing still while the leader rests. */
  settled: number;
  /** Displayed practice offset. Kept when the routine is interrupted. */
  shift: number;
  /** Share of the practice walk that fits beside the neighbours. */
  room: number;
};
export type Trail = {
  leader: number;
  heading: number;
  pace: number;
  body: number;
  spacing: number;
  walk: number;
  run: number;
  min: number;
  max: number;
};

// Even lanes are west of the leader and odd lanes east, nearest first.
export function laneOffset(lane: number, spacing: number) {
  return (lane % 2 ? 1 : -1) * (1.25 + (lane >> 1) * spacing);
}

export function emptyLane(party: Iterable<Companion>, skip = 0) {
  const taken = new Set([...party].map(c => c.lane));
  for (let lane = 0; ; lane++) if (!taken.has(lane) && skip-- <= 0) return lane;
}

// A lane's spot beside the leader. Spots past the edge are skipped, so the lanes fill the other side.
export function post(lane: number, trail: Trail) {
  for (let k = 0; k < 99; k++) {
    const at = trail.leader + laneOffset(k, trail.spacing) * trail.body;
    if (at >= trail.min && at <= trail.max && lane-- <= 0) return at;
  }
  return trail.leader;
}

// Trail the leader on a leash. When the leader rests, stay where the walk ended.
export function follow(c: Companion, trail: Trail, dt: number, party: Iterable<Companion> = []) {
  const { leader, heading, body, walk } = trail;
  if (heading && c.shift) {
    c.x += c.shift;
    c.shift = 0;
  }
  const gap = leader - c.x;
  const leash = (1.25 + c.lane) * body;
  let goal = c.x;
  let pace = walk * 1.1;
  // A standing companion steps away from anyone settled or nearer the front of the line.
  const makeRoom = (out: number) => {
    for (const other of party) {
      // Nobody steps aside for a passer-by.
      if (other === c || !(other.placed || (other.lane < c.lane && other.gait === "idle"))) continue;
      const at = (other.placed ? post(other.lane, trail) : other.x) + other.shift;
      if (Math.abs(at - goal) < 0.9 * body) goal = at + out * body;
    }
  };
  if (heading) {
    c.placed = false;
    // The nearest falls in first. Companions ahead wait for the leader to pass.
    if (c.trailing !== heading && gap * heading > leash + (0.25 + 0.2 * c.lane) * body) c.trailing = heading;
    if (c.trailing === heading) {
      if (gap * heading > leash) goal = leader - heading * leash;
    // From far up the road, come to meet the leader.
    } else if (-gap * heading > leash + 6 * body) goal = leader + heading * (leash + 6 * body);
    else makeRoom(heading);
    // Step out briskly to close a gap, and keep up with a running leader.
    pace = Math.max(walk * (Math.abs(goal - c.x) > 1.5 * body ? 1.3 : 1.15), trail.pace * 1.1);
  } else {
    c.trailing = 0;
    if (c.placed) {
      goal = post(c.lane, trail);
      pace = walk * 0.85;
    } else {
      // Close up only when left well behind, and leave the leader room.
      if (Math.abs(gap) > leash + (c.gait === "idle" ? 2 : 0) * body) goal = leader - Math.sign(gap) * leash;
      else if (Math.abs(gap) < 1.1 * body) goal = leader - (Math.sign(gap) || 1) * 1.1 * body;
      // Step outward, or back inward at the edge of the view.
      const out = Math.sign(goal - leader) || -1;
      makeRoom(out);
      if (goal < trail.min || goal > trail.max) {
        goal = Math.max(trail.min, Math.min(trail.max, goal));
        makeRoom(-out);
      }
    }
    if (goal !== c.x && c.shift) {
      c.x += c.shift;
      c.shift = 0;
    }
  }
  // Run only when far behind, and keep running until nearly there. A stroll to a spot is never hurried.
  const far = !c.placed && Math.abs(goal - c.x) > (c.gait === "run" ? 2 : heading ? 6 : 10) * body;
  const moved = step(c, goal, (far ? trail.run * 1.1 : pace) * dt, walk, dt);
  if (!moved && gap) c.facing = Math.sign(gap);
  c.settled = !heading && !moved && goal === c.x ? c.settled + dt : 0;
}

function step(c: Companion, goal: number, reach: number, walk: number, dt: number) {
  const before = c.x;
  c.x = Math.abs(goal - c.x) <= reach ? goal : c.x + Math.sign(goal - c.x) * reach;
  const moved = c.x - before;
  const speed = dt > 0 ? Math.abs(moved) / dt : 0;
  const gait = speed > walk * 1.45 ? "run" : speed > walk * 0.2 ? "walk" : "idle";
  // Steps follow the speed so the feet do not slide.
  c.stride = gait === c.gait ? c.stride + dt * (gait === "walk" ? Math.min(1.3, speed / walk) : 1) : 0;
  c.gait = gait;
  if (moved) c.facing = Math.sign(moved);
  return moved;
}

// Off duty, walk back to town and stay around the usual place, beside any of the party resting there.
export function retire(c: Companion, trail: Trail, dt: number, party: Iterable<Companion> = []) {
  c.lane = -1;
  c.trailing = 0;
  c.placed = false;
  let goal = c.home;
  for (const other of party) {
    if (other.lane < 0 || !(other.placed || other.gait === "idle")) continue;
    const at = (other.placed ? post(other.lane, trail) : other.x) + other.shift;
    if (Math.abs(at - goal) < 0.9 * trail.body) goal = at + (Math.sign(goal - at) || 1) * trail.body;
  }
  if (goal !== c.x && c.shift) {
    c.x += c.shift;
    c.shift = 0;
  }
  const moved = step(c, goal, trail.walk * dt, trail.walk, dt);
  c.settled = moved ? 0 : c.settled + dt;
}

// Every so often a townsperson moves to another of five places around home, in adventurer heights.
export function haunt(slot: number, seconds: number) {
  const turn = Math.floor(seconds / 26 + slot * 0.37);
  return ((Math.imul(turn + slot * 7, 2654435761) >>> 16) % 5 - 2) * 1.1;
}

// How far a companion can walk out to practise, as a share of the full routine.
// Neighbours and the edge of the view need a body's width.
export function elbowRoom(c: Companion, party: Iterable<Companion>, trail: Trail, away: number) {
  let room = Math.min(trail.spacing - 1, ((away > 0 ? trail.max : trail.min) - c.x) * away / trail.body);
  for (const other of party) {
    const clear = ((other.placed ? post(other.lane, trail) : other.x) - c.x) * away / trail.body - 1;
    if (other !== c && clear > -1) room = Math.min(room, clear);
  }
  return room < 0.45 ? 0 : Math.min(1, room / 1.425);
}

// Send a settled companion to a spot of its own: its lane if that is close, or else an empty lane.
export function roam(c: Companion, party: Iterable<Companion>, trail: Trail, nearer = true) {
  const reach = (lane: number) => Math.abs(post(lane, trail) - c.x);
  if (c.placed || reach(c.lane) > 6 * trail.body) {
    const all = [...party];
    const lanes = [emptyLane(all), emptyLane(all, 1)];
    c.lane = lanes[Number(reach(lanes[0]) <= reach(lanes[1]) !== nearer)];
  }
  c.placed = true;
}

// A pointer near either end of the strip walks the leader that way; the outermost quarter is a run.
export function steer(x: number, width: number) {
  const edge = Math.min(width * 0.09, 90);
  const direction = x < edge ? -1 : x > width - edge ? 1 : 0;
  return { direction, run: x < edge / 4 || x > width - edge / 4 };
}

// A sightseeing walk pauses at every few scene centres and turns back at either end.
export function viewpoint(at: number, heading: number, scenes: number, every: number): { stop: number; heading: number } {
  const first = 0.5, last = scenes - 0.5;
  if (heading > 0 ? at >= last - 1e-6 : at <= first + 1e-6) return viewpoint(at, -heading, scenes, every);
  const stop = heading > 0
    ? Math.min(last, first + every * (Math.floor((at - first + 1e-6) / every) + 1))
    : Math.max(first, first + every * (Math.ceil((at - first - 1e-6) / every) - 1));
  return { stop, heading };
}

// Townsfolk and pets keep to a stretch of the back edge of the promenade.
// Sheet rows 6–7 hold four poses each: two steps, then two ways to rest.
const haunts = [
  ["cat", 7, 4, 0.12, 0.31], // calico
  ["dog", 7, 0, 0.48, 0.84], // retriever
  ["baker", 6, 0, 1.19, 1.46],
  ["cat", 7, 8, 1.68, 1.84], // ginger
  ["dog", 6, 4, 2.12, 2.6], // corgi
  ["cat", 6, 8, 2.72, 2.9], // grey
  ["cat", 7, 12, 3.3, 3.57], // tuxedo
  ["baker", 6, 0, 4.16, 4.29],
  ["dog", 6, 4, 4.37, 4.55],
  ["cat", 6, 8, 4.62, 4.68],
  ["dog", 7, 0, 5.3, 5.51],
  ["cat", 7, 4, 4.04, 4.1],
  ["cat", 7, 8, 5.12, 5.23],
  ["cat", 7, 12, 5.82, 5.96],
  ["dog", 7, 0, 7.26, 7.87], // pasture
  ["dog", 6, 4, 9.16, 9.51], // field
] as const;
// Speeds are shares of the leader's walk. Rests are in seconds.
const traits = {
  baker: { amble: 0.13, hurry: 0.13, steps: 5, rest: [4, 9] },
  dog: { amble: 0.26, hurry: 1.05, steps: 9, rest: [2.5, 7] },
  cat: { amble: 0.1, hurry: 0.7, steps: 5, rest: [6, 18] },
};
export type Resident = {
  kind: keyof typeof traits;
  row: number;
  start: number;
  from: number;
  to: number;
  x: number;
  goal: number;
  facing: number;
  /** Dogs greet the leader and cats flee from a runner. */
  mood: "roam" | "greet" | "flee";
  moving: boolean;
  stride: number;
  /** Seconds of the current rest, and how long it will last. */
  rested: number;
  wait: number;
  /** Seconds until a dog cares to greet again. */
  cool: number;
  /** Distance to the leader in adventurer heights. */
  near: number;
  seed: number;
};

function chance(r: Resident) {
  r.seed = (r.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(r.seed ^ (r.seed >>> 15), 1 | r.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function residents() {
  return haunts.map(([kind, row, start, from, to], i): Resident => {
    const r: Resident = {
      kind, row, start, from, to, x: from, goal: from, facing: i % 2 ? -1 : 1, mood: "roam",
      moving: false, stride: 0, rested: 0, wait: 0, cool: 0, near: 99, seed: i * 7919 + 17,
    };
    r.x = r.goal = from + (to - from) * chance(r);
    r.wait = traits[kind].rest[1] * chance(r);
    return r;
  });
}

// After a rest, choose somewhere else on home ground. Cats often stay where they are.
function wander(r: Resident) {
  const [least, most] = traits[r.kind].rest;
  const span = r.to - r.from;
  const farSide = r.x - r.from > span / 2 ? r.from : r.to;
  r.wait = least + (most - least) * chance(r);
  r.rested = 0;
  if (r.kind === "cat" && chance(r) < 0.35) return;
  // The baker goes back and forth between the two ends.
  if (r.kind === "baker") r.goal = farSide + (r.x - farSide) * 0.12 * chance(r);
  else {
    r.goal = r.from + span * chance(r);
    if (Math.abs(r.goal - r.x) < span * 0.3) r.goal = farSide + (r.x - farSide) * 0.25 * chance(r);
  }
}

export function stir(r: Resident, dt: number, trail: Pick<Trail, "leader" | "pace" | "walk" | "body">) {
  const { leader, walk, body } = trail;
  const trait = traits[r.kind];
  const beside = leader > r.from - 2 * body && leader < r.to + 2 * body;
  r.near = Math.abs(leader - r.x) / body;
  r.cool = Math.max(0, r.cool - dt);
  let speed = trait.amble;
  if (r.kind === "dog") {
    if (r.mood === "roam" && !r.cool && beside && r.near < 5) r.mood = "greet";
    if (r.mood === "greet") {
      // Trot over, keep alongside as far as home ground goes, and sit by a leader who stops.
      const side = Math.sign(r.x - leader) || 1;
      r.goal = Math.max(r.from, Math.min(r.to, leader + side * 0.85 * body));
      speed = trait.hurry;
      if (!beside || r.near > 7 || r.rested > 7) {
        r.mood = "roam";
        r.goal = r.x;
        r.cool = 25 + 20 * chance(r);
        r.wait = r.rested + 2 + 2 * chance(r);
      }
    }
  } else if (r.kind === "cat") {
    // A runner passing close sends a cat to the far end.
    if (r.mood === "roam" && trail.pace > walk * 1.3 && r.near < 1.6) {
      r.mood = "flee";
      r.goal = leader < r.x ? r.to : r.from;
    }
    if (r.mood === "flee") speed = trait.hurry;
  }
  const reach = speed * walk * dt;
  const delta = r.goal - r.x;
  r.moving = delta !== 0;
  if (r.moving) {
    r.x = Math.abs(delta) <= reach ? r.goal : r.x + Math.sign(delta) * reach;
    r.facing = Math.sign(delta);
    r.stride += dt * trait.steps * (speed > trait.amble ? 1.5 : 1);
    r.rested = 0;
    return;
  }
  if (r.mood === "flee") {
    r.mood = "roam";
    r.wait = 3 + 4 * chance(r);
  }
  r.rested += dt;
  // Anyone resting looks at a leader close by.
  if (r.near < 3 && leader !== r.x) r.facing = Math.sign(leader - r.x);
  if (r.mood === "roam" && r.rested >= r.wait) wander(r);
}

function restPose(r: Resident) {
  // A dog sniffs about before sitting, but sits at once to greet.
  if (r.kind === "dog") return r.mood === "greet" || r.rested >= 2 ? 3 : 2;
  // The baker waves once to the street, and keeps waving at a leader close by.
  if (r.kind === "baker") return (r.near < 3.5 ? r.rested % 3 < 1.4 : r.rested > 1 && r.rested < 2.4) ? 3 : 2;
  // A cat grooms now and then, unless it is watching the leader.
  return r.near >= 2.5 && r.rested % 4 > 2.7 ? 3 : 2;
}

export function promenade(
  ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, folk: Resident[], seconds: number,
  width: number, camera: number, foot: number, size: number, alley: number,
) {
  for (const r of folk) {
    const x = width * r.x - camera;
    if (x < -size || x > ctx.canvas.width + size) continue;
    const pose = r.moving ? Math.floor(r.stride) % 2 : restPose(r);
    const hop = r.moving ? Math.abs(Math.sin(r.stride * Math.PI / 2)) * (r.kind === "dog" ? 0.06 : 0.02) : 0;
    cell(ctx, sheet, r.row, r.start + pose, x,
      foot - width * (r.from >= alley && r.from < alley + 1 ? 0.012 : 0.001) - size * hop,
      size * (r.kind === "baker" ? 0.82 : 0.94), r.facing);
  }
  // Follow the stone rail in alley artwork coordinates, even during resize.
  const t = Math.max(0, (seconds + 7) % 18 - 10);
  const flight = Math.sin(Math.PI * t / 8);
  const x = alley * width + (1990 - 112 * flight) * width / 2172 - camera;
  const y = foot - (106 + 125 * flight) * width / 2172;
  const wing = t === 0 ? 12 : [13, 15, 14, 15][Math.floor(t * 9) % 4];
  cell(ctx, sheet, 6, wing, x, y, width * 74 / 2172, t <= 4 ? -1 : 1);
}
