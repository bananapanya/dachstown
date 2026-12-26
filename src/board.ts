/** 항구 전광판. 풍경으로만 보이던 PC 상태를 숫자로 적는다. */
import { GY, type Era } from "./art";
import type { Pc } from "./state";

/** 3×5 글꼴. 한 줄이 세 비트다. */
const FONT: Record<string, number[]> = {
  "0": [7, 5, 5, 5, 7], "1": [2, 6, 2, 2, 7], "2": [7, 1, 7, 4, 7], "3": [7, 1, 7, 1, 7], "4": [5, 5, 7, 1, 1],
  "5": [7, 4, 7, 1, 7], "6": [7, 4, 7, 5, 7], "7": [7, 1, 2, 2, 2], "8": [7, 5, 7, 5, 7], "9": [7, 5, 7, 1, 7],
  C: [7, 4, 4, 4, 7], P: [7, 5, 7, 4, 4], U: [5, 5, 5, 5, 7], G: [7, 4, 5, 5, 7], M: [5, 7, 5, 5, 5],
  E: [7, 4, 6, 4, 7], N: [5, 7, 7, 7, 5], T: [7, 2, 2, 2, 2], ".": [0, 0, 0, 0, 2], "-": [0, 0, 7, 0, 0],
};
const LEVEL = ["#8fe39a", "#e9e58c", "#ffb35a", "#ff6f60"];
const [W, TALL, FOOT] = [67, 20, 24];

function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  [...text].forEach((c, n) =>
    (FONT[c] ?? []).forEach((row, j) => {
      for (let i = 0; i < 3; i++) if (row & (4 >> i)) ctx.fillRect(x + n * 4 + i, y + j, 1, 1);
    }),
  );
}

/** 오른쪽 아래 바다에 세운다. 막대는 얼마나 찼는지, 색은 풍경과 같은 네 단계다. */
export function drawBoard(ctx: CanvasRenderingContext2D, width: number, era: Era, pc: Pc) {
  const [x, y] = [width - W - 3, GY + FOOT - TALL - 2];
  const led = era.path === "road";
  const [frame, edge, face] = led ? ["#5a6478", "#8d99b0", "#141a26"] : ["#7a5236", "#c08a52", "#33261f"];
  ctx.fillStyle = frame;
  for (const at of [8, W - 11]) ctx.fillRect(x + at, y + TALL, 3, 6);
  ctx.fillRect(x, y, W, TALL);
  ctx.fillStyle = edge;
  ctx.fillRect(x, y, W, 1);
  ctx.fillStyle = face;
  ctx.fillRect(x + 1, y + 1, W - 2, TALL - 2);
  const [cpu, memory, gpu, down, up] = pc.now;
  const net = Math.max(down, up) / 10;
  const cells: [string, string, number, number][] = [
    ["CPU", `${cpu}`, cpu / 100, pc.cpu],
    ["MEM", `${memory}`, memory / 100, pc.memory],
    ["GPU", gpu === null ? "--" : `${gpu}`, (gpu ?? 0) / 100, pc.gpu ?? 0],
    ["NET", net < 10 ? net.toFixed(1) : `${Math.min(999, Math.round(net))}`, Math.min(1, net / 20), Math.max(pc.down, pc.up)],
  ];
  cells.forEach(([name, value, full, level], n) => {
    const [cx, cy] = [x + 3 + (n % 2) * 32, y + 2 + (n >> 1) * 9];
    write(ctx, name, cx, cy, led ? "#8fa3bd" : "#c9b08a");
    write(ctx, value, cx + 28 - value.length * 4, cy, LEVEL[level]);
    ctx.fillStyle = led ? "#2a3344" : "#55402f";
    ctx.fillRect(cx, cy + 6, 27, 1);
    ctx.fillStyle = LEVEL[level];
    ctx.fillRect(cx, cy + 6, Math.round(full * 27), 1);
  });
}
