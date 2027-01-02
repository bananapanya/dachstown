/** 유럽 문명에 사는 것들. 산 아래 밭과 정원, 찻길, 항구, 하늘의 비행기. */
import { GY, H, RISE, clamp, noise, shadow, type Sheet } from "../../art";
import { season } from "../../season";
import { inside } from "../../inspection";
import { t } from "../../tongue";
import { basin } from "./square";
import { borough, fountain, squareX, streetcar } from "./valley";
import { SEA } from "../../land";
import type { Frame, Life } from "../../theme";
import { railOpen } from "./freight";
import { Garden } from "./garden";
import { Harbor } from "./harbor";
import type { EuropeLand } from "./land";
import { stamp, trades } from "./trade";

export class EuropeLife implements Life {
  private garden = new Garden();
  private harbor = new Harbor();
  private liftSeconds = 0;
  /** 재난 중에 서둘러 빠져나간 거리와, 빠져나가서 아직 돌아오지 않은 차. */
  private rush = 0;
  private fled = new Set<number>();

  constructor(private land: EuropeLand) {}

  stock(frame: Frame) {
    const goods = trades[this.land.port.tier].outgoing;
    return { image: stamp(goods, frame.light.dark > 0.55), name: t(...goods.name) };
  }

  settle({ era }: { era: string }) {
    this.harbor.settle(era);
  }

  clear() {
    this.harbor.clear();
  }

  update(frame: Frame) {
    this.harbor.update(this.land, frame.now, frame.dt, frame.fleeing, closed(frame), frame.pc);
    if (frame.plan.era === "future" && !frame.fleeing) this.liftSeconds += frame.dt;
  }

  floor(ctx: CanvasRenderingContext2D, frame: Frame) {
    const { plan, light, weather, now, tick, sheet, fleeing } = frame;
    if (!frame.storm) this.water(ctx, tick, light.dark);
    if (frame.over) return;
    this.inspectMachines(frame);
    if (plan.ruin < 0.45)
      this.garden.draw(ctx, sheet, this.land, plan.era, plan.points, now, light, weather === "snow" || season === "winter", fleeing);
    // 앞바다 풍력 발전기의 날개가 불빛 앞에서 돈다.
    this.lighthouse(ctx, plan.era, now, tick);
  }

  far(ctx: CanvasRenderingContext2D, frame: Frame) {
    if (this.railway && !closed(frame)) this.plane(ctx, frame.sheet, frame.now);
    if (!closed(frame)) this.harbor.drawSea(ctx, this.land, frame);
  }

  behind() {}

  among(ctx: CanvasRenderingContext2D, frame: Frame) {
    if (frame.plan.era === "future") {
      const mast = this.land.standing.find(({ piece, ruined, up }) => piece.name === "elevator" && !ruined && up === 1);
      if (mast) {
        const { x, piece } = mast;
        const travel = clamp(0.5 - 0.68 * Math.cos(this.liftSeconds / 3.4));
        const y = piece.y + piece.h - 9 - Math.round(travel * (piece.h - 17));
        ctx.fillStyle = "#334b64";
        ctx.fillRect(x + 8, y, 7, 5);
        ctx.fillStyle = frame.light.dark > 0.55 ? "#adede4" : "#85bdbd";
        ctx.fillRect(x + 9, y + 1, 5, 2);
        ctx.fillStyle = "#e4d1a6";
        ctx.fillRect(x + 9, y + 4, 5, 1);
      }
    }
    if (this.land.era.path === "road" && this.land.standing.some((s) => s.piece.name === "tunnel")) this.traffic(ctx, frame);
    this.harbor.drawCarts(ctx, frame.sheet, this.land, frame.plan.path, frame.tick);
  }

  near(ctx: CanvasRenderingContext2D, frame: Frame) {
    const { plan } = frame;
    if (this.land.height > H && plan.ruin < 0.5) this.promenade(ctx, frame);
    if (plan.points >= 4) this.harbor.drawFerry(ctx, this.land, frame, closed(frame));
  }

