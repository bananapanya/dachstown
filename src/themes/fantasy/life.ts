import { GY, H, Sheet, clamp, noise, pen, shadow, surface, widthOf } from "../../art";
import { inside } from "../../inspection";
import { theme, type Frame, type Life } from "../../theme";
import { t } from "../../tongue";
import type { Notice } from "../../state";
import { Rally, bosses, clash, orders } from "./campaign";
import { bridgeCounter, Duel, motion } from "./combat";
import type { Basin } from "./land";
import { along, grainTrip } from "./routes";

type Ctx = CanvasRenderingContext2D;
const enemies = [
  ["bat", "goblin", "slime"],
  ["wolf", "orc", "spider"],
  ["giant", "orc", "wolf"],
  ["bat", "skeleton", "spider"],
  ["giant", "demon", "demon"],
];
const troopScale = [0.6, 0.78, 0.94, 1, 1.09];

function soldier(ctx: Ctx, f: Frame, name: string, frame: number, x: number, y: number, size: number, left: boolean, lift = 0) {
  const w = widthOf(name);
  shadow(ctx, x - w * size * 0.44, Math.round(w * size * 0.88), y - GY);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y - lift));
  ctx.scale(size, size);
  f.hero.draw(ctx, name, frame, -Math.floor(w / 2), -GY, left);
  ctx.restore();
}

function dot(ctx: Ctx, x: number, y: number, color: string, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), w, h);
}

export class Company implements Life {
  private task = orders([]);
  private victory: { kind: Notice["kind"]; start: number } | null = null;
  private courier = 0;
  private previous: number[] = [];
  private gains = new Set<number>();
  private raised = [-1e6, -1e6, -1e6];
  private lastVolley = -1;
  private fired = -1e6;
  private fireball: { start: number; x: number; y: number; target: number; floor: number } | null = null;
  // 3번은 다리 뒤편 교전이 쓰던 박자를 유지한다.
  private rearDuel = new Duel(3);
  private duels = [0, 1, 2, 4, 5].map((id) => new Duel(id));
  private rally = new Rally();
  private time = 0;
  private depotOpen = false;
  private firstSupply = 0;
  private cartSamples = new Map<number, HTMLCanvasElement>();
  private march = [0, 0, 0, 0];

  constructor(private land: Basin) {}

  clear() {
    this.previous = [];
    this.gains.clear();
    this.raised.fill(-1e6);
    this.rally.clear();
    this.fireball = null;
  }

  settle() {
    const open = this.land.post === "open";
    if (open && !this.depotOpen) this.firstSupply = this.time;
    this.depotOpen = open;
    // 섬광과 승전 깃발은 한 도트보다 작은 영토 증가도 알아볼 수 있게 한다.
    if (this.previous.some((x, i) => x > this.land.fronts[i])) this.clear();
    this.land.fronts.forEach((x, i) => {
      if (x > this.previous[i]) this.gains.add(i);
    });
    this.previous = this.land.fronts;
  }

  pace(): "busy" {
    // 세션이 쉬는 동안에도 행군과 공방은 이어진다.
    return "busy";
  }

  celebrate(kind: Notice["kind"], now: number) {
    if (kind !== "commit") this.rally.call(now);
    if (kind === "done" || (this.victory?.start === now && this.victory.kind === "push")) return;
    this.victory = { kind, start: now };
  }

  update(f: Frame) {
    this.task = orders(f.sessions);
    if (f.fleeing || f.ending) {
      this.victory = null;
      this.clear();
      // 경계는 기억해 둔다. 잊으면 재난 뒤 처음 얻은 땅에 깃발이 오르지 않는다.
      this.previous = this.land.fronts;
      return;
    }
    const { now, effects } = f;
    const dt = f.dt * (1 + this.task.pressure * 0.06);
    this.time += dt;
    if (this.gains.size && !f.touring) this.rally.call(now);
    this.rally.update(now);
    for (const i of this.gains) {
      const x = this.land.fronts[i];
      if (now - this.raised[i] > 1000) {
        this.raised[i] = now;
        effects.add("spark", x, GY + this.land.footing(x, i), 1350, now);
      }
    }
    this.gains.clear();
    if (this.victory && now - this.victory.start >= 4200) this.victory = null;
    if (this.task.supply || (!f.resting && (f.pc?.down || f.pc?.up))) {
      this.courier =
        (this.courier + f.dt * (this.task.supply ? 0.12 : 0.032 + 0.012 * Math.max(f.pc?.down ?? 0, f.pc?.up ?? 0))) % 1;
    }
    const since = (now - this.rally.start) / 1000;
    const counter = since < 3.8;
    // 증원군은 집결지까지 행군한다. 전선이 밀리거나 길이가 바뀌어도 지난 거리를 되감지 않는다.
    const durations = [7.6, 5.9, 4.6, Math.max(7, this.land.tracks.reserves.length / 28)];
    for (let i = 0; i < durations.length; i++) this.march[i] = (this.march[i] + dt / durations[i]) % 1;
    this.rearDuel.update(dt, counter, this.task.road);
    const supports = [this.task.pass, this.task.road, this.task.grove, this.task.grove, this.task.road];
    this.duels.forEach((duel, i) => duel.update(dt, counter, supports[i]));
    if (this.fireball && now - this.fireball.start >= 1050) {
      effects.add("blast", this.fireball.target, this.fireball.floor - 2, 390, now);
      this.fireball = null;
    }
    // 포구의 섬광, 반동, 포탄, 착탄을 같은 시각에서 시작한다.
    const volley = Math.floor(this.time / 1.51);
    if (this.lastVolley === volley) return;
    this.lastVolley = volley;
    const lane = volley % 3;
    if (lane === 1 && this.land.stage >= 2 && since < 5) return;
    const source = this.land.fronts[lane];
    const line = clash(this.time + 0.86, lane, this.task.pressure, since + 0.86).line;
    const foot = (x: number) => GY + this.land.footing(x, lane);
    if (lane === 0 && (counter || this.task.pass)) {
      const muzzle = source - 52;
      const y = foot(source - 58) - 7;
      const goal = source + line + 12;
      this.fired = now;
      effects.add("stone", muzzle, y, 860, now, 0, goal, foot(goal) - 4);
      effects.add("smoke", muzzle, y, 1100, now);
      effects.add("blast", goal, foot(goal) - 3, 510, now, 860);
    } else if (lane === 1 && !counter && !this.victory && this.land.stage >= 1) {
      const x = this.bossX() - 6;
      const target = source + line - 10;
      this.fireball = { start: now, x, y: foot(x) - 10, target, floor: foot(target) };
    } else if (counter || (lane === 2 && this.task.grove) || (!f.resting && volley % 2 === 1)) {
      const dir = counter || (lane === 2 && this.task.grove) ? 1 : -1;
      for (let k = 0; k < 3; k++) {
        const from = source - dir * (48 + k * 5);
        const goal = source + line + dir * (8 + k * 6);
        effects.add("arrow", from, foot(from) - 9, 860, now, k * 110, goal, foot(goal) - 3);
      }
    }
  }

