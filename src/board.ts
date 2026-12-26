/** 항구 전광판. 풍경으로만 보이던 PC 상태를 숫자로 적는다. */
import { GY } from "./art";
import type { Pc, Session } from "./state";

/** 3×5 글꼴. 한 줄이 세 비트다. */
const FONT: Record<string, number[]> = {
  "0": [7, 5, 5, 5, 7],
  "1": [2, 6, 2, 2, 7],
  "2": [7, 1, 7, 4, 7],
  "3": [7, 1, 7, 1, 7],
  "4": [5, 5, 7, 1, 1],
  "5": [7, 4, 7, 1, 7],
  "6": [7, 4, 7, 5, 7],
  "7": [7, 1, 2, 2, 2],
  "8": [7, 5, 7, 5, 7],
  "9": [7, 5, 7, 1, 7],
  A: [2, 5, 7, 5, 5],
  D: [6, 5, 5, 5, 6],
  L: [4, 4, 4, 4, 7],
  O: [7, 5, 5, 5, 7],
  X: [5, 5, 2, 5, 5],
  I: [7, 2, 2, 2, 7],
  R: [6, 5, 6, 5, 5],
  W: [5, 5, 7, 7, 5],
  "+": [0, 2, 7, 2, 0],
  C: [7, 4, 4, 4, 7],
  P: [7, 5, 7, 4, 4],
  U: [5, 5, 5, 5, 7],
  G: [7, 4, 5, 5, 7],
  M: [5, 7, 5, 5, 5],
  E: [7, 4, 6, 4, 7],
  N: [5, 7, 7, 7, 5],
  T: [7, 2, 2, 2, 2],
  ".": [0, 0, 0, 0, 2],
  "-": [0, 0, 7, 0, 0],
};
const LEVEL = ["#8fe39a", "#e9e58c", "#ffb35a", "#ff6f60"];
const [W, FOOT] = [77, 24];

export const BOARD_SPACE = W + 6;
function write(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  [...text].forEach((c, n) =>
    (FONT[c] ?? []).forEach((row, j) => {
      for (let i = 0; i < 3; i++) if (row & (4 >> i)) ctx.fillRect(x + n * 4 + i, y + j, 1, 1);
    }),
  );
}

const styles: Record<string, string[]> = {
  camp: ["#63545a", "#b39c82", "#30292e", "#ffdb9f"],
  village: ["#783e29", "#e9ae62", "#36201c", "#f8cd86"],
  medieval: ["#515266", "#b6b3ae", "#202039", "#e6e0c9"],
  capital: ["#9d682b", "#ffcf69", "#202846", "#ffe1a1"],
  industrial: ["#8b4934", "#ffb759", "#23232d", "#ffd993"],
  modern: ["#43596d", "#abc5cd", "#101e2b", "#a3d2ef"],
  future: ["#2b6592", "#5dfff6", "#161739", "#92faff"],
};

