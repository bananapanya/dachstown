/** `docs/mockups/export.py`가 만든 그림과 그 목록. */
import art from "./art.json";
import eraList from "./eras.json";
import type { Place } from "./state";

/** 띠 높이(도트). `main.rs`의 `STRIP_DOTS`와 같아야 한다. */
export const H = 64;
/** 땅이 시작하는 줄. */
export const GY = 53;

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
  /** 불꽃만 앱이 그리는 모닥불. [x, 바쁠 때 커지는가] */
  fire: [number, number] | null;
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
export const ERAS: { id: string; name: string; at: number }[] = eraList;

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
