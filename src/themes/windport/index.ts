import { townDetail, outdoorDetails } from "./details";
import { grazingGround, herd } from "./wildlife";
import { localSeason as season } from "../../season";
import { landscape, type SeasonalArt } from "./foliage";
import {
  animate, cameraStart, duration, elbowRoom, emptyLane, follow, haunt, practice, promenade, residents, retire, roam,
  steer, stir, viewpoint,
  type Action, type Companion,
} from "./motion";
import type { Session, View } from "../../state";

const leafColors = season === "spring" ? ["#ffb9d9", "#fff0f8"]
  : season === "autumn" ? ["#ffb533", "#cf4b1c"] : ["#a4bb71", "#85a46b"];

const roles = [
  ["dwarf", "드워프 전사", "Dwarf warrior", 0.83],
  ["archer", "엘프 궁수", "Elf archer", 1],
  ["hero", "휴먼 용사", "Human hero", 1.02],
  ["thief", "소인족 시프", "Halfling thief", 0.75],
  ["cleric", "여성 신관", "Cleric", 0.95],
] as const;
// The road runs east toward the white island castle visible beyond the bridge.
// The first four route units share one street layout and walking line.
type RouteScene = {
  art: SeasonalArt | "bridge";
  footY: number;
  animate?: (ctx: CanvasRenderingContext2D, seconds: number) => void;
};
// Source bounds omit the stone borders. The square meets the residential steps directly.
const blocks = [
  { art: "quay",   from: 32, to: 1455, x: 0,    end: 1400, foot: 368, motion: quay },
  { art: "market", from: 30, to: 1453, x: 1400, end: 2930, foot: 368 },
  { art: "square", from: 32, to: 1456, x: 2930, end: 4390, foot: 373, motion: fountain },
  { art: "homes",  from: 33, to: 1460, x: 4390, end: 5960, foot: 373 },
] as const;
const span = 1490;
const streetWidth = blocks.length * span;

const fieldSpan = 1536;
const fieldFoot = 332;
const millOffset = 320;
const fieldArt = ["headland", "pasture", "meadow", "wheat", "springhead"] as const;
const riverArt = ["brook", "grove", "rapids", "ruins"] as const;
const fieldMotion: Partial<Record<typeof fieldArt[number] | typeof riverArt[number], RouteScene["animate"]>> = {
  headland, pasture: (ctx, t) => herd(ctx, "pasture", t), meadow, wheat, springhead, brook, grove, rapids, ruins,
};
const route: readonly RouteScene[] = [
  ...blocks.map(({ art, foot }) => ({ art, footY: foot })),
  { art: "alley", footY: 521 },
  { art: "bridge", footY: 450, animate: seaTraffic },
  ...[...fieldArt, ...riverArt].map(art => ({ art, footY: fieldFoot, animate: fieldMotion[art] })),
  { art: "valley", footY: 470, animate: valley },
  { art: "lake", footY: 470, animate: lake },
];
const bridgeIndex = route.findIndex(scene => scene.art === "bridge");
const props = [
  "skyline",
  "cloud-wisp",
  "cloud-bank",
  "sailboat",
  "ferry",
  "motions",
  ...roles.map(([name]) => name + "-work"),
];
const images = new Map<string, HTMLImageElement>();
const backgrounds = new Map<string, HTMLImageElement | HTMLCanvasElement>();
let loading: Promise<void> | undefined;
async function loadImage(file: string) {
  const img = new Image();
  img.src = "/windport/" + file;
  await img.decode();
  return img;
}

// Each source has its own skyline, including holes between branches and arches.
async function loadScenery(name: string) {
  const [painting, skyMask] = await Promise.all([
    loadImage(name + ".webp"), loadImage("sky-masks/" + name + ".png"),
  ]);
  const panel = document.createElement("canvas");
  panel.width = painting.width;
  panel.height = painting.height;
  const ctx = panel.getContext("2d")!;
  ctx.drawImage(painting, 0, 0);
  ctx.globalCompositeOperation = "destination-out";
  ctx.drawImage(skyMask, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  return panel;
}

let islands: HTMLImageElement;
export function loadHarbor() {
  return (loading ??= Promise.all([
    ...route.map(async ({ art }) => {
      const [img, snow] = await Promise.all([
        loadScenery(art),
        season === "winter" && art !== "bridge" ? loadImage(art + "-winter.webp") : undefined,
      ]);
      backgrounds.set(art, art === "bridge" ? img : landscape(img, art, season, snow));
    }),
    loadImage("islands.webp").then(image => { islands = image; }),
    ...props.map(async (name) => {
      images.set(name, await loadImage(name + ".png"));
    }),
  ]).then(() => {
    buildStreet();
    buildTerrain();
    openCoast();
    finishTerrainJoins();
  }));
}

type Point = { x: number; y: number };
const limit = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

function wheat(ctx: CanvasRenderingContext2D, seconds: number) {
  if (season === "winter") return;
  // Narrow bands of light follow gusts along the face of the slope.
  for (let i = 0; i < 90; i++) {
    const u = (i * 0.618 + seconds * 0.14) % 1;
    const x = 340 + u * 516;
    const y = 174 - 80 * u + i % 7 * 8;
    ctx.globalAlpha = Math.sin(u * Math.PI) * 0.75;
    ctx.fillStyle = "#fffab4";
    ctx.fillRect(Math.round(x), Math.round(y), 4 + i % 5, 1.2);
  }
  ctx.globalAlpha = 1;
}

function ruins(ctx: CanvasRenderingContext2D, seconds: number) {
  if (season === "winter") return;
  ctx.fillStyle = season === "spring" ? "#ffd3ed" : season === "autumn" ? "#f78921" : "#c0e357";
  for (let i = 0; i < 11; i++) {
    const t = (seconds / 5 + i * 0.618) % 1;
    const x = 310 + (i * 67) % 166 + t * 113 + Math.sin(t * 14 + i) * 14;
    const y = 60 + t * 128 + 8 * Math.sin(i + t * 8);
    ctx.globalAlpha = Math.sin(t * Math.PI);
    ctx.fillRect(Math.round(x), Math.round(y), 2 + Math.sin(t * 22), 3);
  }
  ctx.globalAlpha = 1;
}

// A lighthouse signal and the fountain jets are anchored to the new town artwork.
function quay(ctx: CanvasRenderingContext2D, seconds: number) {
  for (let i = 0; i < 14; i++) {
    const t = (seconds * 0.88 + i * 0.37) % 1;
    const x = 752 + i * 13 + Math.round(10 * t);
    glint(ctx, x, 268 + (i * 11) % 20, pulse(t, 0.64) * 4, "#a5ffff");
  }
  glint(ctx, 847, 178, 11 * pulse(seconds % 5, 1.6), "#ffd670");
}

function fountain(ctx: CanvasRenderingContext2D, seconds: number) {
  if (season === "winter") {
    glint(ctx, 794, 268, 6 * pulse(seconds % 4, 1.4), "#bbebff");
    return;
  }
  ctx.fillStyle = "#ebffff";
  for (let i = 0; i < 16; i++) {
    const t = (seconds * 1.75 + i * 0.387) % 1;
    const side = i % 2 ? 1 : -1;
    const x = 746 + side * (76 + 29 * t);
    ctx.fillRect(Math.round(x), Math.round(259 - 25 * t + 80 * t * t), 3, 5);
  }
}

// Positions are in the bridge plate's 900 × 300 design coordinates.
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
  const skyline = images.get("skyline")!;
  ctx.drawImage(skyline, 0, 0, 900, 900 * skyline.height / skyline.width);
  for (const boat of passages) drawBoat(ctx, seconds, boat);
}

