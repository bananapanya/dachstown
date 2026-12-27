/** 산 아래 같은 땅에 들풀, 경작지, 정원, 공원이 차례로 들어선다. */
import { GY, H, clamp, noise, pen, surface, type Sheet } from "../../art";
import { season } from "../../season";
import type { Light } from "../../sky";
import type { EuropeLand } from "./land";

const petals = ["#fff4da", "#f35c67", "#ffb239", "#ed8ae0", "#9275e9"];
type Paint = (x: number, y: number, color: string, w?: number, h?: number) => void;

function gardenFrame(land: EuropeLand, era: string, phase: number, snow: boolean, stage: number, planting: number) {
  const end = land.x(land.era.city[0]) - 16;
  const field = surface(Math.max(210, end + 4), H);
  const ctx = pen(field);
  const dot: Paint = (x, y, c, w = 1, h = 1) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.floor(x), GY + Math.floor(y), w, h);
  };
  const wild = era === "camp" || (era === "village" && stage === 0);
  const farm = era === "village" || era === "medieval" || (era === "capital" && stage === 0);
  const start = 92;
  const width = Math.max(1, end - start);
  const seedWidth = Math.min(10, width);
  // The first strip is sown together. Each point plants a little farther toward the village.
  const plantedEnd = Math.min(end, start + seedWidth + Math.floor((width - seedWidth) * planting / 19));
  const ageAt = (x: number) => planting - Math.max(0, Math.ceil(19 * (x - start - seedWidth + 1) / Math.max(1, width - seedWidth)));
  const growing = era === "village" && !wild;
  if (wild || growing) {
    for (let x = 94; x < end - 2; x += 2) {
      if (!wild && x < plantedEnd) continue;
      const [road, radius] = land.road(x);
      const back = Math.max(10, Math.ceil(road + radius + 4));
      const near = 22 + Math.round(2 * Math.sin(x / 23));
      const y = back + Math.floor(noise(x, 0, 891) * (near - back + 1));
      if (back > near || noise(x >> 4, 0, 892) < 0.4 || noise(x, 1, 892) < 0.55) continue;
      const lean = Math.round(Math.sin(phase * Math.PI / 2 + x / 9));
      dot(x, y - 1, snow ? "#96aaa3" : "#628546", 1, 2);
      dot(x + lean, y - 2, snow ? "#e5efed" : "#93ad63");
      dot(x + 1, y, snow ? "#bdcec6" : "#78964e");
    }
    if (wild) return field;
  }
  const flowers = (x: number, y: number, i: number) => {
    const h = 2 + Math.floor(noise(i, 1, 895) * 4);
    dot(x, y - h, "#285639", 1, h + 1);
    dot(x - 1, y - 2, "#83aa37", 3, 1);
    const c = snow ? "#eefcff" : petals[Math.floor(noise(i >> 2, 4, 896) * 4.99)];
    dot(x - 1, y - h, c, 3);
    dot(x, y - h - 1, c, 1, 3);
    dot(x, y - h, "#ffed85");
  };
  // 산기슭부터 마을 어귀까지 이어지는 밭고랑
  const fieldEnd = growing ? plantedEnd : end;
  const youngCrop = (x: number, y: number, age: number) => {
    if ((x + y) % 3 !== 0) return;
    const h = 2 + Math.floor(age / 3);
    const lean = Math.round(Math.sin(phase * Math.PI / 2 + x / 9));
    dot(x, y - h + 1, snow ? "#98ada8" : "#638044", 1, h);
    const tip = ["#81a95b", "#94b75e", "#b1bd60", "#d0bd60"];
    dot(x + lean, y - h, snow ? "#e5efed" : tip[Math.min(3, Math.floor(age / 2))]);
  };
  for (let x = start; x < fieldEnd; x++) {
    const age = growing ? ageAt(x) : 10;
    const edge = x < 142 ? 6 + Math.floor((x - 92) * 0.24) : Math.round(land.road(x)[0] + land.road(x)[1] + 1);
    const back = Math.max(10, edge);
    const near = 22 + Math.round(2 * Math.sin(x / 23));
    const path = (x + 7) % 66 < 5;
    const soilBack = Math.max(back, near - 2 - age * 2);
    for (let y = soilBack; y <= near; y++) {
      if (path) dot(x, y, "#c39c64");
      else if (age < 8) dot(x, y, snow ? "#bfced4" : (near - y) % 3 === 0 ? "#7d8053" : "#939457");
      else if (farm) dot(x, y, snow ? "#bfced4" : (y + x) % 5 === 0 ? "#a66328" : "#bd822e");
      else dot(x, y, y === near ? "#304d38" : y === back ? "#a2c757" : "#4b823f");
    }
    if (path) continue;
    if (farm) {
      for (let y = soilBack + 1; y <= near; y += 3) {
        if (age < 8 + Math.floor(noise(x, y, 995) * 3)) {
          youngCrop(x, y, age);
          continue;
        }
        const h = 3 + Math.floor(noise(x, y, 891) * 4);
        const lean = Math.round(Math.sin((phase * Math.PI) / 2 + x / 9 + y * 0.35));
        dot(x, y - h, "#9f5d20", 1, h);
        const head = snow ? "#f7ffff" : noise(x, y, 893) < 0.38 ? "#ffa72a" : "#ffdd59";
        dot(x + lean, y - h - 1, head, 1, 3);
        dot(x + lean, y - h - 1, snow ? "#ffffff" : "#fff3a3");
      }
      if (!snow && age >= 10 && x % 11 === 0) flowers(x, near, x);
    } else if (x % 2 === 0 && (x > 145 || x < 101)) flowers(x, near - 1, x);
  }
  // 뒷쪽 밀밭. 화면이 넓으면 늘어난 땅에도 골을 낸다.
  if (farm) {
    for (let x = 277; x < fieldEnd; x++) {
      for (let j = 0; j < 3; j++) {
        const y = j * 3 + 1,
          h = 3 + Math.floor(noise(x, j, 994) * 4);
        if (growing && ageAt(x) < 8 + Math.floor(noise(x, j, 995) * 3)) {
          youngCrop(x, y, ageAt(x));
          continue;
        }
        dot(x, y - h, "#c28826", 1, h);
        dot(x + Math.round(Math.sin(phase * 1.57 + x / 11)), y - h - 1, snow ? "#edefff" : "#ffe364", 1, 3);
      }
    }
    if (stage >= 2) {
      for (const x of [116, 219]) {
        if (growing && (x >= plantedEnd || ageAt(x) < 5)) continue;
        dot(x, 6, "#694231", 2, 15);
        dot(x - 6, 10, "#704130", 14, 2);
        dot(x - 3, 10, "#a84632", 7, 6);
        dot(x - 2, 6, "#ffcc73", 5, 4);
        dot(x - 1, 7, "#382639");
        dot(x + 1, 7, "#382639");
        dot(x - 5, 5, "#744626", 11);
        dot(x - 2, 3, "#f5bc4e", 5, 2);
      }
    }
    return field;
  }
  // 연못을 도는 산책길, 잔디와 돌 가장자리.
  for (let x = 17; x < 149; x++) {
    for (let y = 3; y < 26; y++) {
      const ellipse = ((x - 58) / 37) ** 2 + ((y - 14) / 8) ** 2;
      if ((ellipse > 1 && ellipse < 1.48 && !(x > 60 && x < 72 && y < 12)) || (x >= 91 && Math.abs(y - (16 + Math.sin(x / 10) * 2)) <= 2))
        dot(x, y, snow ? "#e6eff9" : noise(x >> 1, y, 808) < 0.25 ? "#bf936f" : "#edd3a2");
    }
  }
  for (let i = 0; i < 32; i++) flowers(22 + i * 2, 25, i);
  for (let i = 0; i < 15; i++) flowers(144 + i * 2, 24, i + 12);
  if (stage < 2) return field;
  for (const x of [30, 91, 211]) {
    const y = x === 211 ? 21 : 14;
    for (const k of [1, 12]) dot(x + k, y - 6, "#303340", 1, 8);
    dot(x, y - 6, "#743c28", 14, 3);
    dot(x, y - 6, "#f5a961", 14);
    dot(x - 1, y - 2, "#753c2d", 16, 2);
    dot(x - 1, y - 2, "#fcb96b", 16);
  }
  for (const x of [24, 102, 175]) {
    dot(x, 1, "#293843", 1, 16);
    dot(x - 2, 0, "#313847", 5, 6);
    dot(x - 1, 1, "#ffeb9a", 3, 4);
    dot(x - 1, -1, "#313847", 3);
    dot(x, 15, "#293843", 2, 2);
  }
  if (stage < 3) return field;
  if (era === "capital") {
    for (let i = 0; i < 4; i++) {
      dot(113 + i, 5 - i, "#b38550", 25 - i * 2, 1);
      dot(114 + i, 2 - i, "#528148", 22 - i * 2);
    }
    for (const x of [115, 134]) dot(x, 6, "#f9e3a0", 2, 13);
    for (let i = 0; i < 7; i++) flowers(115 + i * 3, 7, i);
  } else {
    for (let i = 0; i < 18; i++) {
      dot(114 - i * 0.24, 1 + i, "#9c3c37", 2);
      dot(136 + i * 0.24, 1 + i, "#9c3c37", 2);
    }
    dot(111, 0, "#653848", 30, 3);
    dot(111, 0, "#ff8957", 30);
  }
  return field;
}

