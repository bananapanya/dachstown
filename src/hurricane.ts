/** 바다에서 육지로 들어오는 비바람. 구름·파도는 건물 뒤에, 비와 파편은 앞에 그린다. */
import { clamp, GY, noise, pen, rgb, surface } from "./art";
import type { Land, Standing } from "./land";
import { theme } from "./theme";

type Fragment = { image: HTMLCanvasElement; x: number; y: number; at: number; seed: number };
const wrap = (n: number, span: number) => n - Math.floor(n / span) * span;

/** 반복 경계에서도 구름 덩어리의 윤곽이 이어지는 두 장의 도트 원화. */
function cloudBank(layer: number, night: boolean) {
  const width = 512, height = 54;
  const image = surface(width, height), ctx = pen(image);
  const palette = (night ? ["263043", "364357", "47546b", "58677a", "687784"] :
    layer ? ["43566b", "53677b", "637889", "788b98", "9aa9ae"] : ["718694", "8295a1", "94a6ad", "a9b8bb", "bfcbca"]).map(rgb);
  const smooth = (u: number) => u * u * (3 - 2 * u);
  const cloudNoise = (x: number, y: number, cell: number) => {
    const u = wrap(x, width) / cell, v = y / (cell * 0.44);
    const a = Math.floor(u), b = Math.floor(v), next = (a + 1) % (width / cell);
    const sx = smooth(u - a), sy = smooth(v - b);
    const seed = 811 + layer * 3;
    const upper = noise(a, b, seed) * (1 - sx) + noise(next, b, seed) * sx;
    const lower = noise(a, b + 1, seed) * (1 - sx) + noise(next, b + 1, seed) * sx;
    return upper + (lower - upper) * sy;
  };
  const pixels = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const bend = 6 * Math.sin(x * Math.PI / 128 + layer);
    const dy = (y - 25 - bend) / 20;
    const broad = cloudNoise(x + y * 0.8, y, 64);
    const folds = cloudNoise(x + y * 1.2, y, 32);
    const wisps = cloudNoise(x, y + broad * 7, 8);
    const depth = 0.97 * broad + 0.49 * folds + 0.14 * wisps - dy * dy - 0.39;
    if (depth < 0) continue;
    const light = 0.75 * folds + 0.6 * wisps - 0.48 * depth - dy * 0.33;
    const color = palette[clamp(Math.floor(light * 4 + 0.7), 0, 4)];
    const at = 4 * (y * width + x);
    for (let k = 0; k < 3; k++) pixels.data[at+k] = color[k];
    pixels.data[at+3] = Math.round(255 * Math.min(1, depth * 5));
  }
  ctx.putImageData(pixels, 0, 0);
  return image;
}

const banks: HTMLCanvasElement[][] = [];
export class Hurricane {
  private start: number;
  private ended = Infinity;
  private level: number;
  private pieces: Fragment[] = [];
  private skyline?: Path2D;
  private drawn?: Standing[];
  private skyHeight = -1;

  constructor(now: number, level: number) {
    this.start = now;
    this.level = level;
  }
  strengthen(level: number) {
    this.level = level;
  }
  easeOut(now: number) {
    this.ended = Math.min(this.ended, now);
  }
  finished(now: number) {
    return now >= this.ended + 1600;
  }
  private power(now: number) {
    return clamp((Math.min(now, this.ended) - this.start) / 2000) * clamp(1 - (now - this.ended) / 1600) * Math.min(1, 0.48 + this.level * 0.1);
  }

  behind(ctx: CanvasRenderingContext2D, land: Land, now: number, dark: number) {
    const night = dark > 0.55;
    const layers = banks[Number(night)] ??= [cloudBank(0, night), cloudBank(1, night)];
    if (!this.skyline || this.drawn !== land.standing || this.skyHeight !== land.extra) {
      this.drawn = land.standing;
      this.skyHeight = land.extra;
      this.skyline = new Path2D();
      this.skyline.moveTo(0, -land.extra);
      for (let x = 0; x < land.width; x++) {
        let y = 0;
        while (land.openSky(x, y)) y++;
        this.skyline.lineTo(x, y);
        this.skyline.lineTo(x + 1, y);
      }
      this.skyline.lineTo(land.width, -land.extra);
      this.skyline.closePath();
    }
    const t = (now - this.start) / 1000, power = this.power(now);
    ctx.save();
    ctx.clip(this.skyline);
    for (const [i, bank] of layers.entries()) {
      const y = Math.round(3 - i * 23 - Math.min(60, land.extra * 0.48));
      ctx.globalAlpha = power * (i ? 0.88 : 0.71);
      const offset = Math.floor(wrap(t * (i ? 37 : 14) + i * 127, bank.width));
      for (let x = -offset; x < land.width; x += bank.width) ctx.drawImage(bank, x, y);
    }
    ctx.restore();

    // 물결의 폭과 마루가 부서지는 때를 줄마다 달리한다. 부두와 땅 위에는 그리지 않는다.
    ctx.save();
    ctx.globalAlpha = power;
    for (let y = GY - 3; y < land.height; y += 4) {
      const step = 36 + Math.floor(noise(y, 0, 817) * 32);
      const offset = Math.floor(wrap(t * (14 + (y % 9)) + y * 59, step));
      for (let x = land.shore - offset; x < land.width; x += step) {
        const crest = Math.sin(t * 1.9 + y + x / 77);
        const w = 6 + Math.round((1 + crest) * 4);
        if (!land.openWater(x, y) || !land.openWater(x + w, y + 2)) continue;
        ctx.fillStyle = "#344e688f";
        ctx.fillRect(x + 2, y + 2, w, 1);
        ctx.fillStyle = "#7d9cae";
        ctx.fillRect(x, y + 1, w - 1, 1);
        if (crest > -0.2) {
          ctx.fillStyle = "#c6d9dd";
          ctx.fillRect(x + 1, y, w >> 1, 1);
          if (crest > 0.68) ctx.fillRect(x - 2, y - 1, 2, 1);
        }
      }
    }
    ctx.restore();
  }