  floor(ctx: Ctx, f: Frame) {
    if (f.over) return;
    const { land } = this;
    // 다리 위에는 물결을 그리지 않는다.
    for (let i = 0; i < 30; i++) {
      const y = 22 + ((f.tick * 2 + i * 11) % 23);
      dot(ctx, land.crossing + 25 + (i % 11) - 5, y, f.light.dark > 0.6 ? "#85add5" : "#d9fffe", 1, 1 + (i % 4));
      const p = (f.now / 1250 + i * 0.13) % 1;
      dot(ctx, land.crossing + 25 + (i % 2 ? -1 : 1) * p * 12, 46 - 14 * p * (1 - p) + (i % 3), "#bbecff", 2);
    }
    for (let y = 46; y < land.height; y++) {
      const { middle, radius } = land.river(y);
      const x = middle - radius + 1 + ((Math.floor(200 * noise(y, 7)) + Math.floor(f.tick / 2)) % (2 * radius - 5));
      if (y > land.roadY(x) - 5 && y < land.roadY(x) + 10) continue;
      if (y >= H && land.lanes.some(({ foot }) => Math.abs(y - foot(x)) < 4)) continue;
      dot(ctx, x, y, "#7bb6d4", 3);
    }
    if (f.ending) return;
    // 높은 하늘에만 떠 있는 봉인석. 파편은 섬으로 다시 떠오른다.
    if (land.extra >= 38 && !f.storm) {
      const x = land.x(213);
      const y = Math.round(Math.max(42 - land.extra, 14 - land.extra * 0.53) + 2 * Math.sin(f.now / 2100));
      f.sheet.draw(ctx, "island", 0, x, y - GY);
      for (let i = 0; i < 4; i++) {
        const t = (noise(i, 213) + f.now / 3600) % 1;
        dot(ctx, x + 13 + noise(i, 17) * 22, y + 6 - 16 * t, i % 2 ? "#acd6cb" : "#8db1ba", 1);
      }
    }
    for (let i = 0; i < 18; i++) {
      const t = (f.now / 2400 + noise(i, 2)) % 1;
      dot(ctx, land.x(751) + Math.sin(i * 2 + t * 2) * 6 + t * 12, 13 - t * 24, t < 0.4 ? "#ffb739" : "#ff6339");
    }
    for (let j = 0; j < 26; j++) {
      const x = land.x(751) + Math.round((j * 0.61 + 2 * Math.sin((j + 12) * 0.7)) * (j % 2 ? 1 : -1));
      dot(ctx, x, j + 12, Math.sin(j - f.now / 230) > 0.2 ? "#ffd151" : "#ff5c28", 1, 2);
    }
    for (let i = 0; i < 3; i++) {
      const x = this.land.fronts[i],
        y = GY + this.land.footing(x, i);
      const age = f.now - this.raised[i];
      const r = Math.min(1, age / 900);
      const h = age < 5500 ? 19 : 12;
      for (let j = 0; j < h; j++) dot(ctx, x, y - j, "#46213b");
      for (let j = 1; j <= 9; j++) {
        dot(ctx, x - j, y - h + 2 + Math.sin(j * 0.52 + f.now / 180), j === 3 ? "#ffe798" : "#2078d4", 1, j > 6 ? 3 : 5);
      }
      dot(ctx, x - 1, y - h, "#ffe595", 3, 2);
      if (age < 900)
        for (let k = 0; k < 18; k++) dot(ctx, x + Math.cos(k * 0.35) * r * 19, y - 4 + Math.sin(k * 0.35) * r * 7, "#fff4ac", 2);
    }
    // 나무 도시가 깨어나면 정령이 떠오른다.
    if (land.stage > 0) {
      for (let i = 0; i < 10; i++) {
        const t = (f.now / 5000 + noise(i, 12)) % 1;
        const x = land.x(204) + 8 + 68 * noise(i, 3) + 4 * Math.sin(i + t * 6);
        dot(ctx, x, 53 - t * 32, "#9cfff3", 1, Math.sin(t * 11) > 0 ? 2 : 1);
      }
    }
  }

  far(ctx: Ctx, f: Frame) {
    if (f.ending || f.fleeing) return;
    this.dragon(ctx, f);
    const { land } = this;
    if (this.task.supply || (!f.resting && (f.pc?.down || f.pc?.up))) {
      const t = this.courier;
      const back = t > 0.5;
      const p = back ? 2 - 2 * t : t * 2;
      const x = land.x(76) + (land.fronts[1] - land.x(76) - 45) * p;
      const y = -31 - Math.sin(p * Math.PI) * (16 + land.extra * 0.48);
      f.hero.draw(ctx, "griffin", f.tick, x, y, back);
      const cargo = back ? f.pc?.up : f.pc?.down;
      if (cargo || this.task.supply) {
        f.hero.draw(ctx, "crate", 0, x + 11, y + 4);
        dot(ctx, x + 12, GY + y, back ? "#ff9953" : "#6cf4ed", 3, 2);
      }
    }
    this.advance(ctx, f, 0);
    this.fight(ctx, f, 0);
  }

  private dragon(ctx: Ctx, f: Frame) {
    const { land } = this;
    const t = (f.now / 1000) % 28;
    // 퇴각 신호를 받아도 비행 경로를 유지한 채 불길만 거둔다.
    const phase = (t * Math.PI * 2) / 28;
    const angle = phase - (4.5 * Math.PI) / 14;
    const raid = land.stage >= 3;
    const dive = raid ? Math.max(0, Math.cos(angle)) : 0;
    const x = raid ? land.fronts[1] + 18 - 92 * Math.sin(angle) : land.x(711) + Math.sin(phase) * land.width * 0.096;
    const y = (14 - land.extra * 0.34 + Math.sin(phase * 7) * 4) * (1 - dive) + 27 * dive;
    const size = 0.49 + dive * 0.31;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(size, size);
    f.hero.draw(ctx, "wyrm", Math.floor(f.now / 155), -30, 16 - GY, raid ? Math.cos(angle) > 0 : Math.cos(phase) < 0);
    ctx.restore();
    if (!dive) return;
    const floor = land.roadY(x - 47);
    dot(ctx, x - 16, land.roadY(x), "#25163555", 32, 2);
    if (t < 3 || t > 6 || f.now - this.rally.start < 3000) return;
    const length = floor - y + 1;
    for (let j = 0; j < length; j++) {
      const r = Math.round(0.6 + j * 0.13);
      for (let i = -r; i <= r; i++) {
        const heat = Math.abs(i) / r + 0.5 * noise(i, j, f.tick);
        if (heat < 1.15)
          dot(ctx, x - 23 - (j / length) * 24 + i, y - 1 + j, heat < 0.45 ? "#fff3a1" : heat < 0.8 ? "#ffaf29" : "#e84329");
      }
    }
  }

