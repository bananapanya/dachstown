/** 유럽 문명이 건물을 짓고 무너뜨리는 순서. */
import type { Piece } from "../../art";
import type { Works } from "../../theme";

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

export const works: Works = {
  delay: (era, p) => openings[era][p.name] ?? (era === "modern" && p.name.startsWith("lamp") ? 8 + Number(p.name.slice(4)) * 7 : 0),
  span(era, p) {
    if (p.name.startsWith("lamp")) return 2;
    const big = p.breaks === 4 || p.w >= 40 || p.h >= 35;
    if (era === "camp") return 3;
    if (era === "capital") return big ? 70 : 20;
    if (era === "medieval" || era === "village") return big ? 12 : 5;
    return big ? 22 : 8;
  },
  linger: { village: 55, medieval: 98, capital: 360, industrial: 190, modern: 190, future: 265 },
  stays(p: Piece) {
    if (p.name === "tree" || p.name === "tunnel") return false;
    if (p.x < 280 && p.name !== "outpost" && p.name !== "yard" && p.x > 150) return false;
    return p.x < 706 || /bridge|dock|lighthouse|airport/.test(p.name);
  },
  roof(p) {
    if (p.name === "stone") return 0;
    if (/^(arc|flat|office|twin|needle|elevator)/.test(p.name)) return 0.27;
    // 성은 양쪽 탑의 지붕을 따로 날린다.
    return p.w > 80 ? 0.4 : 0.52;
  },
  burns: (p) => !/tree|bell|lamp|chimney|back|holo/.test(p.name),
};