// Build a single stretch of coastline at load time. Keep the stone landing and
// mill in their native proportions and register every new path to the same feet.
function buildTerrain() {
  const pathY = 381;
  const strip = document.createElement("canvas");
  strip.width = fieldSpan * fieldArt.length;
  strip.height = 512;
  const ctx = strip.getContext("2d")!;
  const tile = document.createElement("canvas");
  tile.width = 2000;
  tile.height = strip.height;
  const layer = tile.getContext("2d")!;

  function place(art: SeasonalArt, x: number, width: number, fade: number, tail = 0) {
    const image = backgrounds.get(art)!;
    const road = art === "meadow" ? 470 : pathY;
    layer.clearRect(0, 0, tile.width, tile.height);
    layer.drawImage(image, 0, 1, image.width, road - 1, 0, 0, width, fieldFoot);
    layer.drawImage(image, 0, road, image.width, image.height - road - 1,
      0, fieldFoot, width, strip.height - fieldFoot);
    ctx.save();
    ctx.translate(x, 0);
    if (fade) {
      layer.save();
      const alpha = layer.createLinearGradient(0, 0, width, 0);
      alpha.addColorStop(0, "transparent");
      alpha.addColorStop(fade / width, "black");
      if (tail) {
        alpha.addColorStop(1 - tail / width, "black");
        alpha.addColorStop(1, "transparent");
      }
      layer.globalCompositeOperation = "destination-in";
      layer.fillStyle = alpha;
      layer.fillRect(0, 0, width, strip.height);
      layer.restore();
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = alpha;
      ctx.fillRect(0, 0, width, strip.height);
      ctx.globalCompositeOperation = "lighter";
    } else {
      ctx.clearRect(0, 0, width, strip.height);
    }
    ctx.drawImage(tile, 0, 0);
    ctx.restore();
  }

  place("meadow", 0, fieldSpan, 0);
  place("headland", 320, 1630, 180);
  // The pasture meets the hillside east of the low inlet. Move the mill
  // painting intact so its fence, sheep and stonework keep their scale.
  const mill = backgrounds.get("meadow")!;
  const coast = document.createElement("canvas");
  coast.width = mill.width;
  coast.height = mill.height;
  const shore = coast.getContext("2d")!;
  shore.drawImage(mill, 0, 0);
  // Shift only the distant water and mountains. The land starts below
  // this band, and the mill is beyond its eastern limit.
  for (let x = 0; x < 1410; x += 2) {
    const lift = 31 * Math.min(1, (1410 - x) / 190);
    shore.clearRect(x, 0, 2, 293);
    shore.drawImage(mill, x, 0, 2, 237, x, -lift, 2, 237);
    shore.drawImage(mill, x, 237, 2, 56, x, 237 - lift, 2, 56 + lift);
  }
  backgrounds.set("meadow", coast);
  place("meadow", 2 * fieldSpan - millOffset, fieldSpan, 0);
  place("pasture", 1810, 1760, 120, 26);
  place("wheat", 4550 - millOffset, 1536 + millOffset, 58);
  // Continue the wheat ridge down to the first cypresses. Only the crown
  // overlaps the next view, so the path itself stays horizontal.
  place("springhead", 5900, 1780, 180);
  const wheat = backgrounds.get("wheat")!;
  ctx.save();
  ctx.clip(new Path2D("M5840 0 H6086 V128 Q6270 186 6415 307 L6380 315 6290 306 6210 300 6130 290 6060 284 5990 315 5840 330 Z"));
  ctx.drawImage(wheat, 1290, 1, 246, pathY - 1, 5840, 0, 246, fieldFoot);
  ctx.translate(6086, 0);
  ctx.transform(-1, -0.56, 0, 1, 0, 0);
  ctx.drawImage(wheat, 1196, 1, 340, pathY - 1, -340, 0, 340, fieldFoot);
  ctx.restore();

  function cachePanels(artwork: readonly SeasonalArt[]) {
    for (const [i, art] of artwork.entries()) {
      const panel = document.createElement("canvas");
      panel.width = fieldSpan;
      panel.height = strip.height;
      panel.getContext("2d")!.drawImage(strip, -i * fieldSpan, 0);
      backgrounds.set(art, panel);
    }
  }

  buildCrown();
  grazingGround(ctx, false, millOffset);
  cachePanels(fieldArt);
  // Reuse the terrain canvas. Overlap the forest and cliffs, but keep the
  // foreground at a fixed elevation all the way to the aqueduct.
  strip.width = fieldSpan * riverArt.length;
  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(backgrounds.get("springhead")!, -fieldSpan, 0);
  ctx.restore();
  place("brook", 0, 1630, 110);
  place("grove", 1490, 1700, 132);
  place("rapids", 3020, 1710, 166);
  place("ruins", 4610, strip.width - 4610, 116);
  // Trace the broken rims of the cliffs at the upper edge of the strip.
  ctx.save();
  ctx.clip(new Path2D("M3290 0 L3380 17 3420 11 3470 19 3510 8 3550 21 3600 14 3650 29 3694 22 3715 15 3740 10 3758 0 Z M4140 0 L4190 37 4250 28 4280 16 4340 8 4370 14 4420 7 4470 19 4500 15 4550 40 4580 64 4594 91 4650 125 4680 130 4719 121 4730 104 4730 0 Z"));
  // A distant ridge stays visible through gaps in the near rock.
  ctx.clearRect(3200, 0, 1600, 160);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = "destination-over";
  ctx.drawImage(backgrounds.get("ruins")!, 0, 1, 210, 189, 4610, 0, 210, 164);
  ctx.drawImage(backgrounds.get("ruins")!, 945, 1, 570, 189, 4040, 0, 570, 164);
  ctx.drawImage(backgrounds.get("brook")!, 270, 1, 680, 189, 3200, 0, 680, 164);
  ctx.restore();
  grazingGround(ctx, true);
  cachePanels(riverArt);

  // Carry the foothills behind the first arch of the aqueduct.
  const valley = document.createElement("canvas");
  valley.width = 2172;
  valley.height = 724;
  const gorge = valley.getContext("2d")!;
  gorge.drawImage(backgrounds.get("valley")!, 0, 0);
  gorge.save();
  gorge.clip(new Path2D("M0 0 H480 L449 97 400 146 347 168 322 226 280 260 267 305 211 341 184 384 127 412 0 442 Z"));
  gorge.translate(485, 0);
  gorge.scale(-1, 1);
  gorge.drawImage(strip, strip.width - 345, 0, 345, fieldFoot, 0, 0, 485, 470);
  gorge.restore();
  backgrounds.set("valley", valley);
}

// Extend the oak above the normal crop on tall strips using its seasonal foliage.
let crown: HTMLCanvasElement;
let shoreCrown: HTMLCanvasElement;
let pineTip: HTMLCanvasElement;
function buildCrown() {
  shoreCrown = cutout(backgrounds.get("pasture")!, 119, 10, 491, 156,
    "M0 132Q12 59 123 23Q245 -25 347 21Q439 42 490 109L479 134Q431 119 384 139L320 145L246 156L163 143L88 133Z");
  const shore = shoreCrown.getContext("2d")!;
  const underside = shore.createLinearGradient(0, 86, 0, 153);
  underside.addColorStop(0, "black");
  underside.addColorStop(1, "transparent");
  shore.globalCompositeOperation = "destination-in";
  shore.fillStyle = underside;
  shore.fillRect(0, 0, shoreCrown.width, shoreCrown.height);
  pineTip = cutout(backgrounds.get("brook")!, 1266, 5, 97, 109,
    "M44 0H61L65 21L73 28L70 35L80 44L77 53L87 63L82 69L93 81L87 85L97 102L76 100L63 107L48 103L31 109L22 101L0 103L9 82L6 77L19 58L16 51L28 39L24 34L38 19Z");
  crown = document.createElement("canvas");
  crown.width = 500;
  crown.height = 182;
  const ctx = crown.getContext("2d")!;
  // The ruins plate has a complete oak. Keep its fine tips and let the
  // lower branches merge into the existing canopy below the panel edge.
  ctx.drawImage(backgrounds.get("ruins")!, 486, 0, 500, 112, 0, 0, 500, 182);
  const fade = ctx.createLinearGradient(0, 112, 0, 182);
  fade.addColorStop(0, "black");
  fade.addColorStop(1, "transparent");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 500, 182);
  const sides = ctx.createLinearGradient(0, 0, 500, 0);
  sides.addColorStop(0, "transparent");
  sides.addColorStop(0.12, "black");
  sides.addColorStop(0.87, "black");
  sides.addColorStop(1, "transparent");
  ctx.fillStyle = sides;
  ctx.fillRect(0, 0, 500, 182);
}

function treetops(ctx: CanvasRenderingContext2D, width: number) {
  ctx.drawImage(pineTip, -0.057 * width, -0.048 * width, 0.108 * width, 0.128 * width);
  ctx.drawImage(pineTip, 0.012 * width, -0.066 * width, 0.112 * width, 0.139 * width);
  ctx.drawImage(crown, 0, -0.052 * width, 0.33 * width, 0.128 * width);
  ctx.drawImage(crown, 0.16 * width, -0.084 * width, 0.49 * width, 0.178 * width);
  ctx.drawImage(crown, 0.43 * width, -0.051 * width, 0.34 * width, 0.124 * width);
}

// Ripples follow the bends of the streams, in the 900 × 300 animation frame.
function current(ctx: CanvasRenderingContext2D, seconds: number,
  start: number, end: number, y: number, fall: number, count: number) {
  for (let i = 0; i < count; i++) {
    const t = (seconds * (0.65 + (i % 5) * 0.11) + i * 0.618) % 1;
    const x = start + (end - start) * t + ((i * 37) % count - count / 2) * (0.4 + t);
    ctx.globalAlpha = pulse(t, 1) * 0.92;
    ctx.fillStyle = i % 3 ? "#f5ffff" : "#92faff";
    ctx.fillRect(Math.round(x), Math.round(y + fall * t), 2 + i % 5, 1);
  }
  ctx.globalAlpha = 1;
}

