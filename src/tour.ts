import { ERAS } from "./art";
import type { Festival } from "./festival";
import type { Notice, Session, View } from "./state";
import { t as say } from "./tongue";

const YEAR = 36;
const END = YEAR * ERAS.length;
const LOOP = END + 58 + 12;
const holidays: Festival[][] = [
  ["spring", "valentine", "summer"],
  ["summer", "fireworks", "chuseok"],
  ["seollal", "spring", "fireworks"],
  ["chuseok", "halloween", "fireworks"],
  ["spring", "summer", "chuseok"],
  ["valentine", "summer", "fireworks"],
  ["christmas", "newyear", "seollal"],
];

// 시연 시계는 화면에서만 사용한다. 장부, 실시간 세션, 설정을 변경하지 않는다.
export function tourFrame(source: View, elapsed: number) {
  const cycle = Math.floor(elapsed / LOOP);
  const t = elapsed % LOOP;
  const ending = t >= END && t < END + 58;
  const dawn = t >= END + 58;
  const era = dawn ? 0 : Math.min(ERAS.length - 1, Math.floor(t / YEAR));
  const local = ending ? YEAR : dawn ? 0 : t % YEAR;
  const incident = ["medieval", "modern"].includes(ERAS[era].id) ? "fire" : era === 3 ? "hurricane" : null;
  const active = incident && local >= 11 && local < 27;
  const end = (ERAS[era + 1]?.at ?? 2100) - 1;
  const progress = Math.min(1, local / (incident ? 10 : 28));
  const points = ending ? 2100 : Math.floor(ERAS[era].at + (end - ERAS[era].at) * progress);
  const phase = Math.floor(local / 6);
  const dogs: Session[] = [];
  const count = era === 0 ? 1 : era === 1 ? 2 : 3;
  for (let i = 0; i < count; i++) {
    const step = (phase + i) % 6;
    const kind: Notice["kind"] = phase === 1 ? "done" : phase === 2 ? "commit" : "push";
    const party = local % 6 < 4.5 && (phase === 1 || phase === 2 || phase === 5) && i === phase % count && !active && !ending;
    dogs.push({
      id: ["dab01", "dab02", "dab03"][i],
      codex: i === 1,
      doing: party && kind === "done" ? "idle" : step === 4 ? "think" : step === 3 && !party ? "wait" : "work",
      spot: (["read", "edit", "run", "plaza", "web", "play"] as const)[step],
      error: false,
      pups: i === 0 && era > 0 ? 2 : 0,
      notices: party ? [{ kind, key: [cycle, era, phase].join("-"), at: Date.now() }] : [],
    });
  }
  const view: View = {
    ...source,
    points,
    built: points,
    dogs,
    past: cycle + Number(dawn),
    damage: active ? 6 : 0,
    path: (["read", "edit", "run", "web"] as const)[(era + cycle) % 4],
    event:
      incident && local >= 11 && local < 34
        ? { id: cycle * 10 + era, kind: incident, level: 5, phase: active ? "active" : "resolved" }
        : null,
    doom: ending ? Date.now() - Math.round((t - END) * 1000) : null,
    options: {
      ...source.options,
      era: "auto",
      weather: active
        ? "clear"
        : era === 1 && local < 8
          ? "rain"
          : ERAS[era].id === "future" && local < 12
            ? "snow"
            : era === 0 && phase === 2
              ? "cloud"
              : "clear",
    },
  };
  return {
    view,
    season: ["spring", "summer", "spring", "autumn", "spring", "summer", "winter"][era],
    hour: dawn ? 7 : ending ? 18 : (6 + local * 0.57) % 24,
    festival: ending || dawn ? null : holidays[era][Math.min(2, Math.floor(local / 12))],
    sky: ERAS[era].id === "future" ? "aurora" : "meteors",
    label: ending ? say("메테오", "Meteor") : dawn ? say("새 문명", "New civilization") : say(ERAS[era].name, ERAS[era].en),
  };
}
