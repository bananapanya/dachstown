import test from "node:test";
import assert from "node:assert/strict";
import { trainX, wagons, exchange, pickup, release, depart } from "../src/freight.ts";

for (const shore of [687, 727, 1147]) {
  test("항구 접안과 두 차례 선적, 역 정차 및 터널 복귀 · 해안 " + shore, () => {
    const position = (t) => trainX(t, shore, 112);
    for (const t of [0, 35.95, 36]) assert.ok(position(t) + wagons[1] + 7 < 109);
    for (let i = 0; i < 288; i++) {
      const t = i / 8;
      if (t < 8.5) assert.ok(position(t) <= position(t + 0.125));
      if (t >= depart) assert.ok(position(t) >= position(t + 0.125));
    }
    for (const t of [8.5, 10, 15, 17, 20, 23.5, depart])
      assert.deepEqual(
        wagons.map((dx) => position(t) + dx - shore),
        [-5, 10],
      );
    for (const t of [32, 33, 34]) assert.equal(position(t), 112);
  });
}

test("수출품과 수입품을 한 번씩 맞바꾼다", () => {
  const locations = (t) => exchange(t).loads.map((item) => item.at);
  assert.deepEqual(locations(4), ["ship", "ship", "wagon", "wagon"]);
  assert.deepEqual(locations(12), ["quay", "quay", "wagon", "wagon"]);
  assert.deepEqual(locations(18), ["quay", "quay", "ship", "ship"]);
  assert.deepEqual(locations(depart), ["wagon", "wagon", "ship", "ship"]);
  for (let i = 0; i <= 3600; i++) {
    const { loads, slot, phase, from } = exchange(i / 100);
    assert.equal(new Set(loads.map((item) => item.at + item.slot)).size, 4);
    const held = loads.filter((item) => item.at === "hook");
    assert.equal(held.length, Number(phase >= pickup && phase < release));
    if (held.length) {
      assert.equal(held[0].slot, slot);
      assert.equal(held[0].imported, from !== "wagon");
    }
  }
});