export class Garden {
  private key = "";
  private frames: HTMLCanvasElement[] = [];
  draw(
    ctx: CanvasRenderingContext2D,
    sheet: Sheet,
    land: EuropeLand,
    era: string,
    points: number,
    now: number,
    light: Light,
    snow: boolean,
    quiet: boolean,
  ) {
    const stage =
      era === "village"
        ? Number(points >= 33) + Number(points >= 42) + Number(points >= 60)
        : era === "capital"
          ? Number(points >= 360) + Number(points >= 390) + Number(points >= 430)
          : era === "modern" && points < 1250
            ? 2
            : 3;
    const planting = era === "village" ? clamp(Math.floor(points) - 33, 0, 29) : 0;
    const key = [land.width, era, snow, stage, planting, season].join("/");
    if (key !== this.key) {
      this.key = key;
      this.frames = [];
    }
    const park = land.era.path === "road" || era === "capital" || era === "industrial";
    const phase = park ? 0 : Math.floor(now / 370) % 4;
    const frame = (this.frames[phase] ??= gardenFrame(land, era, phase, snow, stage, planting));
    ctx.save();
    ctx.globalAlpha = 1 - light.dark * 0.56;
    ctx.drawImage(frame, 0, 0);
    ctx.restore();
    if (!park || quiet || stage < 2) return;
    const dot: Paint = (x, y, c, w = 1, h = 1) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), GY + Math.round(y), w, h);
    };
    // 연못 분수
    for (let i = -2; i <= 2; i++)
      for (let j = 0; j < 10; j++) {
        const t = (now / 1250 + j * 0.1) % 1;
        const c = era === "future" ? ["#90f9ff", "#fc99fe", "#baffcb"][Math.abs(i)] : light.dark > 0.6 ? "#7cbcee" : "#e1ffff";
        dot(57 + i * t * 6, 14 - 4 * t * (1 - t) * (17 - 4 * Math.abs(i)), c, 1, 2);
        if (t > 0.87) dot(55 + i * 6, 15, c, 4);
      }
    dot(53, 14, "#7995a1", 9, 2);
    dot(54, 13, "#d1e1ea", 7);
    if (light.dark > 0.7 || stage < 3) return;
    if (era !== "capital" && era !== "industrial") {
      const angle = Math.sin(now / 780) * 0.63;
      for (let j = 0; j < 14; j++) for (const k of [-3, 3]) dot(125 + k + j * Math.sin(angle), 2 + j * Math.cos(angle), "#504153");
      const x = 125 + 14 * Math.sin(angle),
        y = 2 + 14 * Math.cos(angle);
      dot(x - 4, y, "#fbac45", 9, 2);
      sheet.draw(ctx, "kid/1", 0, x - 1, y);
    }
    const t = now / 2200;
    const x = 183 + 34 * Math.sin(t);
    const dir = Math.cos(t) > 0 ? 1 : -1;
    const y = 22 - Math.abs(Math.sin(t * 7)) * 2;
    // 공원에 사는 흰 점박이는 세션을 뜻하는 닥스와 다른 외형이다.
    dot(x, y - 3, "#604345", 8, 4);
    dot(x, y - 4, "#fff7df", 8, 4);
    dot(x + 2, y - 4, "#925139", 3, 2);
    const head = x + (dir > 0 ? 6 : -2);
    dot(head, y - 6, "#fff7df", 5, 5);
    dot(head + (dir > 0 ? 0 : 3), y - 7, "#8e4b33", 2, 4);
    dot(head + (dir > 0 ? 3 : 1), y - 5, "#271e30");
    dot(head + (dir > 0 ? 5 : -1), y - 4, "#271e30");
    dot(x + (dir > 0 ? -1 : 8), y - 5, "#fff7df", 1, 3);
    const stride = Math.round(Math.sin(now / 140));
    dot(x + 1 + stride, y, "#fff7df", 2, 2);
    dot(x + 5 - stride, y, "#fff7df", 2, 2);
    dot(x + 4 + dir * 10, 20 - 4 * Math.abs(Math.sin(t * 4)), "#e84b34", 3, 3);
    dot(x + 4 + dir * 10, 20 - 4 * Math.abs(Math.sin(t * 4)), "#fff0b6", 2);
  }
}