  private inspectMachines({ probe, pc }: Frame) {
    if (!probe || !pc) return;
    for (const { x, piece, ruined } of this.land.standing) {
      if (ruined) continue;
      if (piece.breaks === 4 && pc.now[2] !== null && inside(probe, x, piece.y, piece.w, piece.h)) {
        probe.hint = { title: "GPU · " + pc.now[2] + "%", detail: t("상징 건물에서 솟는 빛", "Light rising from the landmark") };
      }
      const rotor = piece.rotor;
      const spinning = rotor && inside(probe, x + rotor[0] - piece.x - 11, rotor[1] - 11, 23, 23);
      const smoking = piece.smoke?.some(([cx, cy]) => inside(probe, x + cx - piece.x - 4, cy - 6, 9, 10));
      if (spinning || smoking) {
        probe.hint = { title: "CPU · " + pc.now[0] + "%", detail: spinning ? t("날개의 회전 속도", "Rotor speed") : t("굴뚝의 연기", "Chimney smoke") };
        return;
      }
    }
  }

  /** 열차는 자주 그려야 미끄러지듯 달린다. 아무도 일하지 않으면 배와 열차가 부두에서 쉰다. */
  pace(points: number) {
    if (points >= railOpen && !this.harbor.moored) return "busy";
    return points >= 4 ? "slow" : "still";
  }

  /** 산 어귀의 터널이 온전한지. */
  private get railway() {
    return this.land.era.path === "road" && this.land.standing.some((s) => s.piece.name === "tunnel" && s.up === 1 && !s.ruined);
  }

  /** 구시가를 오가는 전차. 객차 바닥은 선로의 완만한 굴곡을 따라간다. */
  private tram(ctx: CanvasRenderingContext2D, { now, light }: Frame) {
    const { land } = this;
    const car = streetcar(land.shore, land.streets.district, now / 1000);
    if (!car) return;
    const { x, length, doors, left } = car;
    const future = land.streets.district === "future",
      vintage = land.streets.district === "industrial";
    const night = light.dark > 0.55;
    const body = future ? (night ? "#16435c" : "#276478") : vintage ? (night ? "#632b33" : "#a23932") : night ? "#255058" : "#449a91";
    const trim = future ? (night ? "#67d5df" : "#adcedd") : night ? "#88899b" : vintage ? "#ffe6bb" : "#ecfcff";
    const ink = night ? "#181c34" : "#30273a",
      window = night ? (future ? "#a6f5ff" : "#ffcc68") : "#517491";
    const path = land.paths[1];
    const box = (i: number, dy: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      for (let j = i; j < i + w; j++) {
        const col = x + (left ? length - j - 1 : j);
        ctx.fillRect(col, path.foot(col) + dy, 1, h);
      }
    };
    box(0, 0, length, 2, "#24243e66");
    box(1, -12, length - 2, 11, ink);
    box(0, -10, length, 8, ink);
    box(1, -10, length - 2, 8, body);
    box(1, -11, length - 2, 5, trim);
    box(2, -5, length - 4, 1, trim);
    for (let i = 3; i < length - 3; i += 5) {
      box(i, -10, 3, 4, window);
      box(i, -10, 3, 1, night ? (future ? "#ecfcff" : "#ffe79c") : "#89c9dc");
      if (i % 3 === 0) box(i + 1, -8, 2, 2, ink);
    }
    for (const dx of [4, length - 7]) {
      box(dx, -2, 3, 3, ink);
      box(dx, -10, 4, 8, ink);
      if (!doors) box(dx + 1, -9, 2, 5, window);
      else box(dx, -3, 4, 1, trim);
    }
    box(length - 2, -4, 2, 2, "#ffffb2");
    box(0, -4, 2, 1, "#fe6b42");
    if (future) {
      box(4, -13, length - 8, 2, trim);
      box(15, -11, 10, 6, ink);
      box(16, -10, 8, 4, night ? "#48bacf" : "#89c9dc");
      for (const dx of [0, length - 5]) box(dx, -2, 5, 1, "#a6e6c9");
    } else {
      box(3, -13, length - 6, 2, vintage ? "#774137" : "#344460");
      box(4, -13, length - 8, 1, trim);
      const mid = length >> 1;
      for (let i = 0; i < 5; i++) box(mid - i, -14 - i, 2, 1, ink);
      box(mid - 6, -18, 6, 1, ink);
    }
  }