export function drawBoard(ctx: CanvasRenderingContext2D, width: number, era: string, pc: Pc | null, dogs: Session[]) {
  const groups = [false, true].map((codex) => dogs.filter((d) => d.codex === codex)).filter((group) => group.length);
  const rowHeight = 17;
  const pcTop = rowHeight * groups.length;
  const TALL = pcTop + 23;
  const [x, y] = [width - W - 4, GY + FOOT - TALL - 2];
  const [frame, edge, face, label] = styles[era];
  function rect(a: number, b: number, w: number, h: number, c: string) {
    ctx.fillStyle = c;
    ctx.fillRect(x + a, y + b, w, h);
  }
  for (const a of [6, W - 10]) rect(a, TALL, 4, 5, frame);
  rect(0, 0, W, TALL, frame);
  rect(1, 1, W - 2, TALL - 2, face);
  rect(0, 0, W, 1, edge);
  if (era === "camp") {
    for (let i = 0; i < 7; i++) rect(i * 11 + 1, -1 - (i % 3), 10, 2 + (i % 3), i % 2 ? frame : edge);
    for (const a of [-1, W - 2]) for (let j = 0; j < 5; j++) rect(a, j * 8, 3, 7, j % 2 ? frame : edge);
  } else if (era === "village") {
    for (let i = 0; i < 4; i++) rect(i * 3 - 2, -i - 1, W + 4 - i * 6, 1, i % 2 ? "#f8b647" : "#b7642a");
    for (let i = 0; i < W; i += 6) rect(i, -2, 1, 3, frame);
  } else if (era === "medieval") {
    for (let i = 0; i < W; i += 8) {
      rect(i, -4, 5, 5, frame);
      rect(i, -4, 5, 1, edge);
    }
    for (const a of [0, W - 4]) {
      rect(a, -10, 1, 9, edge);
      rect(a + 1, -10, 5, 3, "#e44c44");
    }
  } else if (era === "capital") {
    for (let i = 0; i < 6; i++) rect(8 + i * 5, -i - 1, W - 16 - i * 10, 1, i % 2 ? frame : edge);
    for (const i of [35, 38, 41]) rect(i, -8, 2, 5, edge);
    for (const a of [0, W - 2]) rect(a, 0, 2, TALL, edge);
  } else if (era === "industrial") {
    rect(-2, -4, W + 4, 5, frame);
    for (let i = 1; i < W; i += 7) rect(i, -3, 2, 2, edge);
    for (const a of [0, W - 3]) {
      rect(a, 0, 3, TALL, frame);
      for (let i = 3; i < TALL; i += 8) rect(a + 1, i, 1, 1, edge);
      rect(a - 1, -9, 5, 6, frame);
      rect(a - 2, -9, 7, 2, edge);
    }
  } else if (era === "modern") {
    rect(0, -2, W, 2, frame);
    for (let i = 0; i < 4; i++) rect(58 + i * 4, -3 - i, 2, i + 2, "#92fbb8");
  } else {
    rect(4, -2, 26, 1, edge);
    rect(W - 30, -2, 26, 1, "#fc8afa");
    rect(0, TALL - 1, W, 1, edge);
    rect(14, TALL + 2, W - 28, 1, "#6384ff");
  }
  const count = (n: number) => (n > 99 ? "99+" : String(n));
  groups.forEach((group, index) => {
    const top = index * rowHeight;
    const codex = group[0].codex;
    const color = codex ? "#8edcff" : "#ffd298";
    write(ctx, codex ? "CODEX" : "CLAUDE", x + 4, y + top + 3, color);
    write(ctx, count(group.length), x + 31, y + top + 3, "#ffffff");
    const idle = group.filter((d) => d.doing === "idle").length;
    if (idle) write(ctx, "IDLE" + count(idle), x + 45, y + top + 3, label);
    const states = [
      ["RUN", group.filter((d) => d.doing === "work" || d.doing === "think").length, "#88f3b0"],
      ["WAIT", group.filter((d) => d.doing === "wait").length, "#ffd16d"],
      ["+", group.reduce((n, d) => n + d.pups, 0), "#efabff"],
    ] as const;
    states.forEach(([key, n, c], i) => write(ctx, key + count(n), x + [4, 29, 58][i], y + top + 11, n ? c : label));
    rect(2, top + 17, W - 4, 1, frame);
  });
  if (!pc) return;
  const [cpu, memory, gpu, down, up] = pc.now;
  const net = Math.max(down, up) / 10;
  const cells: [string, string, number, number][] = [
    ["CPU", `${cpu}`, cpu / 100, pc.cpu],
    ["MEM", `${memory}`, memory / 100, pc.memory],
    ["GPU", gpu === null ? "--" : `${gpu}`, (gpu ?? 0) / 100, pc.gpu ?? 0],
    ["NET", net < 10 ? net.toFixed(1) : `${Math.min(999, Math.round(net))}`, Math.min(1, net / 20), Math.max(pc.down, pc.up)],
  ];
  cells.forEach(([name, value, full, level], n) => {
    const [cx, cy] = [x + 5 + (n % 2) * 37, y + pcTop + 4 + (n >> 1) * 9];
    write(ctx, name, cx, cy, label);
    write(ctx, value, cx + 28 - value.length * 4, cy, LEVEL[level]);
    ctx.fillStyle = frame;
    ctx.fillRect(cx, cy + 6, 27, 1);
    ctx.fillStyle = LEVEL[level];
    ctx.fillRect(cx, cy + 6, Math.round(full * 27), 1);
  });
}
