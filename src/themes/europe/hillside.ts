/** 산기슭의 석회암 대지. 물길을 받치는 아치와 그 위 마을이 같은 지면을 쓴다. */
import { GY, clamp, noise, rgb, type Rgb } from "../../art";
import { Kind } from "../../land";

type Dot = (x: number, y: number, color: Rgb, depth?: Kind) => void;
const rock = ["647981", "819298", "acb3a9", "c7c6ad", "e3dabe"].map(rgb);
const ashlar = ["5b626a", "828486", "aaa596", "cabfa8", "e9d7b6"].map(rgb);
const plaster = ["e9cca2", "d8b092", "efe0ba", "dcbca1"].map(rgb);
const roof = ["6c494b", "a26250", "c57b59", "df9e72"].map(rgb);
const slate = ["454f61", "58697e", "798a99", "a8b8bb"].map(rgb);
const trees = ["465f58", "647d66", "829672", "a4b381"].map(rgb);
const frost = rgb("dde6db");

export function hillside(dot: Dot, east: number, tier: number, ruined: boolean, winter: boolean) {
  const west = 142;
  const span = east - west;
  const hill = (x: number) => {
    const u = (x - west) / span;
    const shoulder = clamp((u - 0.03) / 0.22) * clamp((1 - u) / 0.55);
    return GY - 4 - Math.round(shoulder * (24 + 3 * Math.sin(13 * u) + 2 * Math.cos(x / 17)));
  };
  // 아래로 끊긴 절리와 비스듬한 지층. 풀밭은 암벽 꼭대기와 중턱 선반에만 이어진다.
  for (let x = west; x < east; x++) {
    const top = hill(x);
    for (let y = top; y < GY - 1; y++) {
      const d = y - top;
      const ledge = Math.floor((x - west) / 35) % 3 + Math.floor((x - west) * 0.08) + y;
      const seam = Math.floor((x + 0.45 * d) / 7);
      const plane = noise(seam, 1, 861);
      const stone = plane < 0.24 ? 0 : plane < 0.44 ? 1 : plane < 0.77 ? 2 : 3;
      const grassy = d < 3 || (ledge % 12 < 2 && plane > 0.51);
      const c = grassy ? winter ? frost : trees[d === 0 ? 3 : 2] :
        ledge % 8 === 0 ? rock[Math.min(4, stone + 1)] : rock[stone];
      dot(x,y,c,Kind.Far);
    }
  }
  const box = (x: number, y: number, w: number, h: number, color: Rgb) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) dot(x+i,y+j,color,Kind.Thing);
  };
  const crown = west + Math.round(span * 0.35);
  // 구석기에는 능선에 나무만 서 있다. 한 그루의 밝은 잎은 바위의 해받는 면과 방향을 맞춘다.
  for (const dx of [-37, -30, -18, 9, 29, 39]) {
    const x = crown + dx, y = hill(x);
    const height = 7 + Math.floor(noise(dx, 1, 863) * 6);
    for (let j = 1; j <= height; j++) {
      const r = j < 3 || j > height - 3 ? 0 : j < 6 ? 2 : 1;
      box(x-r,y-j,r+1,1,winter && j > height - 3 ? frost : trees[2]);
      box(x+1,y-j,r,1,trees[0]);
    }
  }
  if (!tier || ruined) return;
  const start = crown + 17, end = east - 16;
  const deck = (x: number) => hill(crown) + 3 + Math.floor((x - start) / 43);
  for (let x = start; x < end; x++) {
    const y = deck(x), foot = hill(x) + 3;
    if (foot <= y) continue;
    if (tier === 1) {
      if (foot - y < 6) box(x,y,1,foot-y,rock[2 + ((x >> 2) % 2)]);
      continue;
    }
    const dx = (x - start) % 15 - 7;
    const spring = y + 10;
    for (let j = y; j < foot; j++) {
      const radius = Math.hypot(dx,Math.max(0,spring - j));
      if (radius < 5.6) continue;
      const joint = (x + 3 * (j >> 1)) % 8 === 0 && j % 2 === 0;
      const c = j === y ? ashlar[4] : j === y+1 ? ashlar[1] : radius < 6.7 ? ashlar[0] :
        radius < 7.8 && j > y+2 ? ashlar[dx > 1 ? 2 : 4] : ashlar[joint ? 1 : dx > 4 ? 2 : 3];
      dot(x,j,c,Kind.Thing);
    }
  }
  // 산 위의 농가에서 지붕이 겹치는 언덕 마을로 자란다. 옛 수로는 공업화 뒤에도 남는다.
  const count = tier === 1 ? 2 : tier === 2 ? 4 : 5;
  for (let i = 0; i < count; i++) {
    const x = crown + [-12, 3, -24, 15, -36][i], foot = hill(x+4);
    const w = [12,10,9,12,10][i], h = 5 + (i % 3);
    const material = tier === 1 ? rock : i % 3 === 2 ? slate : roof;
    box(x,foot-h,w,h,plaster[i%4]);
    box(x+w,foot-h-1,3,h,ashlar[1]);
    for (let j = 0; j < 5; j++) {
      const cut = j >> 1;
      box(x-1+cut,foot-h-j,w+3-2*cut,1,winter && j === 4 ? frost : material[j === 4 ? 3 : j === 0 ? 0 : 2]);
      box(x+w+1-cut,foot-h-j,3,1,material[1]);
    }
    box(x+2,foot-4,2,2,slate[0]);
    box(x+w-4,foot-4,2,4,roof[0]);
  }
  if (tier >= 2) {
    const x = crown-2, y = hill(x) - 3;
    box(x,y-19,6,19,ashlar[4]);
    box(x+6,y-20,2,19,ashlar[1]);
    box(x+1,y-16,1,4,slate[0]);
    box(x+4,y-16,1,4,slate[0]);
    for (let j = 0; j < 6; j++) box(x-1+(j>>1),y-19-j,9-2*(j>>1),1,winter && j===5 ? frost : slate[j%3 ? 1 : 2]);
    box(x+3,y-26,1,3,slate[0]);
  }
}