function brook(ctx: CanvasRenderingContext2D, seconds: number) {
  herd(ctx, "brook", seconds);
  current(ctx, seconds, 482, 411, 156, 12, 11);
  current(ctx, seconds, 407, 338, 169, 20, 18);
}

function grove(ctx: CanvasRenderingContext2D, seconds: number) {
  for (let i = 0; i < 14; i++) {
    const t = (seconds * 0.7 + i * 0.37) % 1;
    glint(ctx, 649 + 25 * Math.sin(i * 1.4 + t), 122 + i * 3, 3 * pulse(t, 1), "#ddffff");
    if (season === "winter") continue;
    ctx.fillStyle = "#fff6af";
    ctx.globalAlpha = pulse(t, 1);
    ctx.fillRect(75 + i * 17 + 13 * Math.sin(t * 5 + i), 124 + i % 4 * 14 - t * 70, 1.5, 1.5);
    ctx.globalAlpha = 1;
  }
}

function rapids(ctx: CanvasRenderingContext2D, seconds: number) {
  current(ctx, seconds * 1.6, 496, 457, 131, 24, 24);
  current(ctx, seconds * 1.4, 462, 384, 157, 33, 48);
  current(ctx, seconds * 1.5, 510, 564, 151, 35, 22);
}

function headland(ctx: CanvasRenderingContext2D, seconds: number) {
  for (let i = 0; i < 18; i++) {
    const t = (seconds * 0.7 + i * 0.38) % 1;
    const x = 650 + Math.sin(i * 7.9) * 44;
    ctx.fillStyle = "rgba(255,255,255," + Math.sin(t * Math.PI) + ")";
    ctx.fillRect(Math.round(x), Math.round(103 + i * 2.1 + t * 2), 2 + i % 6, 1);
  }
}

function springhead(ctx: CanvasRenderingContext2D, seconds: number) {
  ctx.scale(900 / fieldSpan, 300 / 512);
  for (let i = 0; i < 12; i++) {
    const t = (seconds * 1.5 + i * 0.38) % 1;
    const x = 905 - t * 30 + (i % 4) * 6;
    const y = 216 + 48 * t * t;
    ctx.fillStyle = "#efffffbd";
    ctx.fillRect(Math.round(x), Math.round(y), 2, 2 + 6 * t);
  }
  glint(ctx, 865, 285, pulse(seconds % 3, 0.8) * 6, "#b0faff");
}

// Open the inland skyline onto two neighboring islands. Coordinates are in
// half-resolution terrain pixels. Both ends of each bay share a horizon.
function openCoast() {
  const atlas = islands;
  function bay(art: SeasonalArt, edge: string, left: number, width: number, port: boolean) {
    const canvas = backgrounds.get(art) as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    ctx.save();
    ctx.scale(canvas.width / 768, canvas.height / 256);
    ctx.clip(new Path2D(edge));
    const layer = document.createElement("canvas");
    layer.width = canvas.width;
    layer.height = canvas.height;
    const view = layer.getContext("2d")!;
    view.scale(canvas.width / 768, canvas.height / 256);
    if (port) {
      // The port straddles the two meadows, with the lighthouse just east of the seam.
      view.drawImage(atlas, 0, 1, 200, 508, 0, -33, 768, 184);
      view.drawImage(atlas, 0, 1, 1536, 508, left + 359, -33, 935, 184);
    } else {
      view.drawImage(atlas, 0, 513, 1536, 509, left, -20, width, 164);
    }
    view.globalCompositeOperation = "destination-in";
    const fades: CanvasGradient[] = [];
    function feather(x: number, y: number, dx: number, dy: number) {
      const gradient = view.createLinearGradient(x, y, x + dx, y + dy);
      gradient.addColorStop(0, "transparent");
      gradient.addColorStop(1, "black");
      gradient.addColorStop(0.25, "rgba(0,0,0,0.15625)");
      gradient.addColorStop(0.75, "rgba(0,0,0,0.84375)");
      fades.push(gradient);
      view.fillStyle = gradient;
      view.fillRect(0, 0, 768, 256);
    }
    feather(0, 0, 0, 51);
    if (art === "springhead" || art === "ruins") feather(0, 0, 110, 0);
    if (art === "brook") feather(748, 0, -40, 0);
    // Replace the old skyline within the bay, even where the atlas is transparent.
    const opening = document.createElement("canvas");
    opening.width = layer.width;
    opening.height = layer.height;
    const mask = opening.getContext("2d")!;
    mask.scale(canvas.width / 768, canvas.height / 256);
    mask.fillRect(0, 0, 768, 256);
    mask.globalCompositeOperation = "destination-in";
    for (const gradient of fades) {
      mask.fillStyle = gradient;
      mask.fillRect(0, 0, 768, 256);
    }
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(opening, 0, 0, 768, 256);
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(layer, 0, 0, 768, 256);
    ctx.restore();
  }
  bay("springhead", "M-1 0H769V87L727 88 695 94 666 97 626 107 577 106 544 104 543 94 599 88 590 68 556 52 532 32 492 21 470 29 448 40 436 28 393 7 372 1 325 8 292 22 260 37 238 58 234 79 280 86 252 101 228 86 217 82 193 101 181 58 171 75 155 49 148 43 135 88 123 64 116 86 110 121 80 119 62 104 30 81 0 73Z", 0, 1460, true);
  bay("brook", "M0 0H768L749 10 735 45 722 49 708 6 702 13 678 56 666 43 655 26 636 73 617 59 600 75 581 74 572 93 562 99 520 109 432 114 376 112 341 109 318 95 277 93 249 108 165 104 116 91 74 88 29 81 0 87Z", -768, 1536, true);
  bay("ruins", "M0 0H768V108L736 100 675 107 624 119 575 121 523 119 429 99 404 94 432 89 482 91 487 79 459 65 434 58 478 50 459 28 429 24 411 10 353 1 303 18 253 40 251 67 264 85 328 91 314 110 267 113 236 93 213 83 214 70 232 40 199 12 149 5 117 22 101 58 112 89 84 92 81 48 57 51 55 76 0 56Z M153 77V40Q172 15 193 42V76Z", 0, 1080, false);
  bay("valley", "M0 0H189L158 27 149 53 124 65 108 80 78 96 32 104 0 108Z", -768, 1080, false);
}

// Reflect a narrow strip around the joint so both sides meet at the same
// contour. Register different-resolution paintings by their walking lines.
function blendEdge(target: HTMLCanvasElement, source: HTMLCanvasElement,
  toX: number, fromX: number, offsetY: number, scale: number, width: number) {
  const edge = document.createElement("canvas");
  edge.width = width;
  edge.height = target.height;
  const ctx = edge.getContext("2d")!;
  ctx.translate(width, offsetY);
  ctx.scale(-scale, scale);
  ctx.drawImage(source, fromX - width / scale, 0, width / scale, source.height,
    0, 0, width / scale, source.height);
  ctx.resetTransform();
  const fade = ctx.createLinearGradient(0, 0, width, 0);
  fade.addColorStop(0, "black");
  fade.addColorStop(1, "transparent");
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, edge.height);
  const dest = target.getContext("2d")!;
  dest.save();
  dest.resetTransform();
  // Remove the matching fraction of the incoming panel, including its sky.
  dest.globalCompositeOperation = "destination-out";
  dest.fillStyle = fade;
  dest.translate(toX, 0);
  dest.fillRect(0, 0, width, target.height);
  dest.globalCompositeOperation = "lighter";
  dest.drawImage(edge, 0, 0);
  dest.restore();
}

function finishTerrainJoins() {
  for (const i of [bridgeIndex + 1, bridgeIndex + 1 + fieldArt.length,
    route.length - 2, route.length - 1]) {
    const scene = route[i];
    const prev = route[i - 1];
    const target = backgrounds.get(scene.art) as HTMLCanvasElement;
    const source = backgrounds.get(prev.art) as HTMLCanvasElement;
    const scale = target.width / source.width;
    const offset = scene.footY - scale * prev.footY;
    blendEdge(target, source, 0, source.width, offset, scale, Math.round(target.width * 0.032));
  }
}

// All paths stay within open water. The world coordinates below use the same
// 900 × 300 frame as the moving mill, cascades and ducks.
const crossings = {
  headland: { art: "sailboat", from: 550, to: 780, y: 131, height: 16, seconds: 38, phase: 0.25 },
  springhead: { art: "sailboat", from: 722, to: 818, y: 100, height: 11, seconds: 33, phase: 0.14 },
  brook: { art: "ferry", from: 611, to: 371, y: 106, height: 12, seconds: 40, phase: 0.38 },
  ruins: { art: "sailboat", from: 605, to: 810, y: 107, height: 18, seconds: 45, phase: 0.09 },
};

