// 2000년 1월 6일 합삭을 기준으로 한 평균 삭망월. 위도·경도별 천문력은 아니다.
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const MONTH = 29.530588 * 86_400_000;

export function lunarPhase(date: Date) {
  const age = (date.getTime() - NEW_MOON) / MONTH;
  return age - Math.floor(age);
}

// 남중 시각은 위상에 따라 한 바퀴 늦어진다. 삭에는 해와 같은 길이,
// 보름에는 밤 길이만큼 떠 있도록 계절에 따른 낮 길이를 반영한다.
export function moonTrack(hour: number, phase: number, rise: number, set: number) {
  const transit = (rise + set) / 2 + 24 * phase;
  const duration = 12 + (set - rise - 12) * Math.cos(2 * Math.PI * phase);
  const moonrise = (transit - duration / 2 + 24) % 24;
  const moonset = (moonrise + duration) % 24;
  const progress = ((hour - moonrise + 24) % 24) / duration;
  return { moonrise, moonset, progress };
}