  lift({ piece, x }: Standing, now: number) {
    const share = theme.works.roof(piece);
    if (!piece.breaks || !share || now >= this.ended) return;
    const atlas = theme.art.town;
    const [sx, sy] = piece.src;
    const top = Math.max(1, Math.floor(piece.h * share));
    // 중앙 탑이나 빈 모서리 대신 실제 지붕 픽셀이 있는 곳에서만 기왓장을 떼어 낸다.
    const count = Math.min(6, Math.ceil(piece.w / 8));
    for (let i = 0; i < count; i++) {
      const dx = Math.floor((i + 0.5) * piece.w / count);
      let dy = 0;
      while (dy < top && !atlas.data[((sy + dy) * atlas.width + sx + dx) * 4 + 3]) dy++;
      if (dy === top) continue;
      const left = Math.max(0, dx - 3);
      const w = Math.min(piece.w - left, 5 + i % 4), h = Math.min(piece.h - dy, 3 + i % 3);
      const image = surface(w, h), brush = pen(image);
      brush.putImageData(atlas, -sx - left, -sy - dy, sx + left, sy + dy, w, h);
      brush.clearRect(0, h - 1, 2, 1);
      brush.globalCompositeOperation = "source-atop";
      brush.fillStyle = "#283c5366";
      brush.fillRect(0, 0, w, h);
      this.pieces.push({ image, x: x + left + (w >> 1), y: piece.y + dy + (h >> 1), at: now, seed: i });
    }
  }

  front(ctx: CanvasRenderingContext2D, land: Land, now: number) {
    const t = (now - this.start) / 1000, height = land.height + land.extra;
    ctx.save();
    ctx.globalAlpha = this.power(now);
    // 대각선 빗줄기는 넓은 비구름 떼와 함께 밀려온다. 뒤쪽 비는 짧고 옅다.
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = "#2439513d";
    ctx.fillRect(0, -land.extra, land.width, height);
    ctx.globalCompositeOperation = "source-over";
    for (let i = 0; i < land.width * Math.min(height, 360) / 190; i++) {
      const far = i % 3 !== 0;
      const x = Math.floor(wrap(noise(i, 1, 824) * land.width - t * (far ? 96 : 157), land.width));
      if (Math.sin((x + t * 35) / 74) + 0.7 * Math.cos((x + t * 21) / 37) < noise(i, 2, 824) - 0.72) continue;
      const y = Math.floor(wrap(noise(i, 3, 824) * height + t * (far ? 54 : 86), height)) - land.extra;
      ctx.fillStyle = far ? "#bdcbd949" : "#dfecf58a";
      for (let k = 0; k < (far ? 2 : 4); k++) ctx.fillRect(x - 2 * k, y + k, 2, 1);
    }
    for (let i = 0; i < Math.ceil(land.width / 33); i++) {
      const x = Math.floor(wrap(noise(i, 1, 830) * land.width - t * (52 + i % 7 * 5), land.width));
      if (x > land.shore) continue;
      const y = GY - 4 - Math.round(noise(i, 2, 830) * 20 + Math.sin(t * 3 + i) * 5);
      ctx.fillStyle = i % 3 ? "#947c55" : "#56664e";
      ctx.fillRect(x, y, 3, 1);
      ctx.fillRect(x + 2, y - 1, 2, 1);
    }
    this.pieces = this.pieces.filter((piece) => now - piece.at < 1500);
    for (const { image, x, y, at, seed } of this.pieces) {
      const p = (now - at) / 1500;
      ctx.save();
      ctx.globalAlpha *= clamp((1 - p) * 4);
      ctx.translate(Math.round(x - (54 + seed * 8) * p), Math.round(y - (26 + seed * 2) * Math.sin(p * Math.PI) + 15 * p * p));
      ctx.rotate(Math.round(p * (8 + seed)) * Math.PI / 6);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, -(image.width >> 1), -(image.height >> 1));
      ctx.restore();
    }
    ctx.restore();
  }
}
