/** 윗마을 원화(architecture.py)와 같은 물감과 2:1 투영. 색상표는 그늘에서 햇빛 순서다. */
import { noise, rgb, type Rgb } from "../../art";
import type { Kind } from "../../land";

export const [ink, umber, timber, oak, sand, cream, white, gold, iron, glass, water, snow] = [
  "30273a",
  "583643",
  "774137",
  "b97449",
  "d4a476",
  "ffe6bb",
  "fff0c5",
  "ffbf48",
  "344460",
  "517491",
  "89c9dc",
  "e8f5fa",
].map(rgb);
export const tile = ["61283a", "a23932", "d95738", "ffb16b"].map(rgb);
export const slate = ["302840", "49415b", "686483", "a6a9cb"].map(rgb);
export const blue = ["25274b", "304780", "4376ae", "8fcef0"].map(rgb);
export const copper = ["203352", "276478", "449a91", "a6e6c9"].map(rgb);
export const thatch = ["774031", "bb7037", "e7ac48", "fff09c"].map(rgb);
export const ice = ["364969", "6c90ac", "adcedd", "ecfcff"].map(rgb);
export const cloth = [tile[2], copper[2], blue[2], rgb("a24660"), rgb("d88032")];
export const walls = ["f4d693", "ffe6bb", "e99f7a", "efc0b1", "b3d2c3", "f8dfa6", "f6efe1"].map(rgb);
export const brick = ["a84c34", "b45d42", "914437", "b76947"].map(rgb);
export const paving = ["d6cfc2", "a89f94", "c4bbae", "b8afa2"].map(rgb);
export const pavement = ["e1e3e1", "a3abb6", "cbd1d7", "bac3cf"].map(rgb);
export const dirt = ["e2c794", "d9bd86", "c2a26c"].map(rgb);
export const sea = ["7cc4d8", "62b4cf", "4fa6c6", "4599bd", "3b8bb0", "327ca2", "2b719b", "266590"].map(rgb);

export type Painter = {
  pixel: (x: number, y: number, color: Rgb, kind?: Kind) => void;
  pane: (x: number, y: number, color: Rgb, lamp?: Rgb) => void;
  shade: (x: number, y: number, width: number, length: number) => void;
  glow: (x: number, y: number, radius: number) => void;
  winter: boolean;
};

/** 지붕은 앞면에서 오른쪽 뒤로 두 칸 갈 때마다 한 칸씩 올라간다. */
export function hipRoof({ pixel, winter }: Painter, x: number, y: number, w: number, h: number, ramp: Rgb[], depth = 5) {
  const run = Math.min(Math.floor(w / 5), h - 2);
  for (let j = 0; j < h; j++) {
    const cut = Math.round((run * j) / (h - 1));
    const offset = Math.floor((j * depth) / (2 * h));
    const a = cut + offset,
      b = w - 1 - cut + offset;
    for (let i = a; i <= b; i++) {
      const fleck = (i - a + (j % 2)) % 4 === 2 && noise(x + i, y - j, 833) < 0.48;
      const tone = j === 0 ? 0 : i === a || j === h - 1 ? 3 : j % 3 === 0 ? 1 : fleck ? 3 : 2;
      pixel(x + i, y - j, winter && (j === h - 1 || j === 1) ? snow : ramp[tone]);
    }
    // 용마루의 끝과 뒤쪽 처마 사이를 삼각형으로 채운다.
    const rise = (depth + 1) >> 1;
    const end =
      j <= rise
        ? w - 1 + Math.min(depth, 2 * j)
        : Math.round(w - 1 + depth - ((depth + run - Math.floor(((h - 1) * depth) / (2 * h))) * (j - rise)) / (h - 1 - rise));
    for (let i = b + 1; i <= end; i++) {
      const edge = i === end || i === b + 1 || i - w + 1 >= 2 * j - 1;
      pixel(x + i, y - j, ramp[edge ? 0 : 1]);
    }
  }
}