function shipping(ctx: CanvasRenderingContext2D, seconds: number, art: keyof typeof crossings) {
  const lane = crossings[art];
  for (let i = 0; i < 15; i++) {
    const t = (seconds * 0.62 + i * 0.419) % 1;
    const x = lane.from + (lane.to - lane.from) * (i + t) / 16;
    const y = lane.y - 6 + (i * 7 % 13);
    ctx.fillStyle = "#e9ffff";
    ctx.globalAlpha = pulse(t, 0.82);
    ctx.fillRect(Math.round(x), y, 1 + i % 6, 1);
  }
  ctx.globalAlpha = 1;
  drawBoat(ctx, seconds, lane, 8);
  if (art === "brook") {
    // Short double flash from the beacon at the entrance to the harbour.
    const t = seconds % 6;
    glint(ctx, 253, 81, 7 * (pulse(t, 0.8) + pulse(t - 1.1, 0.5)), "#ffdf66");
  }
}

// The mill and butterflies use native meadow pixels, with the road at y=470.
function meadow(ctx: CanvasRenderingContext2D, seconds: number) {

  // Smoke from the shepherd's cottage drifts across the first part of this view.
  if (season === "winter" || season === "autumn") {
    ctx.save();
    ctx.fillStyle = "#f7f7ff";
    for (let i = 0; i < 8; i++) {
      const t = (seconds / 5 + i / 8) % 1;
      ctx.globalAlpha = 0.62 * (1 - t);
      ctx.fillRect(Math.round(99 + 27 * t + 3 * Math.sin(t * 11)), Math.round(68 - 46 * t), 4 + t * 8, 5);
    }
    ctx.restore();
  }
  ctx.translate(-900 * millOffset / fieldSpan, 0);
  herd(ctx, "meadow", seconds);
  drawBoat(ctx, seconds, coastalSail);
  ctx.scale(900 / 2172, 300 / 724);
  ctx.save();
  ctx.translate(1533, 180);
  ctx.rotate(0.68 + seconds * Math.PI / 16);
  for (let blade = 0; blade < 4; blade++) {
    // Oak spars and sunlit linen panels with a blue stripe at the tip.
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#382843";
    ctx.fillRect(-5, -134, 10, 134);
    ctx.fillRect(1, -132, 26, 98);
    ctx.fillStyle = "#9c562a";
    ctx.fillRect(-3, -133, 6, 130);
    ctx.fillStyle = "#f0ad57";
    ctx.fillRect(-3, -132, 2, 125);
    ctx.fillStyle = "#ffefc4";
    ctx.fillRect(5, -130, 20, 94);
    ctx.fillStyle = "#4870b2";
    ctx.fillRect(5, -123, 20, 6);
    for (let y = -130; y < -36; y += 16) {
      ctx.fillStyle = "#a86b42";
      ctx.fillRect(2, y, 26, 2);
      ctx.fillStyle = "#fffef4";
      ctx.fillRect(5, y + 2, 19, 4);
    }
  }
  for (const [r, color] of millHub) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (season === "winter" || season === "autumn") return;
  for (const [x, y, color] of butterflies) {
    const t = seconds + x;
    const px = Math.round(x + 39 * Math.sin(t * 0.82) + 12 * Math.sin(t * 1.7));
    const py = Math.round(y + 11 * Math.sin(t * 2.7) + 22 * Math.cos(t));
    const wing = Math.round(3 + Math.sin(t * 19) * 2);
    ctx.fillStyle = "#483049";
    ctx.fillRect(px - 1, py - 2, 3, 7);
    ctx.fillStyle = color;
    ctx.fillRect(px - wing - 1, py - 4, wing, 6);
    ctx.fillRect(px + 2, py - 4, wing, 6);
  }
}

const millHub = [[14, "#39223b"], [11, "#b9672b"], [8, "#ffd676"], [5, "#564050"]] as const;
const butterflies = [[554, 416, "#ffcb36"], [960, 394, "#ff9370"], [1810, 425, "#fff7aa"]] as const;
const coastalSail = {
  art: "sailboat", from: 253, to: 316, y: 172, height: 9, seconds: 40, phase: 0.2,
};

// Lip centre, width, waterline and horizontal travel in native valley pixels.
// A negative drift carries the water left; the middle tiers stop at the next ledge.
const cascades = [
  [699, 211, 65, 392, 44],
  [931, 266, 57, 342, 16],
  [1061, 323, 51, 396, 12],
  [1180, 311, 54, 395, 24],
  [1470, 260, 68, 345, -28],
  [1654, 304, 77, 351, -17],
  [1597, 358, 90, 433, -16],
  [1574, 551, 34, 580, -10],
  [1488, 558, 22, 585, 9],
  [1533, 619, 44, 709, 14],
  [1613, 618, 30, 675, 12],
] as const;

function valley(ctx: CanvasRenderingContext2D, seconds: number) {
  ctx.scale(900 / 2172, 300 / 724);
  for (const [x, top, width, bottom, drift] of cascades) {
    const drop = bottom - top;
    const duration = Math.sqrt(drop / 340);
    if (season === "winter") {
      const shine = pulse((seconds + x) % 4.7, 0.8);
      glint(ctx, x + drift * 0.6, top + drop * 0.35, 6 * shine, "#b4edff");
      continue;
    }
    // Follow parabolic streams and lengthen the highlights as they accelerate.
    for (let i = 0; i < 22; i++) {
      const t = (seconds / duration + i * 0.618 + x * 0.13) % 1;
      const across = ((i * 17) % 23) / 23 - 0.5;
      const px = x + across * width * (1 - t * 0.45) + drift * t;
      const py = top + drop * t * t;
      ctx.fillStyle = i % 3 ? "#ffffff96" : "#77deffad";
      ctx.fillRect(Math.round(px), Math.round(py), i % 3 ? 2 : 3, 2 + Math.floor(13 * t));
    }
    ctx.fillStyle = "#edffffce";
    for (let i = 0; i < 13; i++) {
      const t = (seconds * 1.9 + i * 0.382 + x) % 1;
      const px = x + drift + (i / 6 - 1) * (width * 0.3 + t * 30);
      const py = bottom - t * (1 - t) * (22 + (i % 5) * 11);
      ctx.fillRect(Math.round(px), Math.round(py), 3, 3);
    }
  }
  for (let i = 0; i < 26; i++) {
    const t = (seconds * 0.76 + i * 0.618) % 1;
    const x = 1060 + (i * 137) % 346;
    const y = 417 + (i * 17) % 36;
    ctx.fillStyle = "#edffff";
    ctx.globalAlpha = pulse(t, 1);
    ctx.fillRect(Math.round(x - t * 18), y, 3 + (i % 11), 2);
  }
  ctx.globalAlpha = 1;
}

// The family turns in a shallow loop, with the ducklings following the same wake.
function ducks(ctx: CanvasRenderingContext2D, seconds: number) {
  for (let i = 0; i < 3; i++) {
    const angle = (seconds - i * 1.75) * Math.PI / 23;
    const x = 843 + 300 * Math.sin(angle);
    const y = 349 + 39 * Math.tanh(3.5 * Math.cos(angle)) + 2 * Math.sin(seconds * 3 - i);
    const scale = i ? 1.55 : 2.65;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(Math.cos(angle) > 0 ? scale : -scale, scale);
    ctx.fillStyle = "#15689599";
    ctx.fillRect(-9, 0, 16, 2);
    ctx.fillStyle = "#dcffff";
    ctx.fillRect(-13, 0, 20, 0.65);
    ctx.fillRect(-16 - Math.sin(angle * 25) * 3, 1.5, 9, 0.65);
    ctx.fillStyle = i ? "#be722d" : "#416a94";
    ctx.fillRect(-6, -4, 12, 4);
    ctx.fillRect(2, -9, 5, 6);
    ctx.fillStyle = i ? "#ffe268" : "#ffffec";
    ctx.fillRect(-8, -5, 3, 2);
    ctx.fillRect(-6, -4, 12, 3);
    ctx.fillRect(-4, -5, 8, 2);
    ctx.fillRect(3, -8, 3, 6);
    ctx.fillRect(2, -9, 5, 4);
    ctx.fillRect(3, -10, 3, 1);
    ctx.fillStyle = i ? "#ffb639" : "#bccce4";
    ctx.fillRect(-5, -3, 6, 1);
    ctx.fillStyle = "#ff9325";
    ctx.fillRect(7, -7, 3, 1.5);
    ctx.fillStyle = "#28263e";
    ctx.fillRect(5, -8, 1, 1);
    ctx.restore();
  }
}