  /** 광장에 모였다가 장을 보고 돌아가는 사람과 바닷가 낚시꾼. */
  private promenade(ctx: CanvasRenderingContext2D, frame: Frame) {
    const { land } = this;
    const { now, tick, sheet, light, fleeing } = frame;
    const { district: era, square } = land.streets;
    const center = squareX(land.shore);
    if (land.mill) {
      // 바퀴 아랫날이 개울에 잠길 때 물보라가 튄다.
      const dark = light.dark > 0.55;
      for (let i = 0; i < 60; i++) {
        const a = (i * Math.PI) / 30 + now / 2400;
        const paddle = i % 5 === 0;
        for (let r = paddle ? 0 : 8; r <= (paddle ? 11 : 9); r++) {
          ctx.fillStyle = r === 8 || r < 2 ? "#38262f" : dark ? "#77504a" : paddle ? "#934927" : "#dda353";
          ctx.fillRect(Math.round(90 + r * Math.cos(a)), Math.round(132 + r * Math.sin(a)), 2, 2);
        }
      }
      ctx.fillStyle = dark ? "#85a6c6" : "#d7ffff";
      for (let i = 0; i < 6; i++) ctx.fillRect(84 + i * 2, 144 - ((tick + 3 * i) % 4), 2, 1);
    }
    if (land.hasSquare && !(frame.storm && square === "camp")) {
      if (square === "camp") {
        for (let i = -4; i <= 4; i++) {
          const h = Math.round(8 - Math.abs(i) + noise(i, tick, 812) * 5);
          ctx.fillStyle = "#f35e24";
          ctx.fillRect(center + i, basin - h, 1, h - 2);
          ctx.fillStyle = "#ffe871";
          ctx.fillRect(center + i, basin - h + 4, 1, Math.max(1, h - 5));
        }
      } else if (square !== "village") {
        // 바닥 분수는 물줄기 높이를 순차적으로 바꾼다.
        const jets = fountain(square);
        for (const sign of [-1, 1]) {
          for (const [jet, { spout, height, reach, lift }] of jets.entries()) {
            const pressure = height <= 3 ? 0.82 + 0.21 * Math.sin(now / 780 - jet * 1.2) : 1;
            const wind = frame.storm ? 9 + 3 * Math.sin(now / 430) : 0;
            for (let j = 0; j < 30; j++) {
              const t = (now / 960 + j / 30 + jet * 0.2) % 1;
              const x = center + Math.round(sign * (spout + (reach - spout) * t) - wind * t * t);
              const y = basin - Math.round((height + lift * pressure * t) * (1 - t));
              ctx.fillStyle =
                j % 4
                  ? light.dark > 0.6
                    ? square === "future"
                      ? ["#6ee6e8", "#adaafa", "#8ac4fa"][jet]
                      : "#6ca2d2"
                    : "#62b4cf"
                  : "#d6f1f4";
              ctx.fillRect(x, y, 1, j % 3 ? 2 : 1);
            }
            const ripple = (tick + jet) % 4;
            ctx.fillStyle = light.dark > 0.6 ? "#8af7ff" : "#f5ffff";
            ctx.fillRect(center + sign * reach - Math.round(wind) - ripple, basin + 1, ripple * 2, 1);
          }
        }
      }
    }
    if (fleeing || frame.ending) return;
    if (land.height > 136) this.tram(ctx, frame);
    if (light.dark > 0.85) return;
    const [upper, lower] = land.paths;
    for (const [i, path] of land.paths.entries()) {
      if (path.foot(center) - 10 >= land.height) continue;
      const population = Math.min(land.standing.length, i ? 5 : 8);
      for (let n = 0; n < population; n++) {
        const origin = (path.right * (n + 0.55)) / population;
        const phase = now / (6500 + n * 500) + n * 3.9 + i;
        const x = Math.round(origin + 34 * Math.sin(phase));
        const lane = path.sidewalk(x) - GY + (n % 3) - 1;
        shadow(ctx, x, 6, lane);
        sheet.draw(ctx, "man/" + era + "/" + (n % 5), Math.abs(Math.cos(phase)) < 0.2 ? 0 : tick, x, lane, Math.cos(phase) < 0);
      }
    }
    if (era === "camp" || era === "village") {
      const animals = era === "camp" ? ["deer", "rabbit"] : ["sheep", "hen"];
      for (const [i, name] of animals.entries()) {
        const x = 151 + i * 21 + Math.round(Math.sin(now / 3200 + i) * 6);
        sheet.draw(ctx, name, tick >> 2, x, upper.foot(x) - GY + 2, i % 2 === 1);
      }
    }
    if (era !== "camp" && (season === "summer" || season === "autumn")) {
      // 수확한 포도를 와이너리 문까지 옮기고 빈 바구니로 돌아온다.
      const { winery } = borough(land.shore, era);
      const phase = now / Math.max(3600, (winery - 145) * 60);
      const loaded = Math.sin(phase) > 0;
      const x = Math.round(145 + ((winery - 145) * (1 - Math.cos(phase))) / 2);
      const y = upper.foot(x) - 1;
      sheet.draw(ctx, "man/" + era + "/2", tick, x, y - GY, !loaded);
      const hand = x + (loaded ? 4 : -5);
      ctx.fillStyle = "#8d492a";
      ctx.fillRect(hand, y - 5, 6, 4);
      ctx.fillStyle = "#e9ad55";
      ctx.fillRect(hand - 1, y - 5, 8, 1);
      if (loaded) {
        ctx.fillStyle = "#562451";
        ctx.fillRect(hand, y - 7, 6, 2);
        ctx.fillStyle = "#b784d8";
        ctx.fillRect(hand + 1, y - 8, 3, 2);
      }
    }
    if (land.hasSquare && square !== "camp") {
      for (const i of [-1, 1]) {
        const x = center + i * 32 + Math.round(4 * Math.sin(now / 2100 + i));
        sheet.draw(ctx, "pigeon", tick >> 2, x, basin + 6 - GY, i === 1);
      }
    }
    if (lower.foot(center) < land.height && era !== "camp") {
      const x = center + Math.round(34 * Math.sin(now / 3800));
      sheet.draw(ctx, "cat", tick, x, lower.sidewalk(x) - GY, Math.cos(now / 3800) < 0);
    }
    if (closed(frame)) return;
    if (era !== "camp") {
      sheet.draw(ctx, "fisher", 0, upper.right + 39, upper.foot(upper.right) - GY);
    }
    // 큰 배의 하역 구역을 비워 두고 그 앞바다에 작은 돛배가 지난다.
    for (let i = 0; i < (era === "camp" ? 1 : 3); i++) {
      const y = [112, 140, 155][i];
      if (y > land.height + 6) continue;
      const phase = now / (12000 + i * 3100) + 3.5 * i;
      const from = Math.ceil(land.coast(y - GY)) + (i === 0 ? 72 : 32);
      const x = from + (land.width - from - 27) * (0.5 + 0.5 * Math.sin(phase));
      const bob = y + Math.round(Math.sin(now / 720 + i));
      ctx.fillStyle = "#11385c77";
      ctx.fillRect(Math.round(x + 3), bob + 1, 16, 2);
      sheet.draw(ctx, era === "camp" ? "raft" : i === 1 ? "boat2" : "boat", 0, x, bob - GY, Math.cos(phase) < 0);
    }
  }

