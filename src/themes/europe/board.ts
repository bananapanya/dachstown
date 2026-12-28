/** 시대마다 다른 상태판의 틀. */
import type { Frontage } from "../../theme";

const [camp, village, medieval, capital, industrial, modern, future]: Frontage["colors"][] = [
  ["#63545a", "#b39c82", "#30292e", "#ffdb9f"],
  ["#783e29", "#e9ae62", "#36201c", "#f8cd86"],
  ["#515266", "#b6b3ae", "#202039", "#e6e0c9"],
  ["#9d682b", "#ffcf69", "#202846", "#ffe1a1"],
  ["#8b4934", "#ffb759", "#23232d", "#ffd993"],
  ["#43596d", "#abc5cd", "#101e2b", "#a3d2ef"],
  ["#2b6592", "#5dfff6", "#161739", "#92faff"],
];

export const board: Record<string, Frontage> = {
  camp: {
    colors: camp,
    trim(rect, w, h) {
      const [frame, edge] = camp;
      for (let i = 0; i * 11 < w; i++) rect(i * 11 + 1, -1 - (i % 3), 10, 2 + (i % 3), i % 2 ? frame : edge);
      for (const a of [-1, w - 2]) for (let j = 0; j * 8 + 7 <= h; j++) rect(a, j * 8, 3, 7, j % 2 ? frame : edge);
    },
  },
  village: {
    colors: village,
    trim(rect, w) {
      const [frame] = village;
      for (let i = 0; i < 4; i++) rect(i * 3 - 2, -i - 1, w + 4 - i * 6, 1, i % 2 ? "#f8b647" : "#b7642a");
      for (let i = 0; i < w; i += 6) rect(i, -2, 1, 3, frame);
    },
  },
  medieval: {
    colors: medieval,
    trim(rect, w) {
      const [frame, edge] = medieval;
      for (let i = 0; i < w; i += 8) {
        rect(i, -4, 5, 5, frame);
        rect(i, -4, 5, 1, edge);
      }
      for (const a of [0, w - 4]) {
        rect(a, -10, 1, 9, edge);
        rect(a + 1, -10, 5, 3, "#e44c44");
      }
    },
  },
  capital: {
    colors: capital,
    trim(rect, w, h) {
      const [frame, edge] = capital;
      for (let i = 0; i < 6; i++) rect(8 + i * 5, -i - 1, w - 16 - i * 10, 1, i % 2 ? frame : edge);
      for (const i of [-3, 0, 3]) rect((w >> 1) + i, -8, 2, 5, edge);
      for (const a of [0, w - 2]) rect(a, 0, 2, h, edge);
    },
  },
  industrial: {
    colors: industrial,
    trim(rect, w, h) {
      const [frame, edge] = industrial;
      rect(-2, -4, w + 4, 5, frame);
      for (let i = 1; i < w; i += 7) rect(i, -3, 2, 2, edge);
      for (const a of [0, w - 3]) {
        rect(a, 0, 3, h, frame);
        for (let i = 3; i < h; i += 8) rect(a + 1, i, 1, 1, edge);
        rect(a - 1, -9, 5, 6, frame);
        rect(a - 2, -9, 7, 2, edge);
      }
    },
  },
  modern: {
    colors: modern,
    trim(rect, w) {
      rect(0, -2, w, 2, modern[0]);
      for (let i = 0; i < 4; i++) rect(w - 19 + i * 4, -3 - i, 2, i + 2, "#92fbb8");
    },
  },
  future: {
    colors: future,
    trim(rect, w, h) {
      const [, edge] = future;
      rect(4, -2, 26, 1, edge);
      rect(w - 30, -2, 26, 1, "#fc8afa");
      rect(0, h - 1, w, 1, edge);
      rect(14, h + 2, w - 28, 1, "#6384ff");
    },
  },
};