  behind(ctx: Ctx, f: Frame) {
    if (f.fleeing || f.ending) return;
    // 협곡 입구의 앞바위와 다리 난간이 천막 입구를 가리지 않는 둔덕에 선다.
    const mouth = this.land.tracks.gorge.points[0][0];
    const at = Math.max(this.land.fronts[1] + 72, mouth + 20);
    const x = at + widthOf("field-camp") > this.land.crossing - 48 && at < this.land.crossing + 48 ? this.land.crossing + 48 : at;
    const dt = this.victory?.kind === "push" ? f.now - this.victory.start : 0;
    // 총공격에 쓰러진 야전 울타리는 다음 무리와 함께 돌아온다.
    const tall = 1 - clamp((dt - 550) / 550) + clamp((dt - 3500) / 700);
    const foot = this.land.roadY(x + 16) - 5;
    if (tall > 0.05) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.translate(Math.round(x), foot);
      ctx.scale(1, tall);
      f.hero.draw(ctx, "field-camp", 0, 0, -GY);
      ctx.restore();
    }
    if (dt > 0 && dt < 1100) {
      for (let k = 0; k < 12; k++) dot(ctx, x + 2 * k, foot - 17 * Math.sin((dt / 1100) * Math.PI) * noise(k, 3), "#f39e44", 2, 3);
    }
    if (this.land.stage < 4) this.advance(ctx, f, 3);
    this.advance(ctx, f, 1);
    this.road(ctx, f);
    this.grainCart(ctx, f, true);
  }

  among(ctx: Ctx, f: Frame) {
    if (f.fleeing || f.ending) return;
    // 돔과 행군하는 병사들 뒤로만 후광이 비친다.
    const { chapel } = this.land;
    if (chapel && !chapel.dark) this.halo(ctx, f, this.land.x(chapel.u) + 0.5, chapel.y - 32 + 0.5);
    this.bridgePost(ctx, f);
    this.advance(ctx, f, 2);
    this.fight(ctx, f, 2);
    this.flanks(ctx, f);
    this.grainCart(ctx, f, false);
  }

  private bridgePost(ctx: Ctx, f: Frame) {
    const { post, postX: x } = this.land;
    if (!post) return;
    const y = this.land.roadY(x) - 3;
    if (inside(f.probe, x - 11, y - (post === "captured" ? 5 : 16), 22, post === "captured" ? 7 : 18)) {
      const detail = {
        enemy: t("마왕군이 점령 중", "Held by the enemy"),
        captured: t("군기 파괴 · 울타리 공사 대기", "Enemy banner down · Awaiting repairs"),
        building: t("목수가 울타리를 세우는 중", "Carpenter rebuilding the fence"),
        open: t("운영 중 · 서쪽 농가에서 곡물 보급", "Supplied with grain from the western farm"),
      };
      f.probe.hint = { title: t("돌다리 동쪽 초소", "East bridge outpost"), detail: detail[post] };
    }
    const dark = f.light.dark > 0.45;
    const wood = dark ? "#785d58" : "#9d6d45";
    const rim = dark ? "#b2997e" : "#dfb87c";
    shadow(ctx, x - 10, 20, y - GY);
    if (post === "captured" || post === "building") {
      dot(ctx, x - 10, y - 1, wood, 11, 2);
      dot(ctx, x - 7, y - 2, "#993e44", 6, 2);
      dot(ctx, x - 11, y - 4, rim, 1, 4);
    }
    if (post === "captured") return;
    for (let i = 0; i < (post === "building" ? 3 : 6); i++) {
      const left = x - 9 + 3 * i;
      dot(ctx, left, y - 6, "#483240", 3, 7);
      dot(ctx, left + 1, y - 7, rim, 1, 6);
    }
    if (post === "building") {
      soldier(ctx, f, `man/${f.plan.era}/2`, 0, x + 4, y, 1, true);
      const swing = Math.sin(this.time * 5);
      dot(ctx, x + 1, y - 8 - 2 * swing, rim, 1, 4);
      dot(ctx, x, y - 9 - 2 * swing, "#aebbc3", 3, 2);
      return;
    }
    dot(ctx, x - 1, y - 16, wood, 2, 15);
    dot(ctx, x, y - 16, rim);
    for (let i = 1; i <= 8; i++) {
      const top = y - 15 + Math.sin(this.time * 3 - i * 0.55);
      dot(ctx, x + i, top, post === "enemy" ? "#a44050" : "#3e83b9", 1, i > 5 ? 3 : 5);
      dot(ctx, x + i, top, post === "enemy" ? "#de8269" : "#a9dcea");
    }
    if (post === "open") {
      dot(ctx, x - 9, y - 11, wood, 6);
      dot(ctx, x - 7, y - 10, "#42333e", 4, 5);
      dot(ctx, x - 6, y - 9, dark ? "#ffe7a2" : "#bb844b", 2, 3);
    }
  }

  private grainCart(ctx: Ctx, f: Frame, behindRail: boolean) {
    const land = this.land;
    const stops = land.grainStops;
    if (!stops || f.plan.damage >= 3) return;
    const trip = grainTrip(this.depotOpen ? this.time - this.firstSupply : this.time);
    const x = Math.round(stops.farm + (stops.delivery - stops.farm) * trip.progress);
    const night = f.light.dark > 0.5;
    // 길가의 받침과 자루는 짐을 들어 올리고 내려놓는 자리다.
    if (!behindRail) {
      for (const store of [stops.farm - 15, stops.delivery + 15]) {
        const foot = land.roadY(store) - 2;
        dot(ctx, store - 5, foot - 1, night ? "#5d4c4a" : "#85583f", 11, 2);
        f.hero.draw(ctx, "grain-sack", 0, store - 4, foot - 1 - GY);
      }
    }
    // 다리에서는 앞 난간을 나중에 합성해 바퀴가 난간을 뚫고 나오지 않게 한다.
    const onBridge = land.stage >= 3 && Math.abs(x - land.crossing) <= 37 + 14;
    if (onBridge !== behindRail) return;
    const foot = land.roadY(x) + 1;
    // 주민은 수레 뒤에서 민다. 정차하면 하역대와 적재함 사이로 몸을 기울인다.
    const handleSide = trip.returning ? 1 : -1;
    const reach = trip.moving ? 0 : 3 * Math.sin(Math.PI * trip.sacks) ** 2;
    const step = trip.moving ? Math.floor(x / 3) % 2 : 0;
    const handle = x + handleSide * 12;
    const porter = Math.round(handle - handleSide * reach);
    const handY = land.roadY(handle) - 3;
    shadow(ctx, x - 8, 16, foot - GY);
    f.hero.draw(ctx, `man/${f.plan.era}/2`, step, porter - 2, land.roadY(porter) + 1 - GY, trip.returning);
    for (let i = 0; i <= 6; i++)
      dot(ctx, x + handleSide * (5 + i), foot - 5 + (handY - foot + 5) * i / 6, night ? "#97836c" : "#a47750");
    // 두 자루는 나란히, 마지막 자루는 그 위에 얹어 빈 적재함과 다른 윤곽을 만든다.
    const store = trip.returning ? stops.delivery + 15 : stops.farm - 15;
    for (let i = 0; i < Math.ceil(trip.sacks); i++) {
      const lift = Math.min(1, trip.sacks - i);
      const bedX = x + [-6, 0, -3][i];
      const bedY = foot - (i === 2 ? 12 : 7);
      const bagX = bedX + (store - 3 - bedX) * (1 - lift);
      const bagY = bedY + (land.roadY(store) - 3 - bedY) * (1 - lift) - 4 * Math.sin(Math.PI * lift);
      f.hero.draw(ctx, "grain-sack", 0, Math.round(bagX), Math.round(bagY) - GY);
    }
    f.hero.draw(ctx, "grain-cart", step, x - 8, foot - GY, !trip.returning);
    const sacks = Math.floor(trip.sacks);
    const height = sacks ? 19 : 9;
    if (inside(f.probe, x - 8, foot - height, 17, height)) {
      const destination = this.depotOpen ? t("동쪽 초소", "East outpost")
        : land.stage === 2 ? t("장터", "Market") : t("동쪽 하역대", "East landing");
      const action = trip.moving ? trip.returning ? t("농가로 복귀", "Returning to the farm") : destination
        : trip.returning ? t("하역 중", "Unloading") : t("싣는 중", "Loading");
      f.probe.hint = { title: t("곡물 수레", "Grain cart"),
        detail: (sacks ? t("곡물 "+sacks+"자루",sacks+" grain "+(sacks===1?"sack":"sacks")) : t("빈 수레","Empty cart"))+" · "+action,
        sample: this.cartSample(sacks) };
    }
  }

  private cartSample(sacks: number) {
    let sample = this.cartSamples.get(sacks);
    if (!sample) {
      sample = surface(17, 20);
      const ctx = pen(sample), sheet = new Sheet(theme.art);
      for (let i = 0; i < sacks; i++)
        sheet.draw(ctx, "grain-sack", 0, [2, 8, 5][i], (i === 2 ? 8 : 13) - GY);
      sheet.draw(ctx, "grain-cart", 0, 0, 20 - GY);
      this.cartSamples.set(sacks, sample);
    }
    return sample;
  }

  /** 반격 때 뒤쪽 성문에서 나와 방패병을 지나쳐 달리는 기병대. */
  private charge(ctx: Ctx, f: Frame) {
    const { land } = this;
    const elapsed = (f.now - this.rally.start) / 1000;
    if (elapsed >= 5) return;
    for (let k = 0; k < 4; k++) {
      const t = (elapsed - k * 0.32) / (3.18 + k * 0.11);
      if (t < 0 || t > 1) continue;
      const x = land.fronts[1] - 117 + 158 * t;
      const y = land.roadY(x) + (k % 2 ? -3 : 1);
      const gallop = t * 24 + k;
      ctx.save();
      ctx.globalAlpha = clamp(Math.min(t * 9, (1 - t) * 5));
      const mounted = land.stage >= 2;
      soldier(
        ctx,
        f,
        mounted ? "knight" : "guard",
        mounted && t > 0.74 && t < 0.9 ? 4 : Math.floor(gallop) % (mounted ? 4 : 2),
        x,
        y,
        0.77 - (k % 2) * 0.07,
        false,
        Math.sin((gallop * Math.PI) / 2) * 0.8,
      );
      for (let j = 0; j < 4; j++) dot(ctx, x - j * 3 - 6, y - 1 - Math.sin(j + f.tick) * 2, "#ebc88b", 2);
      ctx.restore();
    }
  }

  private bridgeFormation(ctx: Ctx, f: Frame, age: number) {
    const { brace, shot, gap, charge } = bridgeCounter(age);
    const land = this.land, x = land.fronts[1];
    const foot = (at: number) => land.roadY(at);
    const foe = enemies[land.stage][1];
    for (let i = 0; i < 2; i++) {
      const guard = x - 9 - i * 5 + brace * 5;
      soldier(ctx, f, "guard", 4, guard, foot(guard) - i * 3, 0.85, false);
      const enemy = x + 13 + i * 8 + gap * (9 + i * 5);
      const hit = shot[i] >= 1 && shot[i] < 1.65;
      soldier(ctx, f, foe, hit ? 5 : f.tick % 2, enemy, foot(enemy) + (i ? 3 : -3) * gap, 0.82, true);
    }
    shot.forEach((t, i) => {
      const bow = x - 31 - 5 * i, startY = foot(bow) - 9 - i;
      soldier(ctx, f, "archer", t < -0.9 ? 0 : t < 0 ? 2 : t < 0.6 ? 3 : 0, bow, foot(bow) - i, 0.78, false);
      if (t < 0 || t >= 1) return;
      const target = x + 13 + (i % 2) * 8;
      const ax = bow + 6 + (target - bow - 6) * t;
      const ay = startY + (foot(target) - 7 - startY) * t - 42 * t * (1 - t);
      dot(ctx, ax - 4, ay, "#8b6247", 4);
      dot(ctx, ax, ay, "#fff1c1", 2);
    });
    for (let i = 0; i < 2; i++) {
      const at = x - 54 - i * 11 + (92 + i * 4) * charge;
      const pose = charge === 0 ? 0 : charge > 0.55 && charge < 0.85 ? 4 : Math.floor(charge * 23) % 4;
      soldier(ctx, f, "knight", pose, at, foot(at) + i * 2, 0.82, false);
      if (charge > 0.05 && charge < 0.96) dot(ctx, at - 12, foot(at) - i, "#ccab80", 3);
    }
  }

  private bossX() {
    return this.land.fronts[1] + 54;
  }

  private road(ctx: Ctx, f: Frame) {
    if (f.fleeing || f.ending) return;
    const { land } = this;
    const rallyAge = (f.now - this.rally.start) / 1000;
    if (land.stage >= 2 && rallyAge >= 0 && rallyAge < 5) this.bridgeFormation(ctx, f, rallyAge);
    else {
      this.charge(ctx, f);
      this.fight(ctx, f, 1);
    }
    const boss = bosses[land.stage];
    const elapsed = this.victory && this.victory.kind !== "done" ? f.now - this.victory.start : 0;
    const x = this.bossX();
    if (elapsed < 900 || elapsed > 3700) {
      const raise = elapsed > 3700 ? (elapsed - 3700) / 500 : 1 - clamp(elapsed / 900);
      ctx.save();
      ctx.translate(Math.round(x), land.roadY(x));
      ctx.imageSmoothingEnabled = false;
      ctx.scale(0.78, 0.78 * raise);
      f.hero.draw(ctx, boss, Math.floor(f.now / 350), -Math.floor(widthOf(boss) / 2), -GY, true);
      ctx.restore();
    } else {
      for (let i = 0; i < 5; i++) dot(ctx, x - 4 + i * 2, land.roadY(x) - (i % 2) * 2, "#ffd354", 2, 2 + (i % 2) * 2);
    }
    if (this.fireball) {
      const ball = this.fireball;
      for (let j = 7; j >= 0; j--) {
        const t = clamp((f.now - ball.start) / 1050 - j * 0.025);
        const y = ball.y + (ball.floor - 2 - ball.y) * t - 80 * t * (1 - t);
        dot(
          ctx,
          ball.x + (ball.target - ball.x) * t,
          y,
          j === 0 ? "#fff3ae" : j <= 3 ? "#ffa023" : "#e74325",
          j < 3 ? 3 : 2,
          j < 3 ? 3 : 1,
        );
      }
    }
  }

  /** 일륜 바깥의 얇은 빛 고리. 낮에는 풀밭에 번지고 밤에는 광량을 낮춘다. */
  private halo(ctx: Ctx, f: Frame, x: number, y: number) {
    const pulse = 0.5 + 0.5 * Math.sin(f.now / 1250);
    const r = 13 + pulse;
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = (0.85 + 0.15 * pulse) * (1 - 0.42 * f.light.dark) * (1 - f.light.gloom);
    const light = ctx.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, "#ffefb23a");
    light.addColorStop(0.35, "#ffe69450");
    light.addColorStop(0.48, "#ffdf842d");
    light.addColorStop(0.53, "#fff0b580");
    light.addColorStop(0.59, "#ffdf8428");
    light.addColorStop(1, "#ffd16b00");
    ctx.fillStyle = light;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }

  /** 등불의 번짐은 작은 광원 부근에만 겹쳐 도트의 윤곽을 살린다. */
  near(ctx: Ctx, f: Frame) {
    const land = this.land;
    if (land.height <= H || f.ending || f.fleeing || f.plan.damage >= 3 || f.light.dark < 0.18) return;
    const { chapel } = land;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const lamp = (u: number, y: number, size: number, hue: string) => {
      if (y - size > land.height) return;
      const x = land.x(u);
      const r = size * (1 + 0.04 * Math.sin(f.now / 204 + x));
      const pool = ctx.createRadialGradient(x, y, 0, x, y, r);
      pool.addColorStop(0, hue + "72");
      pool.addColorStop(0.28, hue + "32");
      pool.addColorStop(1, hue + "00");
      ctx.fillStyle = pool;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    ctx.globalAlpha = f.light.dark * 0.45;
    if (land.marketOpen) {
      lamp(348, 103, 26, "#ff9a39");
      lamp(409, 103, 25, "#ff9a39");
      lamp(385, 124, 24, "#ff8027");
    }
    if (chapel) lamp(chapel.u, chapel.y - 7, 15, chapel.dark ? "#ff4722" : "#81bdff");
    if (Math.abs(land.frontDistance(480, 144)) > 56) lamp(480, 128, 14, "#ff9a39");
    if (land.imperialCity) {
      lamp(815, 83, 22, "#ff4822");
      lamp(840, 109, 19, "#c65aff");
      lamp(840, 131, 12, "#bd64ff");
      lamp(920, 129, 22, "#ff5822");
      lamp(895, 101, 14, "#ff6a32");
    }
    ctx.restore();
  }

  private trades(ctx: Ctx, f: Frame) {
    const night = f.light.dark > 0.5;
    for (const { kind, x, y } of this.land.workplaces) {
      if (kind === "mill") {
        // 천은 살대의 한쪽에만 걸어 네 날개의 회전 방향을 드러낸다.
        const hub = y - 15;
        for (let arm = 0; arm < 4; arm++) {
          const a = this.time * 0.51 + arm * Math.PI / 2 + 0.48;
          const dx = Math.cos(a), dy = Math.sin(a);
          for (let i = 1; i <= 11; i++) {
            dot(ctx, x + i * dx, hub + i * dy, night ? "#392d3d" : "#694744");
            if (i < 5) continue;
            for (let j = 1; j <= 2; j++) {
              const cloth = i % 3 ? (night ? "#908a87" : "#ddc59a") : (night ? "#716d77" : "#b49472");
              dot(ctx, x + dx * i - dy * j, hub + dy * i + dx * j, cloth);
            }
          }
        }
        dot(ctx, x - 1, hub - 1, "#563948", 3, 3);
        dot(ctx, x, hub, night ? "#9a745a" : "#e6b976");
        continue;
      }
      if (y >= this.land.height) continue;
      if (kind === "barn") {
        for (const i of [0, 1]) {
          const t = this.time * 0.42 + i * 2;
          soldier(ctx, f, "sheep", 0, x - 6 + 13 * i + 3 * Math.sin(t), y + 6 + i * 4, 1, Math.cos(t) < 0);
        }
        continue;
      }
      if (kind === "smithy") {
        const beat = this.time % 1.6;
        const swing = clamp((beat - 0.3) * 3) - clamp((beat - 0.67) * 10);
        soldier(ctx, f, `man/${f.plan.era}/2`, 0, x + 5, y + 1, 1, true);
        for (let k = 0; k < 4; k++) dot(ctx, x + 3 - k, y - 5 - k * swing, "#985f42");
        dot(ctx, x - 1, y - 6 - 4 * swing, night ? "#88818b" : "#b9b1a4", 3, 2);
        dot(ctx, x - 1, y - 5, "#db8342", 3);
        if (beat > 0.74 && beat < 1.04) {
          const t = (beat - 0.74) / 0.3;
          for (const k of [-4, -2, 3]) dot(ctx, x + k * t, y - 5 - Math.sin(t * 3) * Math.abs(k), "#ffd071");
        }
        dot(ctx, x - 11, y - 7, "#ed8541", 3, 2);
        dot(ctx, x - 10, y - 7 - (f.tick % 2), "#ffd87b", 1, 2);
        ctx.save();
        for (let i = 0; i < 4; i++) {
          const t = (this.time * 0.37 + i / 4) % 1;
          ctx.globalAlpha = 0.5 * (1 - t);
          dot(ctx, x - 11 + t * 6, y - 23 - 10 * t, "#bab1a3", 3 + i % 2, 2);
        }
        ctx.restore();
        continue;
      }
      // 사격은 병영 마당 안에서만 반복한다.
      const t = this.time % 3.1;
      const start = x - this.land.x(27);
      soldier(ctx, f, "archer", t < 1 ? 2 : t < 1.45 ? 3 : 0, start, y - 3, 0.78, false);
      if (t >= 1 && t < 1.45) {
        const u = (t - 1) / 0.45;
        const tip = start + 6 + (x - start - 6) * u;
        const h = y - 10 + 3 * u - Math.sin(u * Math.PI);
        dot(ctx, tip - 5, h, "#614237", 5);
        dot(ctx, tip, h, "#c7bcab");
      }
    }
  }

  /** 신전 순례와 제련소 일꾼은 성 안의 돌길을 따른다. */
  private citadel(ctx: Ctx, f: Frame) {
    const land = this.land;
    const lift = land.x(927) + 9;
    const cable = Math.round(6 + 5 * Math.cos(this.time * 1.46));
    dot(ctx, lift, 87, "#412a37", 1, cable);
    f.sheet.draw(ctx, "crate", 0, lift - 2, 92 + cable - GY);
    for (let k = 0; k < 2; k++) {
      const t = (this.time / 5.2 + k + 0.15) % 2;
      const loaded = t > 1;
      const u = loaded ? 2 - t : t;
      const x = land.x(898 + 35 * u);
      const y = 107 - Math.floor(u * 4) + (loaded ? 2 : -1);
      const pose = Math.floor(this.time * 4 + k) % 2;
      soldier(ctx, f, "goblin", pose, x, y, 0.65, loaded);
      if (loaded) f.sheet.draw(ctx, "crate", 0, x - 6, y - 2 - GY - pose);
    }
    // 수문에서 떨어지는 용암과 용광로의 불티.
    for (let i = 0; i < 7; i++) {
      const t = (this.time + i * 0.37) % 1;
      dot(ctx, land.x(895) - 6 + 4 * t + (i % 3), 88 - 10 * t, t < 0.5 ? "#ee9955" : "#a85950");
      if (i < 4) dot(ctx, land.x(920) + i - 2 - t, 125 + 7 * t, "#fbb463", 1, 2);
    }
    const shrine = land.x(840);
    for (let i = 0; i < 6; i++) {
      const a = this.time * 0.78 + i * Math.PI / 3;
      dot(ctx, shrine + 6 * Math.cos(a), 109 + 2 * Math.sin(a), i % 2 ? "#dda4e8" : "#a573bd");
    }
    if (land.height <= 140) return;
    const dark = f.light.dark > 0.5;
    const robe = dark ? "#45325b" : "#765286";
    const trim = dark ? "#ac8164" : "#dfb47c";
    for (let i = 0; i < 2; i++) {
      const t = (this.time / 9 + i) % 2;
      const u = clamp((t < 1 ? t : 2 - t) * 1.25);
      const x = land.x(832 + 8 * u) + (i ? -3 : 3);
      const y = Math.round(157 - 15 * u);
      const hand = t < 1 ? 1 : -1;
      const step = u < 1 ? Math.floor(this.time * 3 + i) % 2 : 0;
      shadow(ctx, x - 4, 8, y - GY);
      dot(ctx, x - 3, y - 2, "#30223d", 7, 2);
      dot(ctx, x - 2, y - 7, robe, 5, 6);
      dot(ctx, x - 2, y - 2, trim, 5);
      dot(ctx, x, y - 6, trim, 1, 4);
      dot(ctx, x - 2, y - 9 + step, "#352238", 5, 3);
      dot(ctx, x - 1, y - 10 + step, robe, 3, 2);
      dot(ctx, x + hand, y - 8 + step, "#e5a4e8");
      dot(ctx, x + hand * 3, y - 7, trim, 1, 7);
      dot(ctx, x + hand * 3, y - 9, "#d29fdd", 1, 2);
    }
  }

  /** 여울 양쪽에서 증원군이 합류한다. 진격 중에도 공방과 보급은 같은 길 위에서 이어진다. */
  private flanks(ctx: Ctx, f: Frame) {
    const { land } = this;
    if (land.height <= H) return;
    const glint = f.light.dark > 0.5 ? "#486477" : "#94bbaf";
    for (let i = 0; i < 5; i++) {
      const d = (f.tick + i * 8) % 13;
      dot(ctx, land.springX - 2 + i - Math.floor(d / 5), 113 + d, glint, 1, 2);
      const t = (this.time * 0.6 + i * 0.37) % 1;
      dot(ctx, land.springX - 10 + i * 5 + 3 * t, 128 + i, glint, Math.round(4 * Math.sin(Math.PI * t)));
    }
    if (land.imperialCity) this.citadel(ctx, f);
    if (f.plan.damage < 3) this.trades(ctx, f);
    for (const [u, y] of [
      [855, 98],
      [756, 139],
      [827, 146],
      [853, 146],
    ]) {
      const x = land.x(u);
      if (y - 9 > land.height || x < land.fronts[2] + 50) continue;
      dot(ctx, x - 2, y + 1, "#483243", 5, 3);
      dot(ctx, x - 4, y, "#432034", 9, 2);
      dot(ctx, x - 3, y, "#af7b5a", 7);
      for (let i = -3; i <= 3; i++) {
        const h = 3 + Math.floor(4 * noise(i, f.tick, u)) - Math.abs(i);
        dot(ctx, x + i, y - h, "#ff5626", 1, h);
        dot(ctx, x + i, y - h * 0.5, "#ffdc65", 1, Math.ceil(h * 0.5));
      }
    }
    if (land.marketOpen && f.plan.damage < 3) {
      // 광장에 장을 보러 오는 주민은 좌판의 앞쪽을 돌고, 등불은 해 질 무렵 켜진다.
      for (let k = 0; k < 6; k++) {
        const t = (this.time / (6 + k) + 0.41 * k) % 2;
        const x = land.x(339 + (t < 1 ? t : 2 - t) * 70);
        const y = 132 + Math.round(4 * Math.cos(t * Math.PI) + (k % 3) * 2);
        soldier(ctx, f, k === 2 ? "kid/1" : `man/${f.plan.era}/${k}`, Math.floor(this.time * 4 + k) % 2, x, y, 1, t >= 1);
      }
      for (const u of [348, 409]) {
        dot(ctx, land.x(u) - 1, 101, "#662c33", 3, 5);
        dot(ctx, land.x(u) - 1, 102, f.light.dark > 0.28 ? "#ffec8a" : "#ee9150", 3, 3);
      }
    }
    // 사선 길은 윗마을과 여울을 잇는다. 원경에서 내려오며 조금씩 커진다.
    for (const [i, route] of land.links.entries()) {
      const t = (this.time / (14 + i) + i * 0.39) % 2;
      const p = along(route, t < 1 ? t : 2 - t);
      // 성문 안쪽은 방벽에 가려졌다가 계단부터 보인다.
      if ((i === 1 && p.y < 99 && Math.abs(land.frontDistance(371, 92)) > 64) || (i === 2 && p.y < 88)) continue;
      const enemy = i === 2 || (i === 1 && land.frontDistance(371, 92) < 0);
      const name = enemy ? "orc" : i === 1 ? "guard" : `man/${f.plan.era}/0`;
      soldier(ctx, f, name, Math.floor(this.time * 5) % 2, p.x, p.y, 0.7 + p.y / 440, p.left !== t > 1);
    }
    for (const [index, { center, foot }] of land.lanes.entries()) {
      if (index === 1 && land.height <= H + H / 2) continue;
      const lane = index + 3;
      const since = (f.now - this.rally.start) / 1000;
      const { line } = clash(this.time, lane, this.task.pressure, since);
      const contact = center + line;
      const enemy = index ? ["goblin", "orc", "giant", "skeleton", "demon"][land.stage] : enemies[land.stage][1];
      // 주민과 짐말은 후방에서만 왕래한다.
      for (let k = 0; k < 7; k++) {
        const t = (this.time / (10 + k) + 0.23 * k) % 2;
        const x = land.x(40 + k * 78 + 62 * (t < 1 ? t : 2 - t));
        if (x > center - 102) continue;
        const name = k === 3 ? "horse" : k === 1 && index ? "sheep" : `man/${f.plan.era}/${k % 3}`;
        soldier(ctx, f, name, Math.floor(this.time * 4 + k) % 2, x, foot(x) + (k % 3), 1, t >= 1);
      }
      for (const side of [-1, 1]) {
        const ally = side < 0;
        const span = Math.min(154, (ally ? center : land.width - center) - 15);
        for (let k = 0; k < 5; k++) {
          const t = (this.time * (index ? 0.096 : 0.081) + k * 0.2 + noise(k, side, index) * 0.105 + side * 0.13 + 1) % 1;
          const x = center + side * span * (1 - t) + (line + side * 23) * t;
          const y = foot(x) - 4 + (k % 3) * 3;
          const mounted = land.stage >= 2 && k % 3 === 0;
          const name = ally ? (mounted ? "knight" : "guard") : k === 2 ? "standard" : mounted ? "raider" : enemy;
          const pose = Math.floor(this.time * 6 + k) % (mounted || name === "standard" ? 4 : 2);
          ctx.save();
          ctx.globalAlpha = clamp(Math.min(t * 10, (1 - t) * 9));
          soldier(ctx, f, name, pose, x, y, 0.9 + index * 0.1, !ally, Math.abs(Math.sin(t * 55)));
          ctx.restore();
        }
      }
      const lead = index ? (land.stage >= 2 ? "knight" : "guard") : "archer";
      this.pair(ctx, f, lane, contact, lead, enemy, false);
    }
  }

  /** 능선, 협곡, 숲의 굽은 길을 따라 증원군이 내려온다. */
  private advance(ctx: Ctx, f: Frame, i: number) {
    const { land } = this;
    const { ridge, gorge, woods, reserves } = land.tracks;
    const track = [ridge, gorge, woods, reserves][i];
    const ally = i === 2;
    // 같은 시대에는 출발지와 협곡 입구가 고정된다. 행군 중인 대열의 간격도 유지한다.
    const reserveCount = Math.ceil((reserves.points[0][0] - gorge.points[0][0]) / 21);
    const count = ally ? 4 : i === 0 ? 7 : i === 3 ? clamp(reserveCount, 1, 14) : 6;
    const wave = (this.march[i] + i * 0.32) % 1;
    const x = land.fronts[i % 3];
    const y = GY + land.footing(x, i % 3);
    const lead = ally ? (land.stage ? "archer" : "guard") : i === 3 ? "raider" : enemies[land.stage][i];
    const flank = ally ? (land.stage ? "mage" : "guard") : ["goblin", "orc", "orc", "skeleton", "demon"][land.stage];
    for (let k = count - 1; k >= 0; k--) {
      // 선발대와 후속 부대의 간격을 다르게 두고, 마지막 구간에서 교전에 합류한다.
      const u = (wave - (k * 0.8 + 0.26 * noise(k, i)) / count + 1) % 1;
      const t = Math.min(1, u * 1.08 + 0.017 * Math.sin(u * 15 + k) * Math.sin(u * Math.PI));
      if (t >= 1) continue;
      const p = along(track, i === 3 ? t : Math.min(0.66, t));
      const rally = i === 3 ? 0 : clamp((t - 0.66) / 0.34);
      const spread = Math.sin(k * 2.4) * Math.min(1, t * 4) * (i === 1 ? 4 : 2);
      const target = x + (ally ? -16 : 17);
      const px = p.x + (target - p.x) * rally + spread;
      const py = p.y + (y - 3 - p.y) * rally + (k % 2) * 1.5;
      const s = clamp(0.41 + py * 0.0064, 0.5, 0.9);
      const name = !ally && k % 5 === 1 ? "standard" : k % 3 ? flank : lead;
      const flip = rally > 0 ? p.x > target : p.left;
      const lift =
        name === "bat"
          ? 5 + Math.sin(this.time * 6 + k) * 2
          : ally && t > 0.24 && t < 0.68
            ? Math.sin(((t - 0.24) / 0.44) * Math.PI) * 9
            : Math.abs(Math.sin(this.time * 6 + k));
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = clamp(Math.min(t * 16, (1 - t) * 10));
      shadow(ctx, px - 3, 7, py - GY);
      ctx.translate(Math.round(px), Math.round(py - lift));
      ctx.scale(s, s);
      f.hero.draw(
        ctx,
        name,
        Math.floor(this.time * (6.5 + 1.6 * noise(k, i)) + k) % (name === "standard" || name === "raider" ? 4 : 2),
        -Math.floor(widthOf(name) / 2),
        -GY,
        flip,
      );
      if (!ally && k % 2 === 0 && name === flank) {
        const hand = flip ? -4 : 4;
        dot(ctx, hand, -13, "#58282a", 1, 9);
        dot(ctx, hand - 1, -15, "#ff651d", 3, 4);
        dot(ctx, hand, -14, "#ffec73", 1, 3);
        dot(ctx, hand + 1, -16 - (f.tick % 3), "#ffa53c");
      }
      ctx.restore();
      if (ally && t > 0.27 && t < 0.5) {
        for (let j = 0; j < 3; j++) dot(ctx, px - 5 - j * 2, py - 4 - Math.sin(f.tick + j) * 4, "#a9e875", 2);
      }
    }
  }

  private fight(ctx: Ctx, f: Frame, i: number) {
    const { land } = this;
    const since = (f.now - this.rally.start) / 1000;
    const { line, counter, phase } = clash(this.time, i, this.task.pressure, since);
    const mid = land.fronts[i],
      x = mid + line;
    const enemy = enemies[land.stage][i];
    const ally = i === 0 ? "axe" : i === 1 && land.stage >= 2 ? "knight" : i === 2 && land.stage ? "archer" : "guard";
    const ground = (at: number) => GY + land.footing(at, i);
    if (i === 0) {
      const cx = mid - 58;
      soldier(ctx, f, "cannon", f.now - this.fired < 210 ? 2 : 0, cx, ground(cx), 0.78, false);
    }
    // 다리 뒤편에서는 방패병이 두 번째 무리를 따로 저지한다.
    if (i === 1) this.pair(ctx, f, i, x + 25 + Math.sin(this.time * 1.1) * 4, "guard", enemy, true);
    if (i === 2 && land.stage) {
      const mx = x - 32 + 2 * Math.sin(this.time * 2);
      const cast = (this.task.grove || counter > 0.3) && phase > 0.23 && phase < 0.44;
      soldier(ctx, f, "mage", cast ? (phase < 0.33 ? 2 : 3) : Math.floor(this.time * 4) % 2, mx, ground(mx) - 4, 0.78, false);
      if (cast && phase > 0.33) {
        const t = (phase - 0.33) / 0.11;
        for (let j = 0; j < 6; j++) {
          const u = clamp(t - j * 0.033);
          dot(
            ctx,
            mx + 7 + (x + 10 - mx) * u,
            ground(mx) - 12 + (ground(x + 17) - ground(mx) + 8) * u - 50 * u * (1 - u),
            j ? "#47d9c1" : "#e5ffff",
            j ? 1 : 3,
            2,
          );
        }
      }
    }
    const support = x - (ally === "knight" ? 33 : 22) + 2 * Math.sin(this.time * 1.6 + i);
    if (ally !== "archer")
      soldier(
        ctx,
        f,
        i === 0 ? "axe" : "guard",
        Math.floor(this.time * 4 + i) % 2,
        support,
        ground(support) - 3,
        troopScale[i] * 0.9,
        false,
      );
    if (i !== 1) {
      const rear = x + 23 + Math.sin(this.time * 1.5 + i) * 3;
      const name = enemy === "giant" ? "orc" : enemy;
      soldier(
        ctx,
        f,
        name,
        Math.floor(this.time * 5 + i) % 2,
        rear,
        ground(rear) - 4,
        troopScale[i] * 0.86,
        true,
        name === "bat" ? 5 + 2 * Math.sin(this.time * 4) : 0,
      );
    }
    this.pair(ctx, f, i, x, ally, enemy, false);
  }

  /** 같은 접점에서 겨누고, 내딛고, 무기가 닿은 뒤에만 상대가 물러선다. */
  private pair(ctx: Ctx, f: Frame, lane: number, center: number, ally: string, foe: string, rear: boolean) {
    const { age, blocked, ally: attacking } = rear ? this.rearDuel : this.duels[lane];
    const bow = ally === "archer";
    const shot = bow && attacking;
    const m = motion(age, blocked, shot);
    const size = troopScale[lane] * (rear ? 0.85 : 1);
    const sign = attacking ? 1 : -1;
    const beast = ["bat", "wolf", "slime", "spider"].includes(foe);
    const giant = foe === "giant";
    const horse = ally === "knight";
    const floor = (at: number) => GY + this.land.footing(at, lane) - (rear ? 6 : 0);
    const drift = Math.sin(this.time * 2.1 + lane + (rear ? 2 : 0));
    const left = bow ? 19 : horse ? 16 : 11;
    const right = giant ? 17 : 11;
    const reach = attacking ? (horse ? 20 : 12) + (giant ? 5 : 0) : (giant ? 21 : beast ? 9 : 13) + (horse ? 4 : 0);
    const close = shot ? 0 : (left + right - reach) * m.step;
    const recoil = m.recoil * (beast ? 8 : 6);
    const ready = m.draw * (beast ? 2.8 : 1.6);
    const ax = center + size * (-left + (attacking ? close - ready : -recoil) + drift * (1 - m.step));
    const bx = center + size * (right + (attacking ? recoil : ready - close) + Math.cos(this.time * 1.8 + lane) * (1 - m.step));
    const ay = floor(ax),
      by = floor(bx);
    const leap = !attacking && beast && age > -0.44 && age < 0.12 ? Math.sin(((age + 0.44) * Math.PI) / 0.56) * 5 : 0;
    const flying = foe === "bat" ? 5 + Math.sin(this.time * 4) * 1.5 : 0;
    const liftA = attacking ? (ally === "axe" ? m.step * 2 : 0) : m.recoil * 1.4;
    const liftB = flying + (attacking ? m.recoil * 2 : leap);
    const walk = Math.floor(this.time * 5.6 + lane * 1.3 + (rear ? 1 : 0));
    const pose = (active: boolean) =>
      active ? (m.windup ? 2 : m.swing ? 3 : walk % 2) : m.brace ? 4 : m.hurt ? 5 : (walk + 1) % 2;
    const rider = attacking && m.swing ? 4 : !attacking && m.brace ? 5 : !attacking && m.hurt ? 6 : walk % 4;
    const monster = beast ? walk % 2 : giant ? (!attacking && m.windup ? 2 : walk % 2) : pose(!attacking);
    soldier(ctx, f, foe, monster, bx, by, size, true, liftB);
    soldier(ctx, f, ally, horse ? rider : pose(attacking), ax, ay, size, false, liftA);

    const hitX = attacking ? bx - size * (giant ? 6 : 3) : ax + size * (horse ? 6 : 3);
    const hitY = attacking ? by - liftB - size * (beast ? 4 : giant ? 9 : 6) : ay - liftA - size * 7;
    if (m.flight !== null) {
      const start = ax + 5,
        y = ay - 7;
      for (let j = 0; j < 6; j++) {
        const u = clamp(m.flight - j * 0.038);
        dot(
          ctx,
          start + (hitX - start) * u,
          y + (hitY - y) * u - 13 * u * (1 - u),
          j === 0 ? "#fff8cf" : j === 5 ? "#86ebbb" : "#653835",
          2,
        );
      }
    }
    if (!m.impact) return;
    const t = age / 0.29;
    const color = blocked ? "#79deff" : attacking ? "#ffbf4b" : "#ff7c42";
    if (t < 0.56) {
      const slash = shot || (!attacking && beast) ? 2 : 4;
      for (let j = -slash; j <= slash; j++) dot(ctx, hitX + sign * j, hitY + j, "#fff4ce", j === 0 ? 3 : 1);
    }
    for (let k = 0; k < (rear ? 3 : 6); k++) {
      const angle = k * 2.4 + lane;
      const r = (2 + 7 * t) * size;
      dot(ctx, hitX + Math.cos(angle) * r + sign * t * 4, hitY + Math.sin(angle) * r - 6 * t + 6 * t * t, color, k % 2 ? 1 : 2);
      if (!blocked && k < 3)
        dot(ctx, hitX + sign * t * (4 + k * 3), (attacking ? by : ay) - Math.sin(Math.PI * t) * (k + 1), "#d5ad80", 2);
    }
  }
}
