type Brush = CanvasRenderingContext2D;

function lamp(ctx: Brush, x: number, y: number, t: number) {
  const flame = 0.55 + 0.16 * Math.sin(t * 4 + x) + 0.09 * Math.sin(t * 9);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let r = 1; r <= 4; r++) {
    ctx.globalAlpha = flame / (r * 1.6);
    ctx.fillStyle = r === 1 ? "#fff29a" : "#ec751a";
    ctx.fillRect(x - r * 6, y - r * 7, r * 12, r * 14);
  }
  ctx.restore();
}

function clock(ctx: Brush) {
  const date = new Date();
  const minute = date.getMinutes() + date.getSeconds() / 60;
  ctx.save();
  ctx.translate(847, 116);
  ctx.fillStyle = "#fff6d8";
  ctx.fillRect(-11, -10, 22, 20);
  ctx.fillRect(-8, -12, 16, 24);
  for (const [angle, length, width, color] of [
    [(date.getHours() + minute / 60) / 12, 9, 3, "#38244a"],
    [minute / 60, 13, 2, "#38244a"],
    [date.getSeconds() / 60, 14, 1, "#e04619"],
  ] as const) {
    ctx.save();
    ctx.rotate(angle * 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fillRect(-width / 2, -length, width, length + 2);
    ctx.restore();
  }
  ctx.restore();
}

// These coordinates stay in the source plates, before the street is stretched.
export function townDetail(ctx: Brush, art: string, t: number, winter: boolean) {
  if (art === "square") clock(ctx);
  if (art === "quay") {
    lamp(ctx, 174, 203, t);
    lamp(ctx, 323, 228, t);
  }
  if (art === "alley") {
    ctx.save();
    ctx.scale(900 / 2172, 300 / 724);
    lamp(ctx, 75, 310, t);
    lamp(ctx, 138, 130, t);
    ctx.restore();
  }
  if (art === "market" && !winter) {
    // Flutter the loose ends below the line. In winter they're iced over.
    for (const [x, y, color] of [
      [442, 80, "#1855d9"], [478, 86, "#ffb72b"], [507, 91, "#e94140"],
      [540, 97, "#ffcf41"], [570, 101, "#1d60df"], [596, 105, "#ef4344"],
      [621, 106, "#ffc32c"], [649, 110, "#1251d8"], [679, 111, "#ffbe25"],
      [708, 113, "#ef4441"], [748, 111, "#ffca36"], [781, 108, "#1959d4"],
      [806, 104, "#ee3938"], [835, 99, "#ffbe25"], [860, 94, "#f14e49"],
    ] as const) {
      const gust = 5 + Math.round(5 * Math.sin(4 * t - x / 45));
      ctx.fillStyle = color;
      for (let j = 0; j < 6; j++)
        ctx.fillRect(x - 7 + j + Math.round(j * gust / 5), y + j * 3, 14 - j * 2, 3);
    }
  }
  if (art === "homes") {
    ctx.save();
    ctx.fillStyle = "#fffaf2";
    for (let i = 0; i < 8; i++) {
      const age = (t * 0.38 + i / 8) % 1;
      const r = Math.round(5 + 14 * age);
      ctx.globalAlpha = (winter ? 0.72 : 0.45) * (1 - age);
      const x = Math.round(1125 + 82 * age * age + 7 * Math.sin(t * 3 - age * 9));
      const y = Math.round(21 - 94 * age);
      ctx.fillRect(x - r, y - r / 2, r * 2, r);
      ctx.fillRect(x - r / 2, y - r, r, 2 * r);
    }
    ctx.restore();
  }
}

const dolphin = [
  "        ##",
  "        ###",
  "      #######",
  "    ##++++++++##",
  "   #+++++++++++##",
  "  #+++~~~~~~~#~####",
  " #++~~  ##~~~~~~~",
  " #+      ##",
  "##",
  "####",
];
const trout = [
  "      ##",
  "+   #####",
  "++##+++++##",
  " +++++++++#~",
  "++ ~~~~~~~~",
  "+    ++",
];

function splash(ctx: Brush, x: number, y: number, age: number) {
  if (age < 0 || age >= 1.3) return;
  age /= 1.3;
  ctx.save();
  ctx.globalAlpha = 1 - age;
  ctx.fillStyle = "#dcffff";
  const r = Math.round(8 + age * 35);
  for (const side of [-1, 1]) {
    ctx.fillRect(x + side * r - 9, y, 18, 2);
    ctx.fillRect(x + side * Math.round(r / 2) - 7, y + 3, 14, 1);
    for (let i = 1; i <= 5; i++) {
      const u = age * (1.5 + i * 0.23);
      if (u < 1) ctx.fillRect(x + side * Math.round(i * 6 * u), y - Math.round((98 - i * 14) * u * (1 - u)), 3, 3);
    }
  }
  ctx.restore();
}

function leap(ctx: Brush, elapsed: number, x: number, y: number, marine: boolean) {
  const duration = marine ? 1.6 : 0.95;
  if (elapsed > duration + 1.3) return;
  const u = elapsed / duration;
  const width = marine ? 112 : 66;
  const height = marine ? 44 : 29;
  if (u < 1) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 40, y - 90, width + 80, 90);
    ctx.clip();
    ctx.translate(Math.round(x + width * u), Math.round(y + 24 - 4 * (height + 24) * u * (1 - u)));
    ctx.rotate(Math.atan2(4 * (height + 24) * (2 * u - 1), width));
    const sprite = marine ? dolphin : trout;
    for (let j = 0; j < sprite.length; j++) {
      for (let i = 0; i < sprite[j].length; i++) {
        const p = sprite[j][i];
        if (p === " ") continue;
        ctx.fillStyle = p === "#" ? "#17345a" : p === "~" ? "#e2ffff" : marine ? "#519cce" : "#ff9549";
        ctx.fillRect(i * 2 - (marine ? 19 : 12), j * 2 - sprite.length, 2.3, 2.3);
      }
    }
    ctx.restore();
  }
  splash(ctx, x + 9, y, elapsed - 0.04);
  splash(ctx, x + width - 9, y, elapsed - duration + 0.23);
}

