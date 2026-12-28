import type { Session, View } from "../../state";

const roles = [
  ["dwarf", "드워프 전사", "Dwarf warrior", 0.83],
  ["archer", "엘프 궁수", "Elf archer", 1],
  ["hero", "휴먼 용사", "Human hero", 1.02],
  ["thief", "소인족 시프", "Halfling thief", 0.75],
  ["cleric", "여성 신관", "Cleric", 0.95],
] as const;
// The road runs east toward the white island castle visible beyond the bridge.
// Each panorama meets its neighbour at its full-width edge and shares a walk line.
type RouteScene = {
  art: string;
  footY: number;
  animate?: (ctx: CanvasRenderingContext2D, seconds: number) => void;
};
const route: readonly RouteScene[] = [
  { art: "alley", footY: 521 },
  { art: "bridge", footY: 450, animate: seaTraffic },
];
const props = [
  "skyline",
  "cloud-wisp",
  "cloud-bank",
  "sailboat",
  "ferry",
  "mage-rest",
  "mage-stride",
  "mage-pass",
  "mage-step",
  ...roles.flatMap((r) => [r[0], r[0] + "-work"]),
];
const images = new Map<string, HTMLImageElement>();
let loading: Promise<void> | undefined;
export function loadHarbor() {
  return (loading ??= Promise.all(
    [
      ...route.map((s) => s.art + ".webp"),
      ...props.map((name) => name + ".png"),
    ].map(async (file) => {
      const img = new Image();
      img.src = "/windport/" + file;
      await img.decode();
      images.set(file.slice(0, file.lastIndexOf(".")), img);
    }),
  ).then(() => {}));
}

type Point = { x: number; y: number };
const limit = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

// Positions are in the bridge plate's 900 × 300 design coordinates.
const clouds = [
  { art: "cloud-wisp", height: 21, y: 49, start: 0.16, speed: 1.8 },
  { art: "cloud-bank", height: 30, y: 38, start: 0.51, speed: 2.2 },
  { art: "cloud-wisp", height: 17, y: 62, start: 0.78, speed: 1.4 },
  { art: "cloud-bank", height: 46, y: 8, start: 0.08, speed: 3.8 },
  { art: "cloud-wisp", height: 35, y: 17, start: 0.88, speed: 3.3 },
];
const passages = [
  {
    art: "sailboat",
    from: 315,
    to: 497,
    y: 133,
    height: 4,
    seconds: 80,
    phase: 0.28,
  },
  {
    art: "ferry",
    from: 422,
    to: 236,
    y: 171,
    height: 8,
    seconds: 65,
    phase: 0.8,
  },
  {
    art: "sailboat",
    from: 110,
    to: 735,
    y: 180,
    height: 17,
    seconds: 118,
    phase: 0.54,
  },
  {
    art: "ferry",
    from: 821,
    to: 662,
    y: 162,
    height: 6,
    seconds: 79,
    phase: 0.62,
  },
];
function seaTraffic(ctx: CanvasRenderingContext2D, seconds: number) {
  for (const cloud of clouds) {
    const img = images.get(cloud.art)!;
    const width = (cloud.height * img.width) / img.height;
    const span = 900 + width;
    const x = ((cloud.start * span + seconds * cloud.speed) % span) - width;
    ctx.globalAlpha = limit((x - 82) / 45, 0, 1);
    ctx.drawImage(img, x, cloud.y, width, cloud.height);
    ctx.globalAlpha = 1;
  }
  const skyline = images.get("skyline")!;
  ctx.drawImage(skyline, 0, 0, 900, (900 * skyline.height) / skyline.width);
  for (const boat of passages) {
    const fraction = (seconds / boat.seconds + boat.phase) % 1;
    const x = boat.from + (boat.to - boat.from) * fraction;
    const facing = Math.sign(boat.to - boat.from);
    const img = images.get(boat.art)!;
    const width = (boat.height * img.width) / img.height;
    const bob = Math.sin(seconds * 1.9 + boat.phase * 14) * boat.height * 0.035;
    ctx.save();
    ctx.translate(x, boat.y + bob);
    ctx.scale(facing, 1);
    ctx.globalAlpha = Math.min(1, fraction * 26, (1 - fraction) * 26);
    ctx.fillStyle = "#c7f3fc";
    ctx.fillRect(-width * 0.82, -0.3, width * 0.63, 0.7);
    ctx.drawImage(img, -width / 2, -boat.height, width, boat.height);
    ctx.restore();
  }
}