function lake(ctx: CanvasRenderingContext2D, seconds: number) {
  ctx.scale(900 / 2172, 300 / 724);
  const frozen = season === "winter";
  for (let i = 0; i < 36; i++) {
    const x = 367 + (i * 233) % 937;
    const y = 292 + (i * 37) % 92;
    const phase = (seconds * (frozen ? 0.3 : 0.6) + i * 0.618) % 1;
    if (frozen || i % 6 === 0) {
      glint(ctx, x, y, 5 * pulse(phase, 0.44), "#c3f7ff");
    } else {
      ctx.fillStyle = "#edffff";
      ctx.globalAlpha = 0.8 * pulse(phase, 1);
      ctx.fillRect(Math.round(x + phase * 21), y, 5 + (i % 13), 2);
      ctx.globalAlpha = 1;
    }
  }
  if (!frozen) ducks(ctx, seconds);
}

// Keep the distant sail in the open water between the trunk and citrus leaves.
const gardenBoat = {
  art: "sailboat",
  from: 759,
  to: 825,
  y: 156,
  height: 11,
  seconds: 42,
  phase: 0.45,
};
function gardenSail(ctx: CanvasRenderingContext2D, seconds: number) {
  ctx.beginPath();
  ctx.rect(767, 142, 50, 17);
  ctx.clip();
  drawBoat(ctx, seconds, gardenBoat, 4);
}

function drawBoat(
  ctx: CanvasRenderingContext2D,
  seconds: number,
  boat: (typeof passages)[number],
  fadeRate = 26,
) {
  const fraction = (seconds / boat.seconds + boat.phase) % 1;
  const x = boat.from + (boat.to - boat.from) * fraction;
  const facing = Math.sign(boat.to - boat.from);
  const img = images.get(boat.art)!;
  const width = (boat.height * img.width) / img.height;
  const bob = Math.sin(seconds * 1.9 + boat.phase * 14) * boat.height * 0.035;
  ctx.save();
  ctx.translate(x, boat.y + bob);
  ctx.scale(facing, 1);
  ctx.globalAlpha = Math.min(1, fraction * fadeRate, (1 - fraction) * fadeRate);
  ctx.fillStyle = "#c7f3fc";
  ctx.fillRect(-width * 0.82, -0.3, width * 0.63, 0.7);
  ctx.drawImage(img, -width / 2, -boat.height, width, boat.height);
  ctx.restore();
}

// One smooth gesture, with a quiet interval before the next one.
function pulse(t: number, length: number) {
  return t < 0 || t >= length ? 0 : Math.sin(Math.PI * t / length) ** 2;
}

function glint(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  const r = Math.round(radius);
  if (r < 1) return;
  x = Math.round(x);
  y = Math.round(y);
  ctx.fillStyle = color;
  ctx.fillRect(x - r, y, r * 2 + 1, 1);
  ctx.fillRect(x, y - r, 1, r * 2 + 1);
  ctx.fillStyle = "#fffce3";
  ctx.fillRect(x - 1, y - 1, 3, 3);
}

// Roof ridges that cross a panel boundary belong to the same roof.
// Coordinates use a 600-unit wide street and y=0 at the top of the painted walls.
function roof(ctx: CanvasRenderingContext2D, left: number, right: number, rise: number) {
  const winter = season === "winter";
  const tiles = winter ? ["#edfaff", "#b9d9fc", "#8fb3ec"] : ["#5484fa", "#2451be", "#14358e"];
  for (let y = -rise; y < 4; y += 2) {
    const inset = (4 - y) * 1.4;
    const x = Math.round(left + inset);
    const width = Math.round(right - inset) - x;
    ctx.fillStyle = tiles[(y + rise) % 6 === 0 ? 0 : 1];
    ctx.fillRect(x, y, width, 2);
    ctx.fillStyle = tiles[2];
    for (let j = x + 4; j < x + width; j += 8) ctx.fillRect(j, y, 1, 2);
  }
  const center = Math.round((left + right) / 2);
  ctx.fillStyle = "#f9deac";
  ctx.fillRect(left + rise * 1.4, -rise - 2, right - left - rise * 2.8, 2);
  for (const x of right - left > 190 ? [center - 54, center, center + 54] : [center]) {
    ctx.fillStyle = "#213366";
    ctx.fillRect(x - 10, -13, 22, 17);
    ctx.fillStyle = "#f2d4a4";
    ctx.fillRect(x - 9, -14, 18, 17);
    ctx.fillStyle = "#243464";
    ctx.fillRect(x - 6, -12, 12, 14);
    ctx.fillStyle = "#fff3c7";
    ctx.fillRect(x - 1, -12, 2, 14);
    ctx.fillRect(x - 6, -7, 12, 2);
    for (let j = 0; j < 10; j++) {
      ctx.fillStyle = tiles[2];
      ctx.fillRect(x - j - 3, j - 23, 2 * j + 6, 3);
      ctx.fillStyle = "#fff8de";
      ctx.fillRect(x - j, j - 21, 2 * j + 1, 1);
    }
    glint(ctx, x, -24, 3, "#ffbe46");
  }
  ctx.fillStyle = "#273766";
  ctx.fillRect(left, 4, right - left, 3);
  ctx.fillStyle = "#fff6e3";
  ctx.fillRect(left, 7, right - left, 2);
}

// Keep the upper festival flags. A timber hall backs the row of stalls below.
function marketHall(ctx: CanvasRenderingContext2D) {
  const quay = backgrounds.get("quay")!;
  const alley = backgrounds.get("alley")!;
  ctx.save();
  ctx.translate(720, 139);
  ctx.clip(new Path2D("M-131 74 L0 0 130 88 116 100 102 92 102 184 -100 184 -100 94 -120 96 Z"));
  ctx.drawImage(quay, 37, 40, 374, 310, -131, 0, 261, 184);
  ctx.drawImage(alley, 65, 235, 316, 257, -97, 77, 194, 107);
  ctx.restore();
}

// The hillside rises behind the fountain. Preserve the spray, clock and foreground planters.
function hillGarden(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(420, 0);
  ctx.clip(new Path2D("M155 208 L206 158 245 166 261 190 255 220 253 249 230 257 223 307 207 306 210 279 184 269 160 275 155 255 Z"));
  ctx.drawImage(backgrounds.get("lake")!, 1190, 105, 300, 167, 151, 155, 237, 155);
  ctx.restore();
}

// Behind the cypress and the terrace, the path now ends in a small garden pavilion.
function courtyard(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.clip(new Path2D("M620 135 L701 87 708 45 724 45 732 86 813 133 809 150 771 173 767 231 744 236 738 315 689 315 687 265 669 260 669 212 658 128 646 199 636 193 Z"));
  ctx.drawImage(backgrounds.get("lake")!, 1470, 20, 344, 393, 609, 45, 222, 270);
  // A shaded garden inside the arch instead of another bright blue opening.
  ctx.clip(new Path2D("M691 265 V203 Q693 176 717 177 Q746 178 745 205 V265 L724 258 707 262 Z"));
  ctx.drawImage(backgrounds.get("homes")!, 1210, 17, 130, 145, 690, 174, 58, 95);
  ctx.restore();
}

function cutout(source: CanvasImageSource, x: number, y: number,
  width: number, height: number, outline: string) {
  const detail = document.createElement("canvas");
  detail.width = width;
  detail.height = height;
  const ctx = detail.getContext("2d")!;
  ctx.save();
  ctx.clip(new Path2D(outline));
  ctx.drawImage(source, -x, -y);
  ctx.restore();
  return detail;
}