function finch(ctx: Brush, x: number, y: number, t: number) {
  const phase = t % 14;
  if (phase > 10) return;
  const flight = Math.max(0, 2 - phase, phase - 8);
  const hop = Math.min(3, Math.max(0, (phase - 3) * 2));
  ctx.save();
  ctx.globalAlpha = Math.min(1, (2 - flight) * 3);
  ctx.translate(Math.round(x + hop * 5 + (phase < 2 ? -1 : 1) * flight * 68),
    Math.round(y - flight * 48 - Math.abs(Math.sin(hop * Math.PI)) * 8));
  ctx.fillStyle = "#47293b";
  ctx.fillRect(-8, -11, 14, 10);
  ctx.fillRect(0, -16, 9, 10);
  ctx.fillRect(-14, -11, 8, 4);
  ctx.fillStyle = "#fff0c2";
  ctx.fillRect(-5, -6, 10, 4);
  ctx.fillRect(5, -14, 2, 2);
  ctx.fillStyle = "#ff9826";
  ctx.fillRect(9, -12, 5, 3);
  ctx.fillRect(1, -10, 7, 5);
  ctx.fillStyle = "#bc6931";
  const wing = flight ? Math.round(12 * Math.sin(24 * t)) : 0;
  ctx.fillRect(-9, -10 - wing, 9, 6 + wing);
  ctx.fillRect(-12, -10 - wing, 5, 4);
  ctx.restore();
}

export function outdoorDetails(ctx: Brush, art: string, t: number, winter: boolean) {
  switch (art) {
    case "bridge": leap(ctx, (t + 10) % 13, 252, 160, true); break;
    case "headland": finch(ctx, 402, 143, t); break;
    case "ruins": finch(ctx, 73, 57, t + 6); break;
    case "lake": if (!winter) leap(ctx, (t + 5) % 11, 459, 146, false); break;
    case "grove": if (!winter) leap(ctx, (t + 4) % 16, 620, 160, false); break;
    case "springhead":
    case "wheat":
      if (winter) break;
      for (let i = 0; i < 3; i++) {
        const a = t + i * 4;
        const x = Math.round((art === "wheat" ? 261 : 539) + i * 62 + 47 * Math.sin(a * 0.8));
        const y = Math.round(136 + 15 * Math.cos(a * 1.4) + 6 * Math.sin(a * 4));
        const w = 4 + Math.round(3 * Math.cos(a * 17));
        ctx.fillStyle = i === 1 ? "#ff7934" : "#fffcd5";
        ctx.fillRect(x - w, y - 5, w, 7);
        ctx.fillRect(x + 1, y - 5, w, 7);
        ctx.fillStyle = "#592545";
        ctx.fillRect(x, y - 3, 2, 7);
      }
      break;
    case "rapids":
    case "valley":
      if (winter) break;
      ctx.save();
      ctx.fillStyle = "#ecffff";
      for (let i = 0; i < 32; i++) {
        const age = (t * 0.7 + i * 0.381) % 1;
        const x = art === "rapids" ? 401 + (i * 53) % 106 : 313 + (i * 71) % 350;
        const y = art === "rapids" ? 178 : 166 + (i * 17) % 13;
        ctx.globalAlpha = 0.42 * Math.sin(Math.PI * age);
        ctx.fillRect(x + Math.round(age * 19), y - Math.round(age * (12 + i % 23)), 6 + i % 9, 2 + i % 4);
      }
      ctx.restore();
  }
}
