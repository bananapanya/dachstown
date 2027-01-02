import type { Sheet } from "../../art";
import type { Probe } from "../../inspection";

// 열차와 크레인 모두 같은 두 화차의 중심점을 사용한다.
export const wagons = [49, 64];
export const railStart = 872;
export const railOpen = 920;

// 부두의 설비는 시대가 바뀐 뒤에도 완공 전까지 이전 단계로 남는다.
const upgrades = [4, 46, 214, 485, railOpen, 1300, 1740];
export function portEquipment(age: number, points: number) {
  const tier = age > 0 && points < upgrades[age] ? age - 1 : age;
  return { tier, lift: tier >= 4 };
}
// 배와 화차가 모두 만차로 도착하므로 수입품은 두 야적 칸을 거친다.
const transfers = [
  ["ship", "quay"],
  ["ship", "quay"],
  ["wagon", "ship"],
  ["wagon", "ship"],
  ["quay", "wagon"],
  ["quay", "wagon"],
] as const;
export const pickup = 0.22,
  release = 0.8;
export function exchange(t: number) {
  const progress = Math.max(0, Math.min(transfers.length, (t - 6) / 3));
  const index = Math.min(Math.floor(progress), transfers.length - 1);
  const slot = index % 2;
  const [from, to] = transfers[index];
  const previous = index ? transfers[index - 1][1] : null;
  type Load = { slot: number; imported: boolean; at: "ship" | "wagon" | "quay" | "hook" };
  const loads: Load[] = [
    { slot: 0, imported: true, at: "ship" },
    { slot: 1, imported: true, at: "ship" },
    { slot: 0, imported: false, at: "wagon" },
    { slot: 1, imported: false, at: "wagon" },
  ];
  // 각 운반 단계에서 같은 화물의 위치만 바꾼다.
  for (let n = 0; n <= index; n++) {
    if (progress - n < pickup) break;
    const [source, target] = transfers[n];
    const item = loads[(source === "wagon" ? 2 : 0) + (n % 2)];
    item.at = progress - n < release ? "hook" : target;
  }
  return { slot, from, to, previous, phase: progress - index, loads };
}
export const depart = 24.5,
  stationArrival = 32,
  stationDeparture = 34;
/** 배가 한 번 들고 나는 시간(초). 열차도 여기에 맞춘다. */
export const voyageTime = 36;
/**
 * 항구 시계를 `dt`초 돌린다. 마을이 쉬면 짐을 다 옮기고 배와 열차가 부두에 서 있을 때 멈춘다.
 * 열차가 없으면 배가 밧줄을 풀기 직전까지 짐을 옮긴다.
 */
export function harborClock(elapsed: number, dt: number, resting: boolean, train: boolean) {
  const next = elapsed + dt;
  if (!resting) return next;
  const stop = train ? depart : 26;
  return Math.min(next, stop + voyageTime * Math.ceil((elapsed - stop) / voyageTime));
}
const smooth = (p: number) => p * p * (3 - 2 * p);
export function trainX(t: number, shore: number, station: number) {
  const port = shore - 54,
    hidden = station - 78;
  const between = (a: number, b: number, p: number) => Math.round(a + (b - a) * smooth(p));
  if (t < 1.5) return between(hidden, station, t / 1.5);
  if (t < 8.5) return between(station, port, (t - 1.5) / 7);
  if (t < depart) return port;
  if (t < stationArrival) return between(port, station, (t - depart) / (stationArrival - depart));
  if (t < stationDeparture) return station;
  if (t < 36) return between(station, hidden, (t - stationDeparture) / (36 - stationDeparture));
  return hidden;
}