const townTop = 500;
let street: HTMLCanvasElement;
function buildStreet() {
  street = document.createElement("canvas");
  street.width = streetWidth + span;
  street.height = townTop + 142;
  const ctx = street.getContext("2d")!;
  ctx.translate(0, townTop);

  const alley = backgrounds.get("alley")!;
  // Tile and cornice samples contain no dormers. The full roof follows the
  // perspective of each individual facade, in a 1000-unit-wide source frame.
  const sample = (x: number, y: number, w: number, h: number) => {
    const tile = document.createElement("canvas");
    tile.width = w;
    tile.height = h;
    tile.getContext("2d")!.drawImage(alley, x, y, w, h, 0, 0, w, h);
    return ctx.createPattern(tile, "repeat")!;
  };
  const slate = sample(1622, 77, 43, 23);
  const eave = sample(1622, 129, 43, 13);
  const stone = sample(1630, 159, 28, 23);
  function finishRoof(x: number, y: number, width: number, slope: number, rise: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(1, slope, 0, 1, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, Math.max(0, -y - slope * width + 1));
    ctx.lineTo(0, Math.max(0, -y + 1));
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = stone;
    ctx.fillRect(0, 0, width, Math.max(-y, -y - slope * width, 0) + 2);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(-2, 2);
    ctx.lineTo(rise * 0.68, -rise);
    ctx.lineTo(width - rise * 0.48, -rise * 0.9);
    ctx.lineTo(width + 2, 2);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.scale(0.48, 0.48);
    ctx.fillStyle = slate;
    ctx.fillRect(-5, -rise / 0.48, (width + 5) / 0.48, (rise + 3) / 0.48);
    ctx.restore();
    ctx.scale(0.48, 0.48);
    ctx.fillStyle = eave;
    ctx.fillRect(-4, 0, (width + 4) / 0.48, 12);
    ctx.restore();
  }

  // Give the corner buildings a side facing the cross street. The alley
  // contains a complete wall with an intact eave, windows and shop entrance.
  function cornerWall(x: number, nearTop: number, width: number, rise: number) {
    for (let column = 0; column < width; column++) {
      const t = column / (width - 1);
      const sx = 1130 + 214 * t;
      const sy = 228 - 71 * t;
      const sourceFoot = 422 + 35 * t;
      const top = nearTop + (1 - t) * rise;
      const bottom = -15 + 13 * t;
      ctx.drawImage(alley, sx, sy, 214 / width, sourceFoot - sy,
        x - width + column, top, 1, bottom - top);
    }
  }

  for (const block of blocks) {
    const { art, from, to, x, end, foot } = block;
    const img = backgrounds.get(art)!;
    if (art === "market") cornerWall(x, -foot - 35, 108, 54);
    if (art === "square") cornerWall(x, -foot - 45, 83, 62);
    if (art === "homes") cornerWall(x, -foot - 10, 104, 39);
    ctx.save();
    ctx.translate(x, -foot);
    ctx.scale((end - x) / (to - from), 1);
    ctx.save();
    ctx.translate(-from, 0);
    ctx.scale(img.width / 1000, img.width / 1000);
    if (art === "quay") {
      const tree = backgrounds.get("pasture")!;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-42, 19);
      ctx.quadraticCurveTo(8, -66, 91, -27);
      ctx.quadraticCurveTo(134, -19, 155, 14);
      ctx.lineTo(120, 30);
      ctx.lineTo(0, 39);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(tree, 119, 10, 491, 140, -42, -36, 197, 72);
      ctx.restore();
    }
    if (art === "market") {
      finishRoof(from * 1000 / img.width, -24, 190, 0.26, 30);
      finishRoof(757, 10, to * 1000 / img.width - 757, -0.015, 32);
    }
    if (art === "square") finishRoof(from * 1000 / img.width, -31, 181, 0.34, 28);
    if (art === "homes") finishRoof(from * 1000 / img.width, -7, 184, 0.32, 24);
    ctx.restore();
    ctx.drawImage(img, from, 0, to - from, img.height, 0, 0, to - from, img.height);
    ctx.translate(-from, 0);
    if (art === "market") marketHall(ctx);
    if (art === "homes") courtyard(ctx);
    if (art === "square") hillGarden(ctx);
    ctx.restore();
  }
  // Offset the joints of the waterfront masonry from the building corners.
  ctx.save();
  ctx.translate(streetWidth, -357);
  ctx.scale(span / 1000, 497 * alley.width / (1000 * alley.height));
  finishRoof(0, -24, 166, 0.38, 32);
  ctx.restore();
  cornerWall(streetWidth, -393, 117, 58);
  ctx.drawImage(alley, streetWidth, -357, span, 497);
  const stones = ["market", "homes", "quay", "square", "market", "homes"];
  for (const [i, key] of stones.entries()) {
    const wall = backgrounds.get(key)!;
    const top = key === "market" || key === "quay" ? 374 : 379;
    const width = 1072;
    ctx.drawImage(wall, 90 + i * 25, top, width, 512 - top, i * width, 6, width, 135);
  }
  flowers(ctx, 1393, -375, -0.64);
  flowers(ctx, streetWidth + 4, -351, 0.78);

  // The street is cached once per season. Only the moving details need to redraw.
  for (const { art } of blocks) backgrounds.delete(art);
  backgrounds.delete("alley");
}

function gateRoof(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#887993";
  ctx.fillRect(-8, -28, 60, 32);
  ctx.fillStyle = "#efe0d2";
  ctx.fillRect(-5, -26, 52, 27);
  ctx.fillStyle = "#8d818e";
  for (let x = -4; x < 46; x += 14) ctx.fillRect(x, -16, 5, 12);
  ctx.translate(0, -30);
  roof(ctx, -16, 60, 22);
}

// Draw the trailing flowers outside the bounds of their host buildings.
function flowers(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  const market = backgrounds.get("market")!;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, Math.abs(scale));
  ctx.clip(new Path2D("M-57 26 L-19 11 -15 4 33 16 48 41 62 40 56 58 66 84 52 95 35 82 24 124 20 130 30 124 54 144 48 176 30 190 20 246 12 187 -3 171 -52 159 -51 141 -25 116 6 140 20 75 -5 58 -38 88 -29 66 -46 64 Z"));
  ctx.drawImage(market, 1088, 0, 140, 255, -62, 0, 140, 255);
  ctx.restore();
}

function skyTraffic(ctx: CanvasRenderingContext2D, width: number, camera: number, w: number, top: number, seconds: number) {
  const period = (route.length + 2) * width;
  const wrap = (world: number) => ((world + width) % period + period) % period - width;
  ctx.save();
  for (let i = 0; i < 13; i++) {
    const cloud = images.get(i % 3 ? "cloud-wisp" : "cloud-bank")!;
    const cw = width * (0.18 + 0.10 * Math.sin(i * 13));
    const x = wrap((i * route.length / 13 + 0.25 + seconds * (0.009 + (i % 3) * 0.002)) * width) - camera;
    if (x < -cw || x > w) continue;
    ctx.globalAlpha = 0.65;
    const ch = cw * cloud.height / cloud.width;
    ctx.drawImage(cloud, x, (top - ch) * (0.16 + 0.78 * Math.cos(i * 7) ** 2), cw, ch);
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 5; i++) {
    const lead = wrap((1.2 + i * 3.4 - seconds * 0.11) * width) - camera;
    if (lead < -width || lead > w) continue;
    for (let j = 0; j < 3; j++) {
      const x = Math.round(lead + j * width * 0.047);
      const y = Math.round(top * (0.68 + 0.13 * Math.sin(seconds + i * 2 + j) + j * 0.085));
      const wing = Math.round(Math.sin(seconds * 6 + j * 2) * 2);
      ctx.fillStyle = "#263766";
      ctx.fillRect(x - 2, y, 4, 1);
      ctx.fillStyle = "#fffefa";
      for (const side of [-1, 1]) {
        ctx.fillRect(x + side * 2 - 1, y - 1, 2, 1);
        ctx.fillRect(x + side * 4 - 1, y - 1 + Math.round(wing / 2), 2, 1);
        ctx.fillRect(x + side * 5, y - 1 + wing, 1, 1);
      }
    }
  }
  ctx.restore();
}

