/** 날짜별 기록에서 기록 창에 보여 줄 값을 뽑는다. */
import type { Path, Place } from "./state";

export type Tokens = { input: number; output: number; /** 캐시에서 다시 읽은 앞 대화. */ cached: number };
export type Day = { turns: number; tools: Partial<Record<Place, number>>; claude: Tokens; codex: Tokens };
export type Days = Record<string, Day>;
/** 끝난 문명. 시작한 때를 모르면 `began`이 0이고, 아직 끝나지 않았으면 `ended`가 0이다. */
export type Civ = { began: number; ended: number; turns: number; paths: Path[] };
export type Limits = { at: number; windows: ({ minutes: number; used: number; resets: number } | null)[] };
/** `src-tauri/src/town.rs`의 `Report`와 같다. */
export type Report = {
  english: boolean;
  today: string;
  days: Days;
  past: number;
  civs: Civ[];
  now: Civ;
  era: string;
  claude: Limits | null;
  codex: Limits | null;
};

const none: Tokens = { input: 0, output: 0, cached: 0 };
const blank: Day = { turns: 0, tools: {}, claude: none, codex: none };

/** `2026-12-27`에서 며칠 뒤나 앞의 날짜. */
export function shift(day: string, by: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + by)).toISOString().slice(0, 10);
}

/** 오늘까지 `count`일. 일하지 않은 날도 빈 날로 채운다. */
export function recent(days: Days, today: string, count: number): [string, Day][] {
  return Array.from({ length: count }, (_, i) => {
    const day = shift(today, i + 1 - count);
    return [day, days[day] ?? blank];
  });
}

/** 턴을 끝낸 날이 며칠째 이어지는지. 오늘 아직 일하지 않았으면 어제까지 센다. */
export function streak(days: Days, today: string): number {
  const worked = (day: string) => (days[day]?.turns ?? 0) > 0;
  let day = worked(today) ? today : shift(today, -1);
  let count = 0;
  for (; worked(day); day = shift(day, -1)) count++;
  return count;
}

/** 새로 주고받은 토큰. 요청마다 되풀이되는 캐시는 뺀다. */
export const fresh = (tokens: Tokens) => tokens.input + tokens.output;

/** 눈금이 깔끔하게 떨어지는, `max`보다 작지 않은 값. */
export function ceiling(max: number): number {
  if (max <= 4) return 4;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((n) => n * unit).find((n) => n >= max)!;
}