export class Harbor {
  private player = 0.34;
  private facing = 1;
  private keys = new Set<string>();
  private cursor: Point | null = null;
  private slots = new Map<string, number>();
  private stride = 0;
  private stoppedAt = 0;
  private previous = 0;
  private readonly ctx: CanvasRenderingContext2D;
  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!;
  }
  resize(view: View) {
    const width = window.innerWidth;
    const native =
      "__TAURI_INTERNALS__" in window || view.options.mode === "window";
    const ratio =
      view.options.size === "large"
        ? 3
        : view.options.size === "medium"
          ? 3.5
          : 4;
    const height = native
      ? window.innerHeight
      : Math.min(window.innerHeight, width / ratio);
    this.canvas.width = Math.round(width);
    this.canvas.height = Math.max(1, Math.round(height));
    this.canvas.style.width = width + "px";
    this.canvas.style.height = height + "px";
    this.ctx.imageSmoothingEnabled = false;
  }
  sync(sessions: Session[]) {
    const ids = new Set(sessions.map((s) => s.id));
    for (const id of this.slots.keys()) if (!ids.has(id)) this.slots.delete(id);
    const used = new Set(this.slots.values());
    let slot = 0;
    for (const session of sessions) {
      if (this.slots.has(session.id)) continue;
      while (used.has(slot)) slot++;
      this.slots.set(session.id, slot);
      used.add(slot++);
    }
  }
  point(at: [number, number] | null) {
    const box = this.canvas.getBoundingClientRect();
    this.cursor = at && { x: at[0] - box.left, y: at[1] - box.top };
  }
  key(code: string, down: boolean) {
    if (!["ArrowLeft", "ArrowRight", "KeyA", "KeyD"].includes(code))
      return false;
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    return true;
  }
  rest() {
    this.keys.clear();
    this.cursor = null;
  }
  private sprite(
    name: string,
    x: number,
    foot: number,
    height: number,
    facing: number,
    tilt = 0,
  ) {
    const img = images.get(name)!;
    const w = Math.round((height * img.width) / img.height);
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(foot));
    ctx.scale(facing, 1);
    if (tilt) ctx.rotate(tilt);
    ctx.drawImage(
      img,
      -Math.round(w / 2),
      -Math.round(height),
      w,
      Math.round(height),
    );
    ctx.restore();
    return w;
  }
  draw(view: View, now: number) {
    const ctx = this.ctx,
      w = this.canvas.width,
      h = this.canvas.height;
    const dt = limit((now - this.previous) / 1000, 0, 0.09);
    this.previous = now;
    const sceneWidth = Math.ceil(Math.max(w, h * 3.6));
    const unit = Math.min(h, w / 2.9);
    const foot = Math.round(h * 0.72);
    const size = Math.max(24, Math.round(unit * 0.28));
    const edge = Math.min(w * 0.09, 90);
    let direction =
      Number(this.keys.has("ArrowRight") || this.keys.has("KeyD")) -
      Number(this.keys.has("ArrowLeft") || this.keys.has("KeyA"));
    const p = this.cursor;
    if (!direction && p && p.y >= 0 && p.y < h)
      direction = p.x < edge ? -1 : p.x > w - edge ? 1 : 0;
    const before = this.player;
    this.player = limit(
      before + (direction * dt * unit * 0.9) / sceneWidth,
      size / sceneWidth,
      route.length - size / sceneWidth,
    );
    const moving = this.player !== before;
    if (moving) {
      this.facing = direction;
      this.stride += dt;
      this.stoppedAt = now;
    }
    const playerX = this.player * sceneWidth;
    const camera = Math.round(
      limit(playerX - w * 0.45, 0, route.length * sceneWidth - w),
    );
    for (const [i, scene] of route.entries()) {
      const x = i * sceneWidth - camera;
      if (x >= w || x + sceneWidth <= 0) continue;
      const img = images.get(scene.art)!;
      const scale = sceneWidth / img.width;
      const y = Math.round(foot - scene.footY * scale);
      ctx.drawImage(img, x, y, sceneWidth, Math.round(img.height * scale));
      if (scene.animate) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, 0, sceneWidth, h);
        ctx.clip();
        ctx.translate(x, y);
        ctx.scale((img.width * scale) / 900, (img.height * scale) / 300);
        scene.animate(ctx, now / 1000);
        ctx.restore();
      }
    }

    // Foreground masonry masks inhabitants while the road, camera and sea keep moving.
    const gate = new Path2D();
    const gateScale = sceneWidth / 2172;
    const gateLeft = sceneWidth - camera - 640 * gateScale;
    const gateTop = foot - 450 * gateScale;
    for (const contour of gateMasonry) {
      contour.forEach(([px, py], i) => {
        const x = gateLeft + px * gateScale,
          y = gateTop + py * gateScale;
        if (i === 0) gate.moveTo(x, y);
        else gate.lineTo(x, y);
      });
      gate.closePath();
    }
    const actors = new Path2D();
    actors.rect(0, 0, w, h);
    actors.addPath(gate);
    ctx.save();
    ctx.clip(actors, "evenodd");
    let hover: Session | undefined;
    const visible = view.dogs.filter((s) => !s.away);
    const slots = Math.max(5, ...visible.map((s) => this.slots.get(s.id)! + 1));
    for (const s of visible) {
      const slot = this.slots.get(s.id)!;
      const [name, , , scale] = roles[slot % roles.length];
      const anchor =
        (0.15 +
          ((slot % 2) + (Math.floor(slot / 2) + 0.35) / Math.ceil(slots / 2)) *
            0.88) *
          sceneWidth -
        camera;
      // Resting companions take a few steps, pause and turn back at their own pace.
      const phase = (now / 1000 + slot * 2.7) % 18;
      const strolling =
        s.doing === "idle" && (phase < 3 || (phase >= 9 && phase < 12));
      const offset =
        s.doing === "idle"
          ? Math.min(3, phase, Math.max(0, 12 - phase)) * size * 0.12
          : 0;
      const x = anchor + offset;
      if (x < -size || x > w + size) continue;
      const active = s.doing === "work";
      const beat = Math.sin(now / (active ? 370 : 950) + slot);
      const feet = foot - Math.round(unit * 0.003);
      const sh = Math.round(size * scale * 0.94);
      const sw = this.sprite(
        strolling ? name : name + "-work",
        x,
        feet - (strolling ? Math.round(Math.abs(beat) * 2) : 0),
        sh + Math.round(beat * (active ? 1.8 : 0.6)),
        strolling ? (phase < 3 ? 1 : -1) : slot % 2 ? -1 : 1,
        active ? beat * 0.025 : 0,
      );
      const cy = feet - sh - 6;
      ctx.fillStyle = "#243153";
      ctx.fillRect(x - 3, cy - 3, 7, 7);
      ctx.fillStyle = {
        wait: "#ffc457",
        work: "#77eedb",
        think: "#bfa8ff",
        idle: "#d8e1f2",
      }[s.doing];
      ctx.fillRect(x - 1, cy - 1, 3, 3);
      if (p && Math.abs(p.x - x) < sw / 2 && p.y > cy - 5 && p.y <= feet)
        hover = s;
    }
    ctx.restore();
    const pose = moving
      ? ["mage-stride", "mage-pass", "mage-step", "mage-pass"][
          Math.floor(this.stride * 8) % 4
        ]
      : "mage-rest";
    const screenX = playerX - camera;
    const passageX = (screenX - gateLeft) / gateScale;
    const depth = passageDepth(passageX);
    // The walkway stays level through the gate. Only light and occlusion change.
    const mageHeight = size;
    const drawTraveler = () => {
      this.sprite(pose, screenX, foot, mageHeight, this.facing);
      const spiritX = Math.round(screenX - this.facing * mageHeight * (0.6 - 0.13 * depth));
      const spiritY = Math.round(
        foot - mageHeight * 0.7 + Math.sin(now / 570) * 3,
      );
      ctx.fillStyle = "#5488bd";
      ctx.fillRect(spiritX - 3, spiritY - 2, 8, 6);
      ctx.fillStyle = "#a8ffef";
      ctx.fillRect(spiritX - 2, spiritY - 3, 6, 6);
      ctx.fillStyle = "#fff8dd";
      ctx.fillRect(spiritX - 4, spiritY - 4, 3, 3);
      ctx.fillRect(spiritX + 4, spiritY - 4, 3, 3);
    };
    ctx.save();
    ctx.clip(actors, "evenodd");
    if (depth > 0)
      ctx.filter = `brightness(${1 - depth * 0.46}) saturate(${1 - depth * 0.22})`;
    drawTraveler();
    ctx.restore();

    // Pause inside the wall to see a faint position cue. Crossing it never flashes the cue.
    if (
      !moving &&
      now - this.stoppedAt > 450 &&
      ctx.isPointInPath(gate, screenX, foot - mageHeight * 0.45)
    ) {
      ctx.save();
      ctx.clip(gate);
      ctx.globalAlpha = 0.25 * limit((now - this.stoppedAt - 450) / 220, 0, 1);
      ctx.filter = "grayscale(1) brightness(1.4)";
      drawTraveler();
      ctx.restore();
    }
    if (p && ctx.isPointInPath(gate, p.x, p.y)) hover = undefined;
    // A few leaves drift from the tree rooted beside the gate.
    for (let i = 0; i < 5; i++) {
      const phase = (now / 8200 + i * 0.207) % 1;
      const x = gateLeft + (275 + i * 52 + phase * 75 + Math.sin(phase * 8 + i) * 12) * gateScale;
      const y = gateTop + (183 + phase * 242) * gateScale;
      ctx.fillStyle = i % 2 ? "#a4bb71" : "#85a46b";
      ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
    }
    if (hover && p) {
      const role = roles[this.slots.get(hover.id)! % roles.length];
      const states = {
        work: ["작업 중", "Working"],
        think: ["생각 중", "Thinking"],
        wait: ["승인 대기", "Waiting"],
        idle: ["휴식", "Resting"],
      };
      const label = [
        role[view.english ? 2 : 1],
        hover.project,
        hover.name || (hover.codex ? "Codex" : "Claude"),
        states[hover.doing][Number(view.english)],
      ]
        .filter(Boolean)
        .join(" · ");
      ctx.font = '13px "Malgun Gothic", sans-serif';
      const width = Math.min(w, ctx.measureText(label).width + 18);
      const x = limit(p.x - width / 2, 0, w - width),
        y = limit(p.y - 35, 0, h - 24);
      ctx.fillStyle = "#142645ed";
      ctx.fillRect(x, y, width, 24);
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x + 9, y + 16, width - 18);
    }
    return hover?.opens ? hover.id : null;
  }
}

// Silhouettes in the 1280 × 650 gate artwork, relative to the joint between scenes.
const gateMasonry: [number, number][][] = [
  [[637, 0], [816, 0], [815, 55], [819, 65], [814, 84],
   [814, 190], [822, 198], [819, 220], [814, 227], [814, 351],
   [820, 363], [821, 398], [826, 410], [826, 439], [830, 446],
   [830, 478], [636, 474], [636, 442], [640, 436], [640, 419],
   [638, 418], [638, 375], [634, 365], [632, 344], [623, 340],
   [628, 310], [633, 298], [636, 286]],
];

function passageDepth(x: number) {
  const t = limit(Math.min((x - 535) / 120, (919 - x) / 105), 0, 1);
  return t * t * (3 - 2 * t);
}
