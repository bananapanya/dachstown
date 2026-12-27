/** 잿빛 왕관. 기존 점수로 거점을 탈환하며 갈림길에 따라 전초기지가 달라진다. */
import { readArt, type Drawn, type Era, type Piece } from "../../art";
import type { Frontage, Look } from "../../theme";
import list from "../../themes.json";
import drawing from "./art.json";
import { Basin } from "./land";
import { Company } from "./life";

const { eras } = list.find((t) => t.id === "fantasy")!;
type Building = keyof typeof drawing.buildings;

function district(stage: number): Era {
  const pieces: Piece[] = [];
  const start = eras[stage].at;
  const add = (name: Building, x: number, lane: number, at = 0, extra: Partial<Piece> = {}) => {
    const tile = drawing.buildings[name];
    const p: Piece = {
      name,
      x,
      lane,
      y: 53 - tile.h,
      at: Math.max(at, start),
      src: [tile.src[0], tile.src[1]],
      w: tile.w,
      h: tile.h,
      lit: tile.lit ? 1 : undefined,
      ...extra,
    };
    if (p.until !== undefined && p.until <= start) return;
    if (p.at >= (eras[stage + 1]?.at ?? Infinity)) return;
    if (p.lit) p.glows = [[x + (p.w >> 1), 46, 12, "ffbc63"]];
    if (["farm", "home", "forge"].includes(name)) p.smoke = [[x + (name === "forge" ? 4 : 20), p.y + 2]];
    pieces.push(p);
  };
  const landmark = (n: number) => (stage === n ? { breaks: 4 } : {});
  // 절벽 안쪽 갱구를 중심으로 제련소가 위아래로 퍼진다.
  add(["mine", "vault", "gate"][Math.min(2, stage)] as Building, 48, -17, 0, landmark(0));
  add("forge", 12, -22, 32);
  add("terrace", 68, -26, 760);
  add("furnaces", 81, -10, 1740);
  add(stage ? "cabin" : "tent", 17, 3, 0, { breaks: 1 });
  add(stage >= 2 ? "grange" : "tent", 102, -12, 0, { breaks: 2 });
  add(stage ? "farm" : "tent", 149, 7, 0, { breaks: 3 });
  add("bell", 128, 9);
  add("cabin", 174, -15, 126);
  add("bones", 222, -3, 0, { until: 28 });
  if (stage <= 1) add("arbor", 219, -17, 57, landmark(1));
  else add(stage === 2 ? "canopy" : stage === 3 ? "tree" : "sanctum", 204, -6);
  add("bower", 253, 11, 108);
  add("branch", 192, -4, 182);
  add("stalls", 292, 8, 152);
  add("ruins", 373, -16, 0, { until: 163 });
  if (stage <= 2) add("keep", 372, -19, 275, landmark(2));
  else add("castle", 353, -5);
  add("wings", 340, -8, 1240);
  add("royal", 370, 7, 1890);
  add("home", 332, 7, 296);
  add("cabin", 432, 11, 350);
  add("den", 486, -19, 0, { until: 451 });
  add("grange", 482, -18, 540);
  add("spire", 512, -14, 735, landmark(3));
  add("bones", 539, -1, 0, { until: 824 });
  add("den", 664, -18, 0, { until: 1260 });
  add("branch", 665, -18, 1530);
  add("bones", 676, 6, 0, { until: 1680 });
  add("grange", 684, 5, 1775);
  add("den", 713, -10, 0, { until: 1840 });
  add("stalls", 701, 4, 2040);
  if (stage === 0) add("den", 815, -22);
  else if (stage === 1) add("tower", 818, -18);
  else if (stage === 2) add("fort", 806, -18);
  else add("throne", 790, -5, 0, landmark(4));
  add("tower", 763, -11, 930);
  add("tower", 850, -12, 1650);
  add("bones", 833, 11);
  add("barracks", 876, -12);
  add("tower", 920, -19);

  const post = [0, 276, 450, 452, 538][stage];
  if (stage) {
    add("spire", post, -15, 0, { path: "read" });
    add("home", post, 2, 0, { path: "edit" });
    add("forge", post, -9, 0, { path: "run" });
    add("nest", post, -14, 0, { path: "web" });
  }
  const center = [135, 235, 394, 492, 545][stage];
  const homes = [26, 110, 154, 236, 393, 490, 648].slice(0, 3 + stage);
  return {
    path: stage < 2 ? "dirt" : "stone",
    city: [12, [181, 275, 441, 540, 652][stage]],
    homes,
    folk: 7,
    bell: 128,
    spots: { read: stage ? 241 : 84, run: 46, edit: center, web: stage < 3 ? center + 32 : 571, play: 161, plaza: center - 41 },
    animals: [["sheep", 98, 16], ["rabbit", 178, 14], ...(stage ? [["deer", 270, 18] as [string, number, number]] : [])],
    fire: [74, 1, 6],
    cargo: [22, "crate"],
    crossing: 0,
    boat: "",
    pieces,
  };
}

function crest(gem: string): Frontage {
  const colors: Frontage["colors"] = ["#6b4051", "#f6bf68", "#1c1932", "#ffde9c"];
  return {
    colors,
    trim(rect, w, h) {
      for (const x of [0, w - 2]) {
        rect(x, -3, 2, h + 4, colors[1]);
        rect(x - 1, -5, 4, 4, colors[0]);
        rect(x, -4, 2, 2, gem);
      }
      const x = w >> 1;
      for (let i = 0; i < 5; i++) {
        rect(x - 14 + i * 3, -i - 1, 29 - i * 6, 1, i % 2 ? colors[0] : colors[1]);
        const r = 2 - Math.abs(i - 2);
        rect(x - r, -7 + i, 1 + 2 * r, 1, gem);
      }
    },
  };
}

export async function look(): Promise<Look> {
  const byAge = <T>(make: (i: number) => T) => Object.fromEntries(eras.map((era, i) => [era.id, make(i)]));
  const drawn: Drawn = { eras: byAge(district), sprites: drawing.sprites as unknown as Drawn["sprites"] };
  const art = await readArt(drawn, "/themes/fantasy/town.png", "/themes/fantasy/sprites.png", (p) => p.lane);
  return {
    art,
    workHats: { read: "mage", edit: "helm", run: "horn", web: "wing" },
    works: {
      delay: () => 0,
      span: (era, p) => (era === "refuge" ? (p.name === "arbor" ? 22 : 6) : p.w > 40 ? 80 : 24),
      linger: byAge(() => 0),
      stays: () => false,
      roof: (p) => (["bridge", "bones", "ruins"].includes(p.name) ? 0 : 0.38),
      burns: (p) => ["market", "home", "tent", "bower", "farm"].includes(p.name),
    },
    rescue: byAge(() => "well" as const),
    board: byAge((i) => crest(["#ff864a", "#73ffce", "#62baff", "#b68aff", "#ff496b"][i])),
    acts: [
      { season: "winter", festivals: ["christmas", "newyear", "seollal"], sky: "aurora", weather: ["snow", 0, 8] },
      { season: "spring", festivals: ["spring", "valentine", "fireworks"], sky: "meteors" },
      { season: "summer", festivals: ["summer", "spring", "fireworks"], sky: "meteors", incident: "fire" },
      { season: "autumn", festivals: ["chuseok", "halloween", "fireworks"], sky: "meteors", incident: "hurricane" },
      { season: "winter", festivals: ["seollal", "chuseok", "fireworks"], sky: "aurora" },
    ],
    open() {
      const land = new Basin(art);
      return { land, life: new Company(land) };
    },
  };
}
