/** 폭포 아래의 개울. 연못 남쪽에서 시작해 두 다리 사이로 굽어 내려간다. */
export function stream(y: number) {
  const t = y - 76;
  return Math.round(56 + 0.54 * t + 12 * Math.sin(t / 11));
}

export function coastExtension(shore: number, t: number) {
  return shore + 50 - 1.7 * t - 14 * Math.sin(t / 8) + 2 * Math.sin(t / 2);
}

export const squareX = (shore: number) => shore - 212;

/** 산기슭과 해안 사이를 잇는 두 길. 주민과 닥스도 포장 위를 따라간다. */
export function trails(shore: number, era = "camp") {
  const { start, tram } = borough(shore, era);
  return [false, true].map((lower) => {
    const foot = (x: number) => {
      const u = x >= start ? x + 727 - shore : x < 125 ? x : 125 + ((x - 125) * 143) / (start - 125);
      const bend = lower ? 6 * Math.sin(u / 47 + 1) + 3 * Math.cos(u / 23) : 5 * Math.cos(u / 44) - 3 * Math.sin(u / 21);
      if (lower && tram && x >= start - 60) {
        const settle = Math.min(1, (x - start + 60) / 55);
        const rail = 154 + 2 * Math.sin((x - start) / 48);
        return Math.round(rail * settle + (151 + bend) * (1 - settle));
      }
      const turn = Math.min(1, Math.max(0, (Math.abs(x - squareX(shore)) - 23) / 52));
      return lower ? Math.round(151 + bend) : Math.round(118 + (bend - 9) * turn);
    };
    let right = shore - 6;
    while (right > coastExtension(shore, foot(right) - 84) - 20) right--;
    // 전차가 다니는 구간에서는 승객과 닥스가 앞쪽 보도에 선다.
    const sidewalk = lower && tram ? (x: number) => foot(x) + Math.round(Math.min(4, Math.max(0, (x - start + 24) / 6))) : foot;
    return { foot, right, sidewalk };
  });
}

export function walk(paths: ReturnType<typeof trails>, height: number, index: number, count: number) {
  const rows = height >= 168 ? 3 : height >= 126 ? 2 : 1;
  const row = count === 1 ? rows - 1 : (rows - (index % rows)) % rows;
  if (!row) return;
  const path = paths[row - 1];
  return path.sidewalk === path.foot ? path : { foot: path.sidewalk, right: path.right };
}

/** 윗마을의 준공 순서에 따라 광장과 주택가를 각각 갱신한다. 그동안은 전 시대 거리가 남는다. */
const stages: Record<string, [previous: string, square: string, district: string]> = {
  village: ["camp", "well", "farm"],
  medieval: ["village", "mason", "house1"],
  capital: ["medieval", "crafts", "mansion1"],
  industrial: ["capital", "rowB", "lamp0"],
  modern: ["industrial", "office1", "flat2"],
  future: ["modern", "dome", "arc1"],
};
export function streets(era: string, finished: (piece: string) => boolean) {
  const stage = stages[era];
  if (!stage) return { square: era, district: era };
  const [previous, square, district] = stage;
  return { square: finished(square) ? era : previous, district: finished(district) ? era : previous };
}

/** 도심은 항구를 기준으로 옮기고 산과 도심 사이의 여유 폭은 포도밭으로 채운다. */
export function borough(shore: number, era: string) {
  const tram = era === "industrial" || era === "modern" || era === "future";
  const start = shore - 459;
  const end = shore - 114;
  const winery = Math.min(start - 36, Math.round(151 + (start - 151) * 0.58));
  return { start, end, winery, tram };
}

/** 종점에서 잠시 승객을 태우고 반대쪽 운전석으로 바꾼다. */
export function streetcar(shore: number, era: string, seconds: number) {
  const { start, end, tram } = borough(shore, era);
  if (!tram) return null;
  const length = era === "industrial" ? 27 : era === "modern" ? 37 : 43;
  const t = seconds % 40;
  const left = t >= 20;
  const progress = Math.max(0, ((t % 20) - 2) / 18);
  const at = progress < 0.1 ? progress ** 2 * 5 : progress > 0.9 ? 0.9 - (1 - progress) ** 2 * 5 : progress - 0.05;
  const x = Math.round(start + 8 + (end - start - length - 16) * (left ? 1 - at / 0.9 : at / 0.9));
  return { x, length, left, doors: t % 20 > 0.25 && t % 20 < 1.8 };
}

/** 분수의 물이 나오는 위치와 낙수 지점. 수반과 움직이는 물줄기가 같은 좌표를 쓴다. */
type Jet = { spout: number; height: number; reach: number; lift: number };
const fountains: Record<string, Jet[]> = {
  medieval: [{ spout: 0, height: 10, reach: 13, lift: 14 }],
  capital: [
    { spout: 0, height: 18, reach: 13, lift: 24 },
    { spout: 0, height: 9, reach: 8, lift: 12 },
    { spout: 10, height: 9, reach: 18, lift: 12 },
  ],
  industrial: [
    { spout: 0, height: 16, reach: 10, lift: 19 },
    { spout: 12, height: 6, reach: 18, lift: 14 },
  ],
  modern: [
    { spout: 2, height: 2, reach: 9, lift: 72 },
    { spout: 7, height: 2, reach: 14, lift: 48 },
    { spout: 12, height: 2, reach: 18, lift: 26 },
  ],
  future: [
    { spout: 15, height: 3, reach: 5, lift: 83 },
    { spout: 5, height: 3, reach: 17, lift: 56 },
    { spout: 1, height: 3, reach: 7, lift: 46 },
  ],
};
export const fountain = (era: string) => fountains[era] ?? [];
