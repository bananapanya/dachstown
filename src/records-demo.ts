/** 브라우저에서 기록 창만 볼 때 쓰는 가짜 기록. `npm run dev`로 열고 `/records.html?lang=en`처럼 적는다. */
import { shift, type Days, type Report, type Tokens } from "./diary";

export function sample(): Report {
  const query = new URLSearchParams(location.search);
  const today = "2026-12-27";
  const now = Date.now();
  const hour = 3_600_000;
  const wave = (i: number, k: number) => Math.abs(Math.sin(i * k + 1));
  const used = (n: number): Tokens => ({ input: Math.round(n * 900_000), output: Math.round(n * 120_000), cached: Math.round(n * 31_000_000) });
  const days: Days = {};
  for (let i = 0; i < 26; i++) {
    if (i === 6 || i === 13) continue;
    const turns = Math.round(4 + 60 * wave(i, 1.7));
    days[shift(today, -i)] = {
      turns,
      tools: { read: turns * 6, edit: turns * 2, run: turns * 5, web: i % 3, play: i % 4 },
      claude: used(wave(i, 1.7)),
      codex: i % 3 ? used(wave(i, 0.9) * 0.5) : used(0),
    };
  }
  if (query.has("empty"))
    return { english: false, today, days: {}, past: 0, civs: [], now: { began: now, ended: 0, turns: 0, paths: [] }, era: "구석기", claude: null, codex: null };
  return {
    english: query.get("lang") === "en",
    today,
    days,
    past: 3,
    civs: [
      { began: now - 60 * 24 * hour, ended: now - 35 * 24 * hour, turns: 2104, paths: ["read", "edit", "run", "run", "web", "edit"] },
      { began: now - 35 * 24 * hour, ended: now - 9 * 24 * hour, turns: 2100, paths: ["run", "edit", "edit", "read", "run", "web"] },
    ],
    now: { began: now - 9 * 24 * hour, ended: 0, turns: 412, paths: ["edit", "run", "web"] },
    era: "왕도",
    claude: {
      at: now - 47 * hour,
      windows: [
        { minutes: 300, used: 62, resets: now - 42 * hour },
        { minutes: 10_080, used: 41, resets: now + 80 * hour },
      ],
    },
    codex: {
      at: now - 4 * 60_000,
      windows: [
        { minutes: 300, used: 84, resets: now + 2 * hour },
        { minutes: 10_080, used: 97, resets: now + 100 * hour },
      ],
    },
  };
}
