/** `docs/mockups/export.py`가 만든 그림과 그 목록. */
import art from "./art.json";
import eraList from "./eras.json";
import type { Path, Place } from "./state";

/** 띠 높이(도트). `main.rs`의 `STRIP_DOTS`와 같아야 한다. */
export const H = 84;
/** 건물이 서는 줄. 위로는 하늘과 먼 풍경이, 아래로는 앞쪽 땅이 펼쳐진다. */
export const GY = 58;
/** `art.json`은 땅이 53번째 줄인 시안에서 뽑았다. 그만큼 내려서 쓴다. */
export const RISE = GY - 53;

export type Piece = {
  name: string;
  at: number;
  until?: number;
  x: number;
  y: number;
  w: number;
  h: number;
  src: [number, number];
  /** 밤에 켜지는 불빛 그림이 바로 아래에 있다. */
  lit?: 1;
  /** 먼 풍경. */
  back?: 1;
  /** 땅에서 앞으로 나온 도트. 음수면 뒷줄이라 흐리고, 양수면 사람들을 가리는 앞줄이다. */
  lane?: number;
  /** 이 갈림길을 골랐을 때만 선다. */
  path?: Path;
  /** 무너지는 순서. */
  breaks?: number;
  rotor?: [number, number];
  glows?: [number, number, number, string][];
  smoke?: [number, number][];
};
export type Era = {
  path: "dirt" | "stone" | "road" | null;
  city: [number, number];
  bell: number;
  spots: Record<Place, number>;
  homes: number[];
  /** 불꽃만 앱이 그리는 모닥불. [x, 바쁠 때 커지는가, 땅에서 앞으로 나온 도트] */
  fire: [number, number, number] | null;
  cargo: [number, string];
  boat: string;
  animals: [string, number, number][];
  pieces: Piece[];
  /** 강을 건너는 다리의 수. 없으면 낚시꾼도 없다. */
  crossing: number;
  folk: number;
};
type Box = [number, number, number, number, number, number];
type Art = {
  eras: Record<string, Era>;
  mountain: Pick<Piece, "x" | "y" | "w" | "h" | "src">;
  ridges: { base: number; amp: number; scale: number; phase: number[]; color: string; lit: string }[];
  trees: Record<string, Box>;
  sprites: Record<string, [number, Box[]]>;
};

export const ART = art as unknown as Art;
ART.mountain.y += RISE;
for (const box of Object.values(ART.trees)) box[5] += RISE;
/** 종이 땅에서 앞으로 나온 도트. 승인을 기다리는 신호라 늘 보이는 앞쪽에 둔다. 찻길이 있으면 이쪽 인도다. */
export const bellLane = (era: Era) => (era.path === "road" ? 18 : 9);
// 건물과 창문·굴뚝·효과가 같은 지면을 쓰도록 그림을 읽을 때 단차를 적용한다.
function terrainLane(p: Piece) {
  if (/^back\d|^tent[456]$/.test(p.name)) return -9 - Math.round(4 * Math.sin(p.x / 47) ** 2);
  if (p.name === "wall") return -14;
  if (/^(castle|palace|abbey|library|university|campus|dome)$/.test(p.name)) return -6;
  if (/^(office[13]|flat[23]|arc[13]|house[24]|mansion[24]|hut[34]|tent3)$/.test(p.name)) return -3;
  if (/^(hut[15]|house[15]|mansion[13])$/.test(p.name)) return 10;
  return p.lane;
}
for (const era of Object.values(ART.eras))
  for (const piece of era.pieces) {
    piece.lane = piece.name === "bell" ? bellLane(era) : terrainLane(piece);
    const down = RISE + (piece.lane ?? 0);
    piece.y += down;
    for (const spot of [piece.rotor, ...(piece.glows ?? []), ...(piece.smoke ?? [])]) if (spot) spot[1] += down;
  }
export const ERAS: { id: string; name: string; en: string; at: number }[] = eraList;

export type Rgb = [number, number, number];
export const rgb = (hex: string): Rgb => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
export const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Rgb;
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));

/** 자리마다 늘 같은 0~1 값. 그림을 만드는 `mockup.py`의 `noise`와 같은 식이다. */
export function noise(x: number, y: number, k = 0) {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 1442695041)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) & 1023) / 1023;
}
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16);

async function load(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
const [townImage, spriteImage] = await Promise.all([load("/town.png"), load("/sprites.png")]);

export function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
/** 도트가 적어 GPU에 맡기기보다 CPU로 그려 한 장만 올리는 편이 가볍다. 첫 호출에서 정해지므로 늘 이것으로 얻는다. */
export const pen = (canvas: HTMLCanvasElement) => canvas.getContext("2d", { willReadFrequently: true })!;

/** 건물 그림의 픽셀. 시간과 부서진 정도에 따라 색을 직접 계산한다. */
export const TOWN = (() => {
  const canvas = surface(townImage.width, townImage.height);
  const ctx = pen(canvas);
  ctx.drawImage(townImage, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
})();

/** 움직이는 것들의 그림 한 벌. 밤에는 `tint`로 어두운 벌을 만든다. */
export class Sheet {
  private canvas = surface(spriteImage.width, spriteImage.height);
  private key = "";

  constructor() {
    this.tint([1, 1, 1]);
  }

  tint(color: Rgb) {
    const fill = `rgb(${color.map((v) => Math.round(clamp(v) * 255)).join()})`;
    if (fill === this.key) return;
    this.key = fill;
    const ctx = pen(this.canvas);
    const { width, height } = this.canvas;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(spriteImage, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(spriteImage, 0, 0);
  }

  /** `x`는 왼쪽 끝, `y`는 땅에서 떨어진 도트(아래가 양수). */
  draw(ctx: CanvasRenderingContext2D, name: string, frame: number, x: number, y = 0, flip = false) {
    const [width, boxes] = ART.sprites[name];
    const [sx, sy, w, h, left, top] = boxes[frame % boxes.length];
    const at = Math.round(x);
    const line = GY + Math.round(y) + top;
    if (!flip) {
      ctx.drawImage(this.canvas, sx, sy, w, h, at + left, line, w, h);
      return;
    }
    ctx.save();
    ctx.translate(at * 2 + width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(this.canvas, sx, sy, w, h, at + left, line, w, h);
    ctx.restore();
  }
}
export const widthOf = (name: string) => ART.sprites[name][0];

/** 발밑 그림자. 땅 위 어디쯤 서 있는지 보이게 한다. */
export function shadow(ctx: CanvasRenderingContext2D, x: number, width: number, lane: number) {
  ctx.fillStyle = "rgba(24, 34, 40, 0.25)";
  ctx.fillRect(Math.round(x) + 1, GY + Math.round(lane), width - 1, 1);
}
