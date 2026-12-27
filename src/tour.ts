import type { Notice, Session, View } from "./state";
import { theme } from "./theme";
import { t as say } from "./tongue";

const YEAR = 36;
/** 메테오가 떨어지고 재가 걷히는 동안과, 그 뒤 새 문명의 아침. */
const FALL = 58;
const DAWN = 12;

// 시연 시계는 화면에서만 사용한다. 장부, 실시간 세션, 설정을 변경하지 않는다.
export function tourFrame(source: View, elapsed: number) {
  const { eras, acts } = theme;
  const history = YEAR * eras.length;
  const loop = history + FALL + DAWN;
  const cycle = Math.floor(elapsed / loop);
  const t = elapsed % loop;
  const ending = t >= history && t < history + FALL;
  const dawn = t >= history + FALL;
  const era = dawn ? 0 : Math.min(eras.length - 1, Math.floor(t / YEAR));
  const act = acts[era];
  const local = ending ? YEAR : dawn ? 0 : t % YEAR;
  const { incident } = act;
  const active = incident && local >= 11 && local < 27;
  const end = (eras[era + 1]?.at ?? theme.end) - 1;
  const progress = Math.min(1, local / (incident ? 10 : 28));
  const points = ending ? theme.end : Math.floor(eras[era].at + (end - eras[era].at) * progress);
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
    doom: ending ? Date.now() - Math.round((t - history) * 1000) : null,
    options: {
      ...source.options,
      era: "auto",
      weather: act.weather && local >= act.weather[1] && local < act.weather[2] ? act.weather[0] : "clear",
    },
  };
  return {
    view,
    season: act.season,
    hour: dawn ? 7 : ending ? 18 : (6 + local * 0.57) % 24,
    festival: ending || dawn ? null : act.festivals[Math.min(2, Math.floor(local / 12))],
    sky: act.sky,
    label: ending ? say("메테오", "Meteor") : dawn ? say("새 문명", "New civilization") : say(eras[era].name, eras[era].en),
  };
}
