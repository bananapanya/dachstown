import type { Session } from "../../state";
import type { Age } from "../../theme";

// 매 턴 한 전선에 영토를 더한다. 한 도트 미만도 버리지 않고 지형의 각 행에 나누어 반영한다.
const limits = [209, 296, 448, 556, 668, 750];
export const bosses = ["king", "chief", "cyclops", "lich", "dreadlord"];

export function campaign(eras: Age[], end: number, points: number) {
  const value = Math.min(end, Math.max(0, points));
  const stage = eras.filter((e) => value >= e.at).length - 1;
  const start = eras[stage].at;
  const length = (eras[stage + 1]?.at ?? end) - start;
  const fronts = [37, 0, -44].map((offset, i) => {
    const done = Math.floor((value - start + 2 - i) / 3);
    const total = Math.floor((length + 2 - i) / 3);
    return limits[stage] + offset + ((limits[stage + 1] - limits[stage]) * done) / total;
  });
  return { stage, fronts };
}

export function orders(sessions: readonly Session[]) {
  const work = sessions.filter((s) => s.doing === "work" && !s.away && !s.error);
  const tasks = new Set(work.map((s) => s.spot));
  return {
    pressure: Math.min(3, work.length),
    pass: tasks.has("run"),
    road: tasks.has("edit"),
    grove: tasks.has("read"),
    supply: tasks.has("web"),
  };
}

// 마왕군이 먼저 진격한다. 전선을 넘어온 거리와 점수로 얻은 영토는 따로 계산한다.
export function clash(seconds: number, lane: number, pressure: number, sinceVictory: number) {
  const phase = (seconds / 6 + lane * 0.31) % 1;
  const siege = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI);
  // 다리에서 시작한 반격이 양쪽 측면으로 번진다.
  const delay = [0.24, 0, 0.48][lane];
  const push = Math.max(0, Math.min(1, (sinceVictory - delay) / 1.25, (5 - sinceVictory) / 1.85));
  const counter = push * push * (3 - 2 * push);
  const line = -(8 + pressure * 2 + siege * 15) * (1 - counter) + counter * 18;
  return { line, phase, counter, siege };
}