export class Harbor {
  private player?: number;
  private camera = 0;
  private skyFactor = 1;
  private pixelRatio = 1;
  private facing = 1;
  private keys = new Set<string>();
  private cursor: Point | null = null;
  private slots = new Map<string, number>();
  /** The five adventurers by slot, plus any further ones while their sessions last. */
  private party = new Map<number, Companion>();
  private folk = residents();
  private roamAt = 0;
  private manualAt = 0;
  private heading = 1;
  private linger = 0;
  private stride = 0;
  private action: keyof typeof duration | null = null;
  private elapsed = 0;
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
    this.skyFactor = view.options.mode === "window" ? 1
      : view.options.size === "large" ? 1.5 : view.options.size === "medium" ? 1.25 : 1;
    const dot = Math.min(view.dot / window.devicePixelRatio, width / 920);
    const height = native
      ? window.innerHeight
      : Math.min(window.innerHeight, 84 * this.skyFactor * dot);
    this.pixelRatio = window.devicePixelRatio;
    this.canvas.width = Math.round(width * this.pixelRatio);
    this.canvas.height = Math.max(1, Math.round(height * this.pixelRatio));
    this.ctx.setTransform(this.pixelRatio, 0, 0, this.pixelRatio, 0, 0);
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
    const action = code === "Space" ? "jump" : code === "KeyJ" ? "attack" : code === "KeyK" ? "skill" : null;
    if (!action && !["ArrowLeft", "ArrowRight", "KeyA", "KeyD", "ShiftLeft", "ShiftRight"].includes(code))
      return false;
    if (action && down && !this.keys.has(code) && !this.action) {
      this.action = action;
      this.elapsed = 0;
    }
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    return true;
  }
  rest() {
    this.action = null;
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
      w = this.canvas.width / this.pixelRatio,
      h = this.canvas.height / this.pixelRatio;
    const dt = limit((now - this.previous) / 1000, 0, 0.09);
    this.previous = now;
    // Keep the whole mill in view on wide strips by showing more of the route.
    const base = Math.round(this.canvas.height / this.skyFactor) / this.pixelRatio;
    // Leave a flight path above the treeline while preserving the panorama aspect ratio.
    const sceneWidth = Math.ceil(Math.max(w / route.length, base * 2.8));
    const unit = Math.min(base, w / 2.9);
    const foot = h - base + Math.round(base * 0.84);
    const size = Math.round(Math.max(12, unit * 0.28, Math.min(42, unit * 0.36)));
    let direction =
      Number(this.keys.has("ArrowRight") || this.keys.has("KeyD")) -
      Number(this.keys.has("ArrowLeft") || this.keys.has("KeyA"));
    const p = this.cursor;
    let dash = false;
    if (!direction && p && p.y >= 0 && p.y < h) ({ direction, run: dash } = steer(p.x, w));
    this.elapsed += dt;
    if (this.action && this.elapsed >= duration[this.action]) this.action = null;
    const running = dash || this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    if (this.action === "attack" || this.action === "skill") direction = 0;
    // Start within the first three town panels.
    const start = Math.min(2, Math.round((w * 0.45) / sceneWidth - 0.2)) + 0.2;
    const before = this.player ?? Math.min(start, (w * 0.7) / sceneWidth);
    let speed = running ? 1.56 : 0.9;
    let stop: number | undefined;
    if (direction || this.action) this.manualAt = now;
    // Sightseeing resumes a moment after the last manual input.
    else if (view.options.stroll && now - this.manualAt > 4000) {
      if (this.linger > 0) this.linger -= dt;
      else {
        ({ stop, heading: this.heading } = viewpoint(before, this.heading, route.length,
          Math.max(1, Math.round(w / sceneWidth / 3))));
        direction = this.heading;
        speed = 0.45;
      }
    }
    let next = before + (direction * dt * unit * speed) / sceneWidth;
    if (stop !== undefined && (stop - next) * direction <= 0) {
      next = stop;
      this.linger = 11;
    }
    this.player = limit(next, size / sceneWidth, route.length - size / sceneWidth);
    const moving = this.player !== before;
    if (this.action || moving) this.stoppedAt = now;
    if (moving) {
      this.facing = direction;
      this.stride += dt * Math.min(1, speed / 0.9);
    } else this.stride = 0;
    const sheet = images.get("motions")!;
    const playerX = this.player * sceneWidth;
    this.camera = cameraStart(this.camera, this.player, w / sceneWidth, route.length);
    const camera = Math.round(this.camera * sceneWidth);
    const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, foot - sceneWidth * 0.105));
    sky.addColorStop(0, "#426fd0");
    sky.addColorStop(0.65, "#378cf6");
    sky.addColorStop(1, "#76d9fa");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    skyTraffic(ctx, sceneWidth, camera, w, Math.max(1, foot - sceneWidth * fieldFoot / fieldSpan), now / 1000);
    if (camera < bridgeIndex * sceneWidth) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.translate(-camera, foot);
      ctx.scale(sceneWidth / span, sceneWidth / span);
      ctx.drawImage(street, 0, -townTop);
      for (const block of blocks) {
        if (block.end * sceneWidth / span < camera || block.x * sceneWidth / span > camera + w) continue;
        ctx.save();
        ctx.translate(block.x, -block.foot);
        ctx.scale((block.end - block.x) / (block.to - block.from), 1);
        ctx.translate(-block.from, 0);
        if ("motion" in block) block.motion(ctx, now / 1000);
        townDetail(ctx, block.art, now / 1000, season === "winter");
        ctx.restore();
      }
      ctx.translate(streetWidth, -357);
      ctx.scale(span / 900, 497 / 300);
      townDetail(ctx, "alley", now / 1000, season === "winter");
      gardenSail(ctx, now / 1000);
      ctx.restore();
    }
    for (let i = bridgeIndex; i < route.length; i++) {
      const scene = route[i];
      const x = i * sceneWidth - camera;
      if (x >= w || x + sceneWidth <= 0) continue;
      const img = backgrounds.get(scene.art)!;
      const scale = sceneWidth / img.width;
      const y = Math.round(foot - scene.footY * scale);
      // Downsample scenery separately so the small strip keeps its fine lines.
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, x, y, sceneWidth, Math.round(img.height * scale));
      if (scene.art === "grove" && y > -sceneWidth * 0.065) {
        ctx.save();
        ctx.translate(x, y);
        treetops(ctx, sceneWidth);
        ctx.restore();
      }
      ctx.imageSmoothingEnabled = false;
      if (scene.animate || scene.art in crossings) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, 0, sceneWidth, h);
        ctx.clip();
        ctx.translate(x, y);
        ctx.scale((img.width * scale) / 900, (img.height * scale) / 300);
        if (Object.hasOwn(crossings, scene.art))
          shipping(ctx, now / 1000, scene.art as keyof typeof crossings);
        outdoorDetails(ctx, scene.art, now / 1000, season === "winter");
        scene.animate?.(ctx, now / 1000);
        ctx.restore();
      }
    }

    // The oak straddles the lake and the falls. Draw it even if its trunk is off-screen.
    const shore = (route.length - 1) * sceneWidth - camera;
    if (shore < w + 0.17 * sceneWidth) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.translate(shore, foot - sceneWidth * 470 / 2172);
      ctx.drawImage(shoreCrown, 0.125 * sceneWidth, -0.041 * sceneWidth,
        0.256 * sceneWidth, 0.084 * sceneWidth);
      ctx.drawImage(shoreCrown, -0.218 * sceneWidth, -0.079 * sceneWidth,
        0.437 * sceneWidth, 0.139 * sceneWidth);
      ctx.restore();
    }

    const bridgeX = bridgeIndex * sceneWidth - camera;
    if (bridgeX > -sceneWidth && bridgeX < w + sceneWidth) {
      const y = Math.round(foot - route[bridgeIndex].footY * sceneWidth / backgrounds.get("bridge")!.width);
      ctx.save();
      ctx.translate(bridgeX, y);
      ctx.scale(sceneWidth / 600, sceneWidth / 600);
      gateRoof(ctx);
      ctx.restore();
    }

    // Foreground masonry masks inhabitants while the road, camera and sea keep moving.
    const gate = new Path2D();
    const gateScale = sceneWidth / 2172;
    const gateLeft = bridgeX - 640 * gateScale;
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
    // Sessions call their adventurers to the leader. The rest live in town.
    const visible = new Map(view.dogs.filter((s) => !s.away).map((s) => [this.slots.get(s.id)!, s]));
    const slots = [...new Set([...roles.keys(), ...visible.keys(), ...this.party.keys()])];
    const body = size / sceneWidth;
    // Lanes widen on a long strip and close up in a small window.
    const spacing = limit((0.8 * w) / size / (visible.size + 2), 1.05, 2.4);
    const trail = {
      leader: this.player, heading: moving ? direction : 0, pace: moving ? (unit * speed) / sceneWidth : 0,
      body, spacing, walk: (unit * 0.9) / sceneWidth, run: (unit * 1.56) / sceneWidth,
      // Resting spots stay on screen.
      min: Math.max(0, this.camera) + body,
      max: Math.min(route.length, this.camera + w / sceneWidth) - body,
    };
    for (const r of this.folk) stir(r, dt, trail);
    promenade(ctx, sheet, this.folk, now / 1000, sceneWidth, camera, foot, size, bridgeIndex - 1);
    const loose: Companion[] = [];
    const cast = slots.map(slot => {
      const address = (slot % roles.length) + 0.5 + Math.floor(slot / roles.length) * 0.2;
      let c = this.party.get(slot);
      if (!c) {
        c = {
          x: address, lane: -1, home: address, facing: 1, gait: "idle", stride: 0,
          trailing: 0, placed: false, settled: 0, shift: 0, room: 0,
        };
        this.party.set(slot, c);
      }
      return { slot, c, address, s: visible.get(slot) };
    });
    const crew = cast.map(({ c }) => c);
    for (const { c, s } of cast) if (s && c.lane < 0) c.lane = emptyLane(crew);
    for (const { slot, c, address, s } of cast) {
      const [name, , , scale] = roles[slot % roles.length];
      const doing = s?.doing ?? "idle";
      const idle = doing === "idle";
      if (!idle && c.shift) {
        c.x += c.shift;
        c.shift = 0;
      }
      if (s) follow(c, trail, dt, crew);
      else retire(c, trail, dt, crew);
      const t = now / 1000 + slot * 2.71;
      const sh = Math.round(size * scale * 0.94);
      // At a spot of their own, rest for a few seconds and then practise away from the leader.
      const routine = practice(c.settled + 13 + (slot % 5) * 1.2);
      const practising = idle && (c.placed || !s) && c.settled > 0;
      const away = s && c.x < this.player ? -1 : 1;
      const between = routine.action === "idle" && !routine.offset;
      // Measure the free space only between routines, so a walk never changes length midway.
      if (!practising || between) {
        c.room = elbowRoom(c, crew, s ? trail : { ...trail, min: 0, max: route.length, spacing: 9 }, away);
        c.home = address + haunt(slot, now / 1000) * body;
      }
      c.shift = practising ? (away * routine.offset * c.room * sh) / sceneWidth : 0;
      if (s && c.settled > 2 && doing !== "wait" && (!practising || between))
        loose.push(c);
      // Adventurers beyond the five leave once they are back in town.
      if (!s && slot >= roles.length && c.settled > 0) this.party.delete(slot);
      const x = (c.x + c.shift) * sceneWidth - camera;
      if (x < -size * 2 || x > w + size * 2) continue;
      const shade = passageDepth((x - gateLeft) / gateScale);
      ctx.filter = shade > 0 ? `brightness(${1 - shade * 0.46}) saturate(${1 - shade * 0.22})` : "none";
      const feet = foot - Math.round(unit * 0.003);
      const acting = idle || c.gait !== "idle";
      const facing = practising ? away * routine.facing : c.facing;
      const beat = t % (2.4 + (slot % 5) * 0.31);
      let tilt = 0, lift = 0;
      let height = sh + Math.round(Math.sin(t * 2.6) * sh * 0.013);
      if (acting) {
        if (c.gait !== "idle") lift = animate(ctx, sheet, name, c.gait, c.stride, x, feet, sh, facing);
        // Without room to walk, the practice stays on the spot.
        else lift = animate(ctx, sheet, name,
          !practising || (routine.action === "walk" && !c.room) ? "idle" : routine.action,
          practising ? routine.time : t, x, feet, sh, facing);
        height = sh;
      } else if (doing === "wait") {
        // A double hop, followed by a longer pause.
        lift = sh * (0.09 * pulse(beat, 0.36) + 0.05 * pulse(beat - 0.4, 0.3));
      } else if (doing === "think") {
        tilt = -0.065 * pulse(beat, 1.9);
      } else if (doing === "work") {
        switch (name) {
          case "dwarf": // Two short pushes against the haft.
            tilt = 0.08 * (pulse(beat, 0.52) + pulse(beat - 0.6, 0.52));
            height -= Math.round(sh * tilt * 0.5);
            break;
          case "archer":
            tilt = -0.055 * pulse(beat, 1.4) + 0.04 * pulse(beat - 1.4, 0.32);
            break;
          case "hero": // Lean in to read the map.
            tilt = 0.065 * pulse(beat, 2.1);
            break;
          case "thief": // Scan the horizon.
            tilt = Math.sin(beat * 3.5) * 0.045 * pulse(beat, 3.2);
            break;
          case "cleric":
            lift = sh * 0.065 * pulse(beat, 3);
            break;
        }
      }
      const base = feet - Math.round(lift);
      const sw = acting ? sh * 0.84 : this.sprite(name + "-work", x, base, height, facing, tilt);
      if (doing === "work" && !acting) {
        if (name === "cleric") {
          for (const side of [-1, 1]) {
            const rise = (beat + (side + 1) * 0.45) % 1.8;
            glint(ctx, x + side * sh * 0.32, base - sh * (0.22 + rise * 0.32),
              sh * 0.05 * pulse(rise, 1.8), "#ffe184");
          }
        } else if (name === "thief" || name === "archer") {
          const lens = name === "thief";
          glint(ctx, x + facing * sw * 0.46, base - sh * (lens ? 0.8 : 0.64),
            sh * 0.055 * pulse(beat - 1.4, 0.5), lens ? "#fff09c" : "#8bffff");
        }
      }
      if (!s) continue;
      const cy = base - height - 6 - (practising && routine.action === "skill" ? Math.round(sh * 0.27) : 0);
      ctx.fillStyle = "#243153";
      ctx.fillRect(x - 3, cy - 3, 7, 7);
      ctx.fillStyle = {
        wait: "#ffc457",
        work: "#77eedb",
        think: "#bfa8ff",
        idle: "#d8e1f2",
      }[doing];
      ctx.fillRect(x - 1, cy - 1, 3, 3);
      if (p && Math.abs(p.x - x) < sw / 2 && p.y > cy - 5 && p.y <= feet)
        hover = s;
    }
    ctx.restore();
    // The party stops where it is. One companion at a time strolls off to a spot of its own.
    if (moving) this.roamAt = now + 2500 + Math.random() * 2500;
    else if (now > this.roamAt && loose.length) {
      this.roamAt = now + 4000 + Math.random() * 5000;
      roam(loose[Math.floor(Math.random() * loose.length)], crew, trail, Math.random() < 0.7);
    }
    const action: Action = this.action ?? (moving ? running ? "run" : "walk" : "idle");
    const screenX = playerX - camera;
    const passageX = (screenX - gateLeft) / gateScale;
    const depth = passageDepth(passageX);
    // The walkway stays level through the gate. Only light and occlusion change.
    const idleTime = (now - this.stoppedAt) / 1000;
    const greet = pulse(idleTime % 8 - 2, 2.8);
    const time = this.action ? this.elapsed : moving ? this.stride : idleTime;
    const drawTraveler = () => {
      const lift = animate(ctx, sheet, "mage", action, time, screenX, foot, size, this.facing);
      // The familiar arcs over the hat to meet the staff, then glides back.
      const orbit = Math.PI * greet;
      const spiritX = Math.round(screenX - this.facing * size * (0.6 - 0.13 * depth) * Math.cos(orbit));
      const spiritY = Math.round(
        foot - size * (0.7 + 0.53 * Math.sin(orbit)) - lift * 0.55 + Math.sin(now / 570) * 3,
      );
      if (greet > 0.75)
        glint(ctx, screenX + this.facing * size * 0.33, foot - size * 0.69,
          size * 0.09 * (greet - 0.75) * 4, "#80ffff");
      const wing = Math.sin(now / 82) > 0 ? 4 : 1;
      ctx.fillStyle = "#5488bd";
      ctx.fillRect(spiritX - 3, spiritY - 2, 8, 6);
      ctx.fillStyle = "#a8ffef";
      ctx.fillRect(spiritX - 2, spiritY - 3, 6, 6);
      ctx.fillStyle = "#fff8dd";
      ctx.fillRect(spiritX - 4, spiritY - wing, 3, 3);
      ctx.fillRect(spiritX + 4, spiritY - wing, 3, 3);
    };
    ctx.save();
    ctx.clip(actors, "evenodd");
    if (depth > 0)
      ctx.filter = `brightness(${1 - depth * 0.46}) saturate(${1 - depth * 0.22})`;
    drawTraveler();
    ctx.restore();

    // Pause inside the wall to see a faint position cue. Crossing it never flashes the cue.
    if (
      !moving && !this.action &&
      now - this.stoppedAt > 450 &&
      ctx.isPointInPath(gate, screenX * this.pixelRatio, (foot - size * 0.45) * this.pixelRatio)
    ) {
      ctx.save();
      ctx.clip(gate);
      ctx.globalAlpha = 0.25 * limit((now - this.stoppedAt - 450) / 220, 0, 1);
      ctx.filter = "grayscale(1) brightness(1.4)";
      drawTraveler();
      ctx.restore();
    }
    if (p && ctx.isPointInPath(gate, p.x * this.pixelRatio, p.y * this.pixelRatio)) hover = undefined;
    if (season === "winter") {
      for (let i = 0; i < 54; i++) {
        const phase = (now / (6400 + (i % 5) * 630) + i * 0.381) % 1;
        const x = w * ((i * 0.618 + phase * 0.06) % 1) + Math.sin(phase * 8 + i) * 7;
        ctx.fillStyle = i % 2 ? "#ffffffcf" : "#eef7ff99";
        ctx.fillRect(Math.round(x), Math.round(h * phase), 2, 2);
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const phase = (now / 8200 + i * 0.207) % 1;
        const startX = i < 3 ? 270 + i * 60 : 505 + (i - 3) * 55;
        const x = gateLeft + (startX + phase * 45 + Math.sin(phase * 8 + i) * 12) * gateScale;
        const startY = i < 3 ? 165 : 265;
        const y = gateTop + (startY + phase * (425 - startY)) * gateScale;
        ctx.fillStyle = leafColors[i % 2];
        ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
      }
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