type Rail = { mouth: number; level: number; stop: number; end: number };
export function freight(
  ctx: CanvasRenderingContext2D,
  sheet: Sheet,
  rail: Rail,
  ground: number,
  shore: number,
  era: string,
  points: number,
  t: number,
  dark: number,
  closed: boolean,
  resting: boolean,
  probe?: Probe,
) {
  const steam = era === "industrial",
    future = era === "future",
    night = dark > 0.55;
  const base = ground + rail.level,
    bottom = ground + 21;
  const height = (x: number) => Math.round(base + (bottom - base) * smooth(Math.min(1, Math.max(0, (x - rail.end) / 122))));
  const r = (x: number, y: number, w: number, h: number, color: string) => {
    x = Math.round(x);
    y = Math.round(y);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
    if (probe?.hint && probe.x >= Math.max(x, rail.mouth) && probe.x < x + w && probe.y >= y && probe.y < y + h) probe.hint = undefined;
  };
  const ink = "#202237",
    metal = night ? "#525570" : "#686775",
    trim = night ? "#bdbad0" : "#e2dcca";
  const accent = steam ? "#f4b952" : future ? "#6efff7" : "#f56836";
  const end = shore + 19,
    tip = rail.end + Math.round((end - rail.end) * Math.min(1, Math.max(0, (points - railStart) / (railOpen - railStart))));
  // 산 아래 승강장에서 해안으로 내려와 전경을 가로지르는 단선 철도.
  ctx.save();
  ctx.translate(-shore, 0);
  for (let x = rail.end; x < tip;) {
    const y = height(x);
    let b = x + 1;
    while (b < tip && height(b) === y) b++;
    r(x, y - 1, b - x, 5, night ? "#28283e" : "#594b4b");
    for (let i = x + ((5 - (x % 5)) % 5); i < b; i += 5) r(i, y - 1, 2, 5, steam ? "#ae754e" : metal);
    r(x, y, b - x, 1, future ? accent : trim);
    r(x, y + 2, b - x, 1, ink);
    r(x, y + 3, b - x, 1, metal);
    x = b;
  }
  r(tip - 3, height(tip) - 5, 3, 8, ink);
  r(tip - 4, height(tip) - 5, 5, 2, accent);
  const running = !closed && points >= railOpen;
  for (const x of [rail.stop + 4, shore - 61]) {
    if (x > tip) continue;
    const y = height(x);
    r(x, y - 14, 1, 14, ink);
    r(x - 1, y - 15, 4, 6, ink);
    r(
      x,
      y - 14,
      2,
      2,
      running && (x < rail.end ? t < 3 || t >= stationDeparture - 0.5 : t >= depart - 0.5 && t < depart + 4) ? "#60ffa2" : "#ff5139",
    );
  }
  if (!running) {
    ctx.restore();
    return null;
  }
  const x = trainX(t, shore, rail.stop);
  ctx.beginPath();
  ctx.rect(rail.mouth, 0, end - rail.mouth, bottom + 1);
  ctx.clip();
  //  차량마다 경사면에 맞춰 차축과 연결부의 높이를 잡는다.
  const wheel = (dx: number) => {
    const y = height(x + dx);
    r(x + dx - 2, y - 4, 5, 4, ink);
    r(x + dx - 1, y - 3, 3, 2, steam ? "#db5033" : trim);
  };
  for (let j = 0; j < 71; j++) r(x + j, height(x + j) - 4, 1, 2, ink);
  const y = height(x + 11);
  if (steam) {
    r(x + 1, y - 10, 17, 7, ink);
    r(x + 2, y - 9, 14, 2, "#427070");
    r(x + 3, y - 15, 4, 6, ink);
    r(x + 2, y - 16, 6, 2, "#c96b31");
    r(x + 14, y - 14, 9, 11, "#20625b");
    r(x + 13, y - 15, 11, 2, ink);
    r(x + 16, y - 12, 5, 5, "#ffbe58");
    r(x + 18, y - 12, 1, 5, ink);
    r(x + 1, y - 6, 22, 1, accent);
    // 시계가 멈춘 동안에는 연기가 공중에 굳어 버리므로 불을 줄여 둔다.
    for (let j = 0; j < (resting ? 0 : 5); j++) {
      const p = (t * 1.5 + j * 0.2) % 1;
      ctx.globalAlpha = (1 - p) * 0.8;
      r(x + 3 + (t < 10 ? -1 : 1) * p * 15, y - 19 - p * 11, 4 + Math.round(p * 6), 4, "#e5dfdc");
    }
    ctx.globalAlpha = 1;
  } else {
    r(x + 1, y - 9, 22, 6, future ? "#39447d" : "#154869");
    r(x + 4, y - 13, 18, 5, trim);
    r(x + 2, y - 11, 10, 3, night ? "#ffd577" : ink);
    r(x + 1, y - 6, 22, 2, accent);
    for (let i = 14; i < 22; i += 2) r(x + i, y - 11, 1, 4, metal);
    if (future) r(x + 6, y - 14, 13, 1, accent);
  }
  r(x, y - 8, 2, 2, "#ffed92");
  for (const i of [3, 9, 15, 21]) wheel(i);
  if (steam) for (let j = 3; j <= 21; j++) r(x + j, height(x + j) - 3 + Math.round(Math.sin(x * 0.45)), 1, 1, "#f9c973");
  const coach = height(x + 34);
  r(x + 25, coach - 11, 17, 8, steam ? "#a84631" : future ? "#41498b" : "#356793");
  r(x + 25, coach - 12, 17, 2, steam ? ink : trim);
  for (let i = 26; i < 41; i += 4) r(x + i, coach - 9, 3, 4, night ? "#ffc855" : "#a2dcdf");
  r(x + 25, coach - 5, 17, 1, accent);
  if (t > stationArrival + 0.15 && t < stationDeparture - 0.15) r(x + 31, coach - 9, 4, 7, ink);
  wheel(28);
  wheel(39);
  const loads = wagons.map((dx) => {
    const cx = x + dx,
      cy = height(cx);
    r(cx - 6, cy - 5, 13, 3, ink);
    r(cx - 6, cy - 5, 13, 1, accent);
    for (const a of [-5, 5]) r(cx + a, cy - 7, 1, 3, metal);
    wheel(dx - 4);
    wheel(dx + 4);
    return { x: cx - shore, y: cy - 5 };
  });
  ctx.restore();
  if (t >= stationArrival && t < stationDeparture) {
    const walk = (t - stationArrival) / (stationDeparture - stationArrival);
    for (const i of [0, 4]) {
      const u = i ? walk : 1 - walk;
      sheet.draw(ctx, "man/" + era + "/" + i, Math.floor(t * 8), 143 + u * 31, rail.level + 2 + 6 * Math.max(0, u * 4 - 3), !i);
    }
  }
  return loads;
}
