import { ART, ERAS, type Piece } from "./art";

// 시대 첫날에는 전 시대의 거리가 남고, 새 대지는 준공보다 앞서 비운다.
// 작은 소품은 짧게, 성·교량·고층 건물은 여러 턴에 걸쳐 짓는다.
const openings: Record<string, Record<string, number>> = {
  camp: { hearth: 1, outpost: 9, yard: 15 },
  village: { quarry: 5, dolmen: 12, hut2: 21, hut1: 31, outpost: 44, yard: 56 },
  medieval: {
    mine: 7,
    farm: 16,
    windmill: 21,
    house2: 13,
    mason: 31,
    abbey: 52,
    castle: 96,
    bridge: 22,
    dock: 34,
    house1: 43,
    outpost: 68,
    yard: 82,
  },
  capital: {
    smelter: 25,
    windmill: 14,
    farm: 40,
    crafts: 105,
    library: 168,
    palace: 350,
    gate: 222,
    bridge: 82,
    dock: 47,
    lighthouse: 134,
    mansion1: 64,
    outpost: 182,
  },
  industrial: { outpost: 104 },
  modern: {
    back1: 30,
    back2: 56,
    tunnel: 0,
    datacenter: 45,
    turbine: 12,
    flat1: 18,
    flat2: 38,
    university: 112,
    office1: 62,
    office3: 92,
    needle: 185,
    gate: 123,
    bridge: 55,
    dock: 8,
    lighthouse: 14,
    stop1: 25,
    outpost: 126,
  },
  future: {
    skyline1: 50,
    skyline2: 170,
    back1: 45,
    back2: 91,
    arc1: 28,
    twin: 120,
    dome: 70,
    office1: 142,
    elevator: 260,
    airport: 12,
    shops: 84,
    stop1: 57,
    outpost: 230,
  },
};
const schedules = new Map<Piece, { start: number; end: number }>();
for (const { id, at } of ERAS) {
  for (const p of ART.eras[id].pieces) {
    const delay = openings[id][p.name] ?? (id === "modern" && p.name.startsWith("lamp") ? 8 + Number(p.name.slice(4)) * 7 : 0);
    const end = p.at === at ? at + delay : p.at;
    const big = p.breaks === 4 || p.w >= 40 || p.h >= 35;
    const days = id === "camp" ? 3 : id === "capital" ? (big ? 70 : 20) : id === "medieval" || id === "village" ? (big ? 12 : 5) : big ? 22 : 8;
    const span = p.name.startsWith("lamp") ? 2 : days;
    schedules.set(p, { start: Math.max(at, end - span), end });
  }
}

export function progress(piece: Piece, points: number) {
  const { start, end } = schedules.get(piece)!;
  if (points >= end) return 1;
  if (points < start) return -1;
  return (points - start) / (end - start);
}

export function previousDistrict(era: string, points: number, path: string) {
  const index = ERAS.findIndex((e) => e.id === era);
  if (index < 1) return [];
  const start = ERAS[index].at;
  const duration = [0, 55, 98, 360, 190, 190, 265][index];
  if (points >= start + duration) return [];
  const current = ART.eras[era].pieces.filter((p) => (!p.path || p.path === path) && progress(p, points) >= 0);
  return ART.eras[ERAS[index - 1].id].pieces.filter((p) => {
    if (p.back || p.until || p.path || p.name === "bell" || p.name === "tree" || p.name === "wall" || p.name === "tunnel") return false;
    if (p.x < 280 && p.name !== "outpost" && p.name !== "yard" && p.x > 150) return false;
    if (p.x >= 706 && !/bridge|dock|lighthouse|airport/.test(p.name)) return false;
    const replacement = ART.eras[era].pieces.some((q) => q.name === p.name || Math.abs(p.x + p.w / 2 - q.x - q.w / 2) < (p.w + q.w) * 0.35);
    if (!replacement && points - start > duration * (0.3 + (p.x % 11) / 18)) return false;
    return !current.some((q) => q.name === p.name || (!q.back && q.name !== "wall" && q.x < p.x + p.w - 2 && p.x < q.x + q.w - 2));
  });
}
