import { clamp, GY, noise, pen, surface, TOWN } from "./art";
import type { Land, Standing } from "./land";

type Roof = { image: HTMLCanvasElement; x: number; y: number; at: number; side: number };

export class Vortex {
  private roofs: Roof[] = [];
  private route: { from: number; to: number; at: number; duration: number } | null = null;

  // 피해 판정과 같은 순서로 이동한다. 다음 집까지의 거리는 시대마다 다르다.
  track(land: Land, now: number, damage: number, target: number) {
    const rank = Math.floor(damage) + 1;
    const next = damage < target && land.standing.find((s) => s.piece.breaks === rank && !s.ruined);
    const to = next ? next.x + next.piece.w / 2 : land.shore - 20;
    if (!this.route) {
      this.route = { from: land.x(105), to, at: now, duration: next ? 3600 : 10800 };
    } else if (this.route.to !== to) {
      this.route = { from: this.position(now), to, at: now, duration: next ? 1250 : 5200 };
    }
  }

  private position(now: number) {
    const { from, to, at, duration } = this.route!;
    const p = clamp((now - at) / duration);
    const drift = Math.max(0, now - at - duration);
    return from + (to - from) * p * p * (3 - 2 * p) - Math.min(240, to * 0.35) * (1 - Math.cos(drift / 2300));
  }

  lift({ piece: p, x }: Standing, now: number) {
    if (!p.breaks || p.breaks > 4 || p.name === "stone") return;
    // 원본 아틀라스의 윗부분만 떼어 낸다. 성은 양쪽 탑의 지붕을 따로 날린다.
    const towers = p.w > 80;
    const flat = /^(arc|flat|office|twin|needle|elevator)/.test(p.name);
    const w = towers ? Math.floor(p.w * 0.26) : p.w;
    const height = Math.round(p.h * (flat ? 0.27 : towers ? 0.4 : 0.52));
    const h = p.breaks === 4 ? Math.ceil((GY + (p.lane ?? 0) - p.y) / 3) : Math.max(7, height);
    for (const dx of towers ? [0, p.w - w] : [0]) {
      const image = surface(w, h);
      pen(image).putImageData(TOWN, -p.src[0] - dx, -p.src[1], p.src[0] + dx, p.src[1], w, h);
      this.roofs.push({ image, x: x + dx + w / 2, y: p.y + h / 2, at: now, side: dx ? 1 : -1 });
    }
  }

  draw(ctx: CanvasRenderingContext2D, now: number, t: number, high:number) {
    if (!this.route) return;
    const x = this.position(now);
    const base = GY + 9;
    const height=base+high;
    const bend = 12 * Math.sin(t * 2.1) - 10;
    const axis = (p: number) => x + bend * p + 4 * Math.sin(7 * p + t * 4);
    const radius = (p: number) => 5 + 10 * p + 35 * p ** 3;
    const rect = (a: number, b: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(a), Math.round(b), w, h);
    };
    ctx.save();
    ctx.globalAlpha = clamp(t * 1.5);
    rect(x - 24, base - 1, 48, 4, "#18243699");
    // 층마다 중심과 나선의 위상을 달리해 지면에서 구름까지 감아 올린다.
    for (let y = base; y >= 1-high; y--) {
      const p = (base - y) / height;
      const mid = axis(p);
      const r = Math.round(radius(p) + Math.sin(y * 0.64 + t * 8) * 2);
      const shade = Math.sin(y * 0.64 + t * 8);
      rect(mid - r - 2, y, 2 * r + 4, 1, "#23344cc9");
      rect(mid - r, y, 2 * r, 1, shade < 0 ? "#455977" : "#627e99");
      rect(mid - r, y, Math.ceil(r * 0.6), 1, shade < 0 ? "#718eab" : "#9dbbd0");
      rect(mid + r * 0.46, y, Math.ceil(r * 0.47), 1, shade < 0 ? "#1e314b" : "#384c67");
      if (shade > 0.72) rect(mid - r - 2, y, Math.round(r * 1.6), 1, "#cfedf5");
      const swirl = Math.sin(y * 0.15 + t * 5);
      rect(mid + swirl * r * 0.72, y, Math.ceil(r * 0.24), 1, "#d4edff55");
    }
    for (let i = 0; i < 11; i++) {
      const p = (i / 11 + t * 0.19) % 1;
      const r = radius(p) + 6;
      for (let j = 0; j < 26; j++) {
        const a = t * 6 + i * 2.4 + j * 0.083;
        if (Math.cos(a) < 0) continue;
        rect(axis(p) + Math.sin(a) * r, base - height*p + Math.cos(a) * 3 - j * 0.14, 3, 1, j < 6 ? "#f2ffff" : "#a9cfe5");
      }
    }
    // 나뭇조각과 먼지가 발치에서 빨려 올라간다.
    for (let i = 0; i < 85; i++) {
      const p = (noise(i, 2, 883) + t * (0.27 + noise(i, 3, 883) * 0.26)) % 1;
      const a = i * 5 + t * 7;
      const r = radius(p) + noise(i, 4, 883) * 20 + 16 * (1 - p) ** 10;
      const y = base - height*p + Math.cos(a) * 4;
      const color = i % 3 === 0 ? "#67422f" : i % 3 === 1 ? "#edbb74" : "#dbe3e5";
      rect(axis(p) + Math.sin(a) * r, y, 2 + (i % 4), 1 + (i % 2), color);
      if (i < 28) rect(x + Math.sin(a) * i, base - 3 + Math.cos(i + t * 5) * 4, 6, 3, i % 2 ? "#a78d76bf" : "#dfc9a5c9");
    }
    this.roofs = this.roofs.filter((roof) => now - roof.at < 2600);
    for (const roof of this.roofs) {
      const p = clamp((now - roof.at) / 2600);
      const side = roof.side;
      const angle = p * 7;
      const lift = clamp(p * 3);
      const cx = roof.x + (x - roof.x) * lift + side * Math.sin(angle) * (32 + 36 * p);
      const cy = roof.y + (22 - roof.y) * lift + (1 - Math.cos(angle)) * 4 - 57 * p ** 5;
      ctx.save();
      ctx.translate(Math.round(cx), Math.round(cy));
      ctx.rotate(side * (p * 2 + p * p * 6));
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(roof.image, -roof.image.width / 2, -roof.image.height / 2);
      ctx.restore();
    }
    ctx.restore();
  }
}
