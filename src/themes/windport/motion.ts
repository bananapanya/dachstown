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
  } else if (t < 10.6) {
    action = "run";
    time = t - 10;
    offset = (10.6 - t) * 2.375;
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
  lane: number;
  facing: number;
  gait: "idle" | "walk" | "run";
  stride: number;
  /** Seconds since the leader stopped. */
  pause: number;
  /** Seconds standing at the lane, 0 on the way. */
  settled: number;
  /** Displayed practice offset. Kept when the routine is interrupted. */
  shift: number;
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

// Trail the leader on a leash, then spread out to a lane once the leader rests.
export function follow(c: Companion, trail: Trail, dt: number) {
  const { leader, heading, body, walk } = trail;
  if (heading && c.shift) {
    c.x += c.shift;
    c.shift = 0;
  }
  const gap = leader - c.x;
  let goal = c.x;
  if (heading) {
    c.pause = 0;
    // Companions ahead wait for the leader to pass before falling in behind.
    const leash = (1.25 + c.lane) * body;
    if (gap * heading > leash) goal = leader - heading * leash;
  } else if ((c.pause += dt) > 0.35 + c.lane * 0.18) {
    let offset = laneOffset(c.lane, trail.spacing) * body;
    if (leader + offset < trail.min || leader + offset > trail.max)
      offset = -offset - Math.sign(offset) * trail.spacing * body / 2;
    goal = leader + offset;
    if (goal !== c.x && c.shift) {
      c.x += c.shift;
      c.shift = 0;
    }
  }
  const far = Math.abs(goal - c.x) > 2.5 * body;
  const reach = (far ? trail.run * 1.1 : Math.max(walk * 1.15, trail.pace * 1.1)) * dt;
  const before = c.x;
  c.x = Math.abs(goal - c.x) <= reach ? goal : c.x + Math.sign(goal - c.x) * reach;
  const moved = c.x - before;
  const speed = dt > 0 ? Math.abs(moved) / dt : 0;
  const gait = speed > walk * 1.3 ? "run" : speed > walk * 0.2 ? "walk" : "idle";
  // Slow steps keep the feet from sliding behind a strolling leader.
  c.stride = gait === c.gait ? c.stride + dt * (gait === "walk" ? Math.min(1, speed / walk) : 1) : 0;
  c.gait = gait;
  if (moved) c.facing = Math.sign(moved);
  else if (gap) c.facing = Math.sign(gap);
  c.settled = !heading && !moved && goal === c.x && c.pause > 0.35 + c.lane * 0.18 ? c.settled + dt : 0;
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

// Each route follows a small part of the back edge of the promenade.
// Sheet rows 6–7 contain four poses per resident.
const locals = [
  { row: 7, start: 4, from: 0.12, to: 0.31, pace: 5, delay: 6 },
  { row: 7, start: 0, from: 0.48, to: 0.84, pace: 5, delay: 2 },
  { row: 6, start: 0, from: 1.19, to: 1.46, pace: 7, delay: 1 },
  { row: 7, start: 8, from: 1.68, to: 1.84, pace: 5, delay: 4 },
  { row: 6, start: 4, from: 2.12, to: 2.6, pace: 6, delay: 9 },
  { row: 6, start: 8, from: 2.72, to: 2.9, pace: 5, delay: 2 },
  { row: 7, start: 12, from: 3.3, to: 3.57, pace: 6, delay: 1 },
  { row: 6, start: 0, from: 4.16, to: 4.29, pace: 6, delay: 2 }, // baker
  { row: 6, start: 4, from: 4.37, to: 4.55, pace: 3, delay: 1 }, // corgi
  { row: 6, start: 8, from: 4.62, to: 4.68, pace: 4, delay: 5 }, // grey
  { row: 7, start: 0, from: 5.3, to: 5.51, pace: 3.5, delay: 6 }, // retriever
  { row: 7, start: 4, from: 4.04, to: 4.1, pace: 4, delay: 2 }, // calico
  { row: 7, start: 8, from: 5.12, to: 5.23, pace: 5, delay: 9 }, // ginger
  { row: 7, start: 12, from: 5.82, to: 5.96, pace: 6, delay: 8 }, // tuxedo
  { row: 7, start: 0, from: 7.26, to: 7.87, pace: 8, delay: 1 }, // pasture retriever
  { row: 6, start: 4, from: 9.16, to: 9.51, pace: 6, delay: 8 }, // field corgi
];

export function promenade(
  ctx: CanvasRenderingContext2D, sheet: HTMLImageElement, seconds: number,
  width: number, camera: number, foot: number, size: number, alley: number,
) {
  for (const { row, start, from, to, pace, delay } of locals) {
    const t = (seconds + delay) % 24;
    const u = t % 12;
    const facing = t < 12 ? 1 : -1;
    const f = Math.min(1, u / pace);
    const x = width * (from + (to - from) * (facing > 0 ? f : 1 - f)) - camera;
    if (x < -size || x > ctx.canvas.width + size) continue;
    const dog = (row === 6 && start === 4) || (row === 7 && start === 0);
    const baker = row === 6 && start === 0;
    const step = u * (dog ? 9 : 5);
    const rest = u - pace;
    const pose = rest < 0 ? Math.floor(step) % 2
      : dog ? (rest < 2 ? 2 : 3)
      : baker ? (rest > 1 && rest < 2.4 ? 3 : 2)
      : (rest % 4 > 2.7 ? 3 : 2);
    const hop = rest < 0 ? Math.abs(Math.sin(step * Math.PI / 2)) * (dog ? 0.06 : 0.02) : 0;
    cell(ctx, sheet, row, start + pose, x, foot - width * (from >= alley && from < alley + 1 ? 0.012 : 0.001) - size * hop,
      size * (baker ? 0.82 : 0.94), facing);
  }
  // Follow the stone rail in alley artwork coordinates, even during resize.
  const t = Math.max(0, (seconds + 7) % 18 - 10);
  const flight = Math.sin(Math.PI * t / 8);
  const x = alley * width + (1990 - 112 * flight) * width / 2172 - camera;
  const y = foot - (106 + 125 * flight) * width / 2172;
  const wing = t === 0 ? 12 : [13, 15, 14, 15][Math.floor(t * 9) % 4];
  cell(ctx, sheet, 6, wing, x, y, width * 74 / 2172, t <= 4 ? -1 : 1);
}
