/** 상태판. 풍경으로만 보이던 PC 상태를 숫자로 적는다. 틀의 모양은 테마가 정한다. */
import { GY } from "./art";
import type { Pc, Session } from "./state";
import { theme } from "./theme";

/** 3×5 글꼴. 한 줄이 세 비트다. */
const SMALL_FONT: Record<string, number[]> = {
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
/** 5×7 글꼴. 한 줄이 다섯 비트다. */
const LARGE_FONT: Record<string, number[]> = {
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [30, 1, 1, 14, 1, 1, 30],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [14, 16, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 4, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 1, 14],
  A: [14, 17, 17, 31, 17, 17, 17],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  G: [14, 17, 16, 23, 17, 17, 14],
  I: [14, 4, 4, 4, 4, 4, 14],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  R: [30, 17, 17, 30, 20, 18, 17],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  W: [17, 17, 17, 21, 21, 27, 17],
  X: [17, 17, 10, 4, 10, 17, 17],
  "+": [0, 4, 4, 31, 4, 4, 0],
  ".": [0, 0, 0, 0, 0, 12, 12],
  "-": [0, 0, 0, 31, 0, 0, 0],
};
const LEVEL = ["#8fe39a", "#e9e58c", "#ffb35a", "#ff6f60"];
const FOOT = 24;

/** 상태판의 크기와 글자 자리(도트). */
type Size = {
  width: number;
  font: Record<string, number[]>;
  /** 글자의 너비. 다음 글자는 한 도트 띄운다. */
  glyph: number;
  /** 에이전트 한 칸의 높이와 두 줄의 자리. */
  group: number;
  lines: [number, number];
  /** 에이전트 이름, 세션 수, IDLE의 자리. */
  title: [number, number, number];
  /** RUN, WAIT, +의 자리. */
  states: [number, number, number];
  /** PC 지표 칸의 높이, 첫 줄, 칸 사이, 막대의 너비와 자리. */
  pc: { height: number; top: number; step: [number, number]; bar: number; under: number };
};
const SMALL: Size = {
  width: 77,
  font: SMALL_FONT,
  glyph: 3,
  group: 17,
  lines: [3, 11],
  title: [4, 31, 45],
  states: [4, 29, 58],
  pc: { height: 23, top: 4, step: [37, 9], bar: 27, under: 6 },
};
/** 에이전트가 둘 다 있어도 하늘이 가장 낮은 띠에 들어가는 크기다. */
const LARGE: Size = {
  width: 121,
  font: LARGE_FONT,
  glyph: 5,
  group: 22,
  lines: [4, 13],
  title: [5, 45, 70],
  states: [5, 44, 89],
  pc: { height: 26, top: 4, step: [60, 11], bar: 51, under: 8 },
};
/** 큰 상태판을 세워도 앞바다에 배가 다닐 자리가 남는 너비(도트). */
const ROOMY = 1100;

/** 레티나 화면에서는 1도트가 1~1.5포인트로 작아져 3×5 글자를 읽기 어렵다. `dot`은 1도트의 CSS 픽셀이다. */
export const boardSize = (dot: number, width: number) => (dot < 1.6 && width >= ROOMY ? LARGE : SMALL);
export const boardSpace = (size: Size) => size.width + 6;

function write(ctx: CanvasRenderingContext2D, { font, glyph }: Size, text: string, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  [...text].forEach((c, n) =>
    (font[c] ?? []).forEach((row, j) => {
      for (let i = 0; i < glyph; i++) if (row & (1 << (glyph - 1 - i))) ctx.fillRect(x + n * (glyph + 1) + i, y + j, 1, 1);
    }),
  );
}

export function drawBoard(
  ctx: CanvasRenderingContext2D,
  size: Size,
  width: number,
  era: string,
  pc: Pc | null,
  dogs: Session[],
) {
  const { width: W, group: rowHeight, lines, title } = size;
  const groups = [false, true].map((codex) => dogs.filter((d) => d.codex === codex)).filter((group) => group.length);
  const pcTop = rowHeight * groups.length;
  const TALL = pcTop + size.pc.height;
  const [x, y] = [width - W - 4, GY + FOOT - TALL - 2];
  const { colors, trim } = theme.board[era];
  const [frame, edge, face, label] = colors;
  function rect(a: number, b: number, w: number, h: number, c: string) {
    ctx.fillStyle = c;
    ctx.fillRect(x + a, y + b, w, h);
  }
  for (const a of [6, W - 10]) rect(a, TALL, 4, 5, frame);
  rect(0, 0, W, TALL, frame);
  rect(1, 1, W - 2, TALL - 2, face);
  rect(0, 0, W, 1, edge);
  trim(rect, W, TALL);
  const count = (n: number) => (n > 99 ? "99+" : String(n));
  groups.forEach((group, index) => {
    const top = index * rowHeight;
    const codex = group[0].codex;
    const color = codex ? "#8edcff" : "#ffd298";
    write(ctx, size, codex ? "CODEX" : "CLAUDE", x + title[0], y + top + lines[0], color);
    write(ctx, size, count(group.length), x + title[1], y + top + lines[0], "#ffffff");
    const idle = group.filter((d) => d.doing === "idle").length;
    if (idle) write(ctx, size, "IDLE" + count(idle), x + title[2], y + top + lines[0], label);
    const states = [
      ["RUN", group.filter((d) => d.doing === "work" || d.doing === "think").length, "#88f3b0"],
      ["WAIT", group.filter((d) => d.doing === "wait").length, "#ffd16d"],
      ["+", group.reduce((n, d) => n + d.pups, 0), "#efabff"],
    ] as const;
    states.forEach(([key, n, c], i) =>
      write(ctx, size, key + count(n), x + size.states[i], y + top + lines[1], n ? c : label),
    );
    rect(2, top + rowHeight, W - 4, 1, frame);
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
  const { top, step, bar, under } = size.pc;
  cells.forEach(([name, value, full, level], n) => {
    const [cx, cy] = [x + 5 + (n % 2) * step[0], y + pcTop + top + (n >> 1) * step[1]];
    write(ctx, size, name, cx, cy, label);
    write(ctx, size, value, cx + bar + 1 - value.length * (size.glyph + 1), cy, LEVEL[level]);
    ctx.fillStyle = frame;
    ctx.fillRect(cx, cy + under, bar, 1);
    ctx.fillStyle = LEVEL[level];
    ctx.fillRect(cx, cy + under, Math.round(full * bar), 1);
  });
}
