/** 유럽 문명. 구석기 야영지가 산과 바다 사이에서 가까운 미래까지 자란다. */
import { readArt } from "../../art";
import type { Act, Look, Rescue } from "../../theme";
import drawn from "./art.json";
import { board } from "./board";
import { EuropeLand, lane, settle, type EuropeDrawn } from "./land";
import { EuropeLife } from "./life";
import { works } from "./works";

const rescue: Record<string, Rescue> = {
  camp: "pool",
  village: "well",
  medieval: "well",
  capital: "well",
  industrial: "well",
  modern: "engine",
  future: "hover",
};

const acts: Act[] = [
  { season: "spring", festivals: ["spring", "valentine", "summer"], sky: "meteors", weather: ["cloud", 12, 18] },
  { season: "summer", festivals: ["summer", "fireworks", "chuseok"], sky: "meteors", weather: ["rain", 0, 8] },
  { season: "spring", festivals: ["seollal", "spring", "fireworks"], sky: "meteors", incident: "fire" },
  { season: "autumn", festivals: ["chuseok", "halloween", "fireworks"], sky: "meteors", incident: "hurricane" },
  { season: "spring", festivals: ["spring", "summer", "chuseok"], sky: "meteors" },
  { season: "summer", festivals: ["valentine", "summer", "fireworks"], sky: "meteors", incident: "fire" },
  { season: "winter", festivals: ["christmas", "newyear", "seollal"], sky: "aurora", weather: ["snow", 0, 12] },
];

export async function look(): Promise<Look> {
  const scenery = settle(drawn as unknown as EuropeDrawn);
  const art = await readArt(scenery, "/themes/europe/town.png", "/themes/europe/sprites.png", lane);
  return {
    art,
    works,
    rescue,
    board,
    acts,
    open() {
      const land = new EuropeLand(art);
      return { land, life: new EuropeLife(land) };
    },
  };
}