  /** 물결과 폭포. */
  private water(ctx: CanvasRenderingContext2D, tick: number, dark: number) {
    const { land } = this;
    const [spark, dim] = dark > 0.6 ? ["#5a78b8", "#34508a"] : ["#d8f3f8", "#8fd0e2"];
    const beat = tick >> 2;
    const depth = land.height - GY + SEA;
    for (let i = 0; i < ((land.width - land.shore) * (32 + (land.height - H) * 0.55)) / 128; i++) {
      // 가까울수록 물결이 길다.
      const d = Math.floor(noise(i, beat, 460) ** 1.5 * depth) - SEA;
      const from = land.coast(d) + 3;
      ctx.fillStyle = d < 8 ? spark : dim;
      ctx.fillRect(Math.floor(from + noise(i, beat, 461) * (land.width - from)), GY + d, 2 + clamp(d >> 2, 0, 6), 1);
    }
    ctx.fillStyle = dark > 0.6 ? "#7f9ad0" : "#ffffff";
    for (let i = 0; i < 5; i++) ctx.fillRect(66 + (i % 3), 22 + RISE + ((tick * 2 + i * 7) % 31), 1, 2);
  }

  private lighthouse(ctx: CanvasRenderingContext2D, era: string, now: number, tick: number) {
    const tower = this.land.standing.find((s) => s.piece.name === "lighthouse" && s.up === 1 && !s.ruined);
    if (!tower) return;
    const x = tower.x + 7;
    if (era === "medieval") {
      ctx.fillStyle = tick % 3 ? "#ffb320" : "#ff7331";
      ctx.fillRect(x - 1, GY - 31 - (tick % 3), 2, 4 + (tick % 3));
      ctx.fillStyle = "#fff178";
      ctx.fillRect(x, GY - 29, 1, 3);
    } else if (era === "modern" || era === "industrial") {
      const reach = Math.round(43 * Math.cos(now / 1250));
      ctx.fillStyle = "rgba(255,242,176,0.42)";
      for (let i = 0; i < Math.abs(reach); i++) {
        const r = Math.floor(i / 9);
        ctx.fillRect(x + Math.sign(reach) * i, GY - 24 - r, 1, r * 2 + 1);
      }
    }
  }

