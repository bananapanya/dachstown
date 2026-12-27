import test from "node:test";
import assert from "node:assert/strict";
import { ceiling, fresh, recent, shift, streak } from "../src/diary.ts";

const day = (turns) => ({ turns, tools: {}, claude: { input: 1, output: 2, cached: 3 }, codex: { input: 0, output: 0, cached: 0 } });

test("달과 해를 넘어 날짜를 센다", () => {
  assert.equal(shift("2026-12-31", 1), "2027-01-01");
  assert.equal(shift("2028-03-01", -1), "2028-02-29");
});
test("쉰 날도 빈 날로 채운다", () => {
  const days = recent({ "2026-12-25": day(3) }, "2026-12-27", 4);
  assert.deepEqual(days.map(([date, d]) => [date, d.turns]), [["2026-12-24", 0], ["2026-12-25", 3], ["2026-12-26", 0], ["2026-12-27", 0]]);
});
test("이어서 일한 날은 오늘 아직 쉬었어도 끊기지 않는다", () => {
  const days = { "2026-12-23": day(1), "2026-12-25": day(2), "2026-12-26": day(1) };
  assert.equal(streak(days, "2026-12-27"), 2);
  assert.equal(streak({ ...days, "2026-12-27": day(1) }, "2026-12-27"), 3);
  // 토큰만 쓰고 턴을 끝내지 못한 날은 세지 않는다.
  assert.equal(streak({ ...days, "2026-12-26": day(0) }, "2026-12-27"), 0);
  assert.equal(streak({}, "2026-12-27"), 0);
});
test("캐시는 새 토큰이 아니다", () => assert.equal(fresh(day(1).claude), 3));
test("눈금은 가장 큰 값을 덮는다", () => {
  assert.deepEqual([0, 3, 5, 41, 130, 999, 1000, 61_000].map(ceiling), [4, 4, 6, 60, 200, 1000, 1000, 80_000]);
});
