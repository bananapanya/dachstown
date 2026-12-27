/** 잠깐 나타났다 사라지는 것들: 먼지, 불꽃놀이, 연기, 화살과 포탄. */
import { GY, RISE, clamp, noise } from "./art";

type Kind = "dust" | "burst" | "smoke" | "soot" | "arrow" | "stone" | "spark" | "tracer" | "shell" | "bomb" | "blast" | "debris";
type Effect = { kind: Kind; x: number; y: number; toX: number; toY: number; born: number; life: number; seed: number };
const COLORS = [
  ["#ffd05a", "#fff3b0"],
  ["#ff6a5a", "#ffb0a0"],
  ["#6ad5ff", "#d0f2ff"],
  ["#b08ae0", "#e6d4ff"],
];

export class Effects {
  private list: Effect[] = [];
  private seed = 0;

  /** 굴뚝 연기는 늘 피어오르고 느려서, 그것만으로 자주 그리지 않는다. */
  get busy() {
    return this.list.some((e) => e.kind !== "smoke");
  }

  add(kind: Kind, x: number, y: number, life: number, now: number, delay = 0, toX = x, toY = y) {
    if (this.list.length < 200) this.list.push({ kind, x, y, toX, toY, born: now + delay, life, seed: this.seed++ });
  }

  draw(ctx: CanvasRenderingContext2D, now: number, night: boolean) {
    this.list = this.list.filter((e) => now < e.born + e.life);
    const dot = (x: number, y: number, c: string, w = 1, h = 1) => {
      ctx.fillStyle = c;
      ctx.fillRect(Math.round(x), Math.round(y), w, h);
    };
    for (const e of this.list) {
      const age = (now - e.born) / e.life;
      if (age < 0) continue;
      if (e.kind === "debris") {
        for (let k = 0; k < 18; k++) {
          const r = noise(k, e.seed, 710);
          const t = Math.min(1, age * (1.05 + noise(k, e.seed, 711) * 0.7));
          const x = e.x + (r - 0.5) * (e.toX + 22 * t);
          const y = e.y - (1 - t) * e.toY * (0.3 + noise(k, e.seed, 712) * 0.6) - t * (1 - t) * (25 + 38 * r);
          if (t < 1) dot(x, y, ["#784234", "#e5b166", "#a9a4a1", "#524656"][k % 4], 2 + (k % 3), 1 + (k % 2));
        }
      } else if (e.kind === "dust") {
        const size = e.toX - e.x || 16;
        for (let k = 0; k < 26; k++) {
          const r = size * (0.3 + age) * noise(k, e.seed, 300);
          const a = noise(k, e.seed, 301) * Math.PI;
          if (noise(k, e.seed, 302) > age * 0.8)
            dot(e.x + Math.cos(a) * r, e.y - Math.sin(a) * r * 0.8, ["#d8cdb8", "#b5a890", "#8a7a68"][k % 3], age < 0.5 ? 2 : 1, age < 0.5 ? 2 : 1);
        }
      } else if (e.kind === "burst") {
        const t = Math.min(1, age * 1.6);
        for (let k = 0; k < 24; k++) {
          if (age >= 0.75 && k % 3) continue;
          const a = (k / 24) * Math.PI * 2;
          const r = 13 * t * t * (3 - 2 * t) * (k % 2 ? 1 : 0.6);
          dot(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r * 0.8 + age * age * 4, COLORS[e.seed % 4][k % 2], age < 0.5 ? 2 : 1, age < 0.5 ? 2 : 1);
        }
      } else if (e.kind === "spark") {
        for (let k = 0; k < 8; k++)
          if ((k + Math.floor(age * 12)) % 3) dot(e.x + (noise(k, e.seed, 303) - 0.5) * 22, e.y - noise(k, e.seed, 304) * 24, "#fff3b0");
      } else if (e.kind === "blast") {
        const r = 3 + Math.sqrt(age) * 7;
        for (let k = 0; k < 30; k++) {
          if (noise(k, e.seed, 307) < age * 1.1 - 0.15) continue;
          const a = noise(k, e.seed, 308) * Math.PI * 2;
          const far = noise(k, e.seed, 309) * r;
          const heat = far / r + age;
          dot(
            e.x + Math.cos(a) * far,
            e.y + Math.sin(a) * far * 0.8 - age * 4,
            heat < 0.45 ? "#fff3b0" : heat < 0.8 ? "#ffd05a" : heat < 1.15 ? "#ff8a3a" : "#5f5a66",
            2,
            2,
          );
        }
      } else if (e.kind === "tracer" || e.kind === "shell") {
        const x = e.x + (e.toX - e.x) * age;
        const y = e.y + (e.toY - e.y) * age;
        const s = Math.sign(e.toX - e.x);
        for (let k = 0; k < 4; k++) dot(x - s * k * 2, y, k < 2 ? "#fff3b0" : "#ffb347", 2, e.kind === "shell" ? 2 : 1);
      } else if (e.kind === "bomb") {
        dot(e.x + (e.toX - e.x) * age, e.y + (e.toY - e.y) * age * age, "#2b2a30", 2, 4);
      } else if (e.kind === "smoke" || e.kind === "soot") {
        // 부풀다가 잦아들며 옅어진다.
        const r = age < 0.5 ? 1.2 + age * 3 : 2.7 * (1.45 - age * 0.9);
        ctx.globalAlpha = 0.85 * (1 - age * 0.75);
        const cx = e.x + age * 11;
        const cy = e.y - age * 17;
        const shade = Math.min(2, Math.floor(age * 3));
        const color = (
          e.kind === "soot" ? ["#4a4550", "#5f5a66", "#777280"] : night ? ["#5d6480", "#525a78", "#475070"] : ["#b9b4bc", "#cfcbd2", "#e2dfe4"]
        )[shade];
        for (let j = -4; j <= 4; j++)
          for (let i = -4; i <= 4; i++) {
            const [x, y] = [Math.round(cx + i), Math.round(cy + j)];
            if (i * i + j * j <= r * r && y >= 0) dot(x, y, color);
          }
        ctx.globalAlpha = 1;
      } else {
        const x = e.x + (e.toX - e.x) * age;
        const high = (e.kind === "arrow" ? 34 : 26) * age * (1 - age);
        const y = e.y + (e.toY - e.y) * age - high;
        const s = Math.sign(e.toX - e.x);
        if (e.kind === "stone") {
          dot(x, y, "#6f6c70", 4, 4);
          dot(x, y, "#a5a19a", 3, 1);
        } else for (let k = 0; k < 5; k++) dot(x - s * k, y - (age < 0.5 ? -1 : 1) * Math.floor(k / 3), k ? "#6b4a32" : "#dfe5ee");
      }
    }
  }

  fireworks(from: number, to: number, now: number, count: number,high=0) {
    for (let i = 0; i < count; i++)
      this.add("burst", from + noise(i, this.seed, 305) * (to - from), 12 + RISE -high*0.84+noise(i, this.seed, 306) * (12+high*0.72), 1300, now, i * 420);
  }

  collapse(x: number, width: number, now: number) {
    this.add("dust", x + width / 2, GY - 3, 1100, now, 0, x + width / 2 + clamp(width * 0.8, 14, 40));
  }
}