  private plane(ctx: CanvasRenderingContext2D, sheet: Sheet, now: number) {
    const { width } = this.land;
    const flight = ((now / 1000) % 80) * 34;
    if (flight < width) sheet.draw(ctx, "plane", 0, width - flight, -40 - RISE / 2 + (flight / width) * 6, true);
  }

  private traffic(ctx: CanvasRenderingContext2D, { plan, now, dt, fleeing, sheet }: Frame) {
    const { land, fled } = this;
    if (fleeing && fled.size < 6) this.rush += 90 * dt;
    // 산 어귀의 터널에서 나와 마을을 지나 다리 건너 항구로 들어간다.
    const [from, to] = [104, land.bridgeEnd ?? land.shore];
    const t = now / 1000;
    const lane = to - from;
    const cars =
      plan.era === "future" ? ["pod0", "bus0", "pod1", "bus1", "pod2", "pod0"] : ["car0", "bus0", "car1", "bus1", "car2", "car0"];
    ctx.save();
    ctx.beginPath();
    ctx.rect(from, 0, lane, H);
    ctx.clip();
    const list = cars.flatMap((car, i) => {
      const left = i % 2 === 1;
      const at = (t * (13 + i * 2) + i * lane * 0.23 + this.rush) % (lane + 200);
      if (at > lane) {
        if (fleeing) fled.add(i);
        else fled.delete(i);
      }
      if (at > lane || fled.has(i)) return [];
      const x = left ? to - at : from + at - 26;
      const y = land.deck(x + 10);
      return [{ car, left, x, y: y + (left ? 4 : 0) * clamp(y / 12) - (car.startsWith("pod") ? 1 : 0) }];
    });
    for (const { car, left, x, y } of list.sort((a, b) => a.y - b.y)) sheet.draw(ctx, car, 0, x, y, left);
    ctx.restore();
  }
}

/** 해상에 위험이 닥쳤거나 아직 배가 없다. */
const closed = ({ plan, ending, storm }: Frame) => ending || storm || plan.points < 4;
