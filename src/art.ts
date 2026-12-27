/** 도트와 색을 다루는 도구, 그리고 테마의 그림을 읽는 법. */
import type { Path, Place } from "./state";
import { theme } from "./theme";

/** 띠 높이(도트). `main.rs`의 `STRIP_DOTS`와 같아야 한다. */
export const H = 84;
/** 건물이 서는 줄. 위로는 하늘과 먼 풍경이, 아래로는 앞쪽 땅이 펼쳐진다. */
export const GY = 58;
/** 테마의 `art.json`은 땅이 53번째 줄인 시안에서 뽑았다. 그만큼 내려서 쓴다. */
export const RISE = GY - 53;

export type Piece = {
  /** 엔진이 아는 이름은 `bell`(승인 대기 종), `wall`(뒤를 두르는 벽), `…bridge`(물 위에 놓인 다리)뿐이다. */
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
  /** 무너지는 순서. 1~3은 집, 4는 GPU의 빛이 솟는 상징 건물이다. */
  breaks?: number;
  rotor?: [number, number];
  glows?: [number, number, number, string][];
  smoke?: [number, number][];
};
export type Era = {
  /** 땅에 난 길. `road`면 찻길이라 사람은 인도로 다니고 공사장에 크레인이 선다. */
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
export type Box = [number, number, number, number, number, number];
/** `art.json`에서 모든 테마에 있는 것. 테마마다 더 있는 것은 그 테마의 땅만 쓴다. */
export type Drawn = { eras: Record<string, Era>; sprites: Record<string, [number, Box[]]> };
export type Art = Drawn & {
  /** 건물 그림의 픽셀. 시간과 부서진 정도에 따라 색을 직접 계산한다. */
  town: ImageData;
  /** 움직이는 것들의 그림. */
  things: HTMLCanvasElement;
};

/** 종이 땅에서 앞으로 나온 도트. 승인을 기다리는 신호라 늘 보이는 앞쪽에 둔다. 찻길이 있으면 이쪽 인도다. */
export const bellLane = (era: Era) => (era.path === "road" ? 18 : 9);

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

/** `Image`는 풀어 놓은 픽셀을 계속 쥐고 있어, 옮겨 그린 뒤 바로 버릴 수 있는 `ImageBitmap`으로 읽는다. */
async function load(src: string) {
  const image = await createImageBitmap(await (await fetch(src)).blob());
  const canvas = surface(image.width, image.height);
  pen(canvas).drawImage(image, 0, 0);
  image.close();
  return canvas;
}

export function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
/** 도트가 적어 GPU에 맡기기보다 CPU로 그려 한 장만 올리는 편이 가볍다. 첫 호출에서 정해지므로 늘 이것으로 얻는다. */
export const pen = (canvas: HTMLCanvasElement) => canvas.getContext("2d", { willReadFrequently: true })!;

/**
 * 테마의 그림을 읽는다. `lane`은 건물마다 땅에서 앞으로 나온 도트를 정한다.
 * 건물과 창문·굴뚝·효과가 같은 지면을 쓰도록 여기서 단차를 한 번에 적용한다.
 */
export async function readArt<T extends Drawn>(
  drawn: T,
  town: string,
  things: string,
  lane: (piece: Piece) => number | undefined,
): Promise<T & Art> {
  for (const era of Object.values(drawn.eras))
    for (const piece of era.pieces) {
      piece.lane = piece.name === "bell" ? bellLane(era) : lane(piece);
      const down = RISE + (piece.lane ?? 0);
      piece.y += down;
      for (const spot of [piece.rotor, ...(piece.glows ?? []), ...(piece.smoke ?? [])]) if (spot) spot[1] += down;
    }
  const [canvas, moving] = await Promise.all([load(town), load(things)]);
  const pixels = pen(canvas).getImageData(0, 0, canvas.width, canvas.height);
  // 다 읽은 캔버스는 언제 치워질지 몰라 크기를 없애 바로 비운다.
  canvas.width = canvas.height = 0;
  return { ...drawn, town: pixels, things: moving };
}

const PLAIN = "rgb(255,255,255)";

/** 움직이는 것들의 그림 한 벌. 밤에는 `tint`로 어두운 벌을 만들고, 밝을 때는 원본을 함께 쓴다. */
export class Sheet {
  private canvas: HTMLCanvasElement;
  private key = PLAIN;

  constructor(private art: Art) {
    this.canvas = art.things;
  }

  tint(color: Rgb) {
    const fill = `rgb(${color.map((v) => Math.round(clamp(v) * 255)).join()})`;
    if (fill === this.key) return;
    this.key = fill;
    if (fill === PLAIN) {
      this.canvas = this.art.things;
      return;
    }
    if (this.canvas === this.art.things) this.canvas = surface(this.canvas.width, this.canvas.height);
    const ctx = pen(this.canvas);
    const { width, height } = this.canvas;
    ctx.globalCompositeOperation = "copy";
    ctx.drawImage(this.art.things, 0, 0);
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(this.art.things, 0, 0);
  }

  /** `x`는 왼쪽 끝, `y`는 땅에서 떨어진 도트(아래가 양수). */
  draw(ctx: CanvasRenderingContext2D, name: string, frame: number, x: number, y = 0, flip = false) {
    const [width, boxes] = this.art.sprites[name];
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
export const widthOf = (name: string) => theme.art.sprites[name][0];

/** 발밑 그림자. 땅 위 어디쯤 서 있는지 보이게 한다. */
export function shadow(ctx: CanvasRenderingContext2D, x: number, width: number, lane: number) {
  ctx.fillStyle = "rgba(24, 34, 40, 0.25)";
  ctx.fillRect(Math.round(x) + 1, GY + Math.round(lane), width - 1, 1);
}
