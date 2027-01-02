import test from "node:test";
import assert from "node:assert/strict";
import { portEquipment, railOpen, trainX, wagons, exchange, pickup, release, depart, harborClock, voyageTime } from "../src/themes/europe/freight.ts";
import { trades } from "../src/themes/europe/trade.ts";
import { bench, workshop } from "../src/themes/europe/workshop.ts";

test("같은 시대의 수입품과 수출품은 색을 빼도 윤곽이 다르고 갑판 한 칸에 들어간다", () => {
  assert.equal(trades.length, 7);
  for (const [tier, { incoming, outgoing }] of trades.entries()) {
    for (const goods of [incoming, outgoing]) {
      const width = goods.pixels[0].length;
      assert.ok(width <= (tier >= 5 ? 11 : 8));
      assert.equal(goods.pixels.length, 8);
      for (const row of goods.pixels) {
        assert.equal(row.length, width);
        assert.match(row, /^[.0-4]+$/);
      }
    }
    const shape = (goods) => goods.pixels.join("/").replace(/[0-4]/g, "#");
    assert.notEqual(shape(incoming), shape(outgoing));
  }
});

test("작업대 동작은 하역 시계의 한 주기 안에서 이어지고 표찰의 영역에 들어간다", () => {
  for (const tier of trades.keys()) {
    const draw = (time) => {
      const pixels = [];
      workshop((x, y, w, h, color) => {
        assert.ok(x >= bench.x && x + w <= bench.x + bench.width && y >= 0 && y + h <= bench.height);
        pixels.push([x, y, w, h, color]);
      }, bench.height, tier, time, false);
      return JSON.stringify(pixels);
    };
    assert.equal(draw(0), draw(voyageTime));
    assert.ok(new Set(Array.from({ length: 8 }, (_, i) => draw(i / 4))).size >= 3);
  }
});

test("왕도는 인부가 짐을 나르고 산업시대 철도가 개통되면 크레인을 쓴다", () => {
  for (const points of [330, 415, 484, 485, 839, 2100]) assert.equal(portEquipment(3, points).lift, false);
  assert.equal(portEquipment(3, 485).tier, 3);
  assert.equal(portEquipment(4, railOpen - 1).lift, false);
  assert.deepEqual(portEquipment(4, railOpen), { tier: 4, lift: true });
  for (const age of [5, 6]) assert.equal(portEquipment(age, 1600).lift, true);
});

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

test("쉬는 마을에서는 짐을 다 옮긴 뒤 멈추고, 일이 시작되면 이어서 떠난다", () => {
  for (const train of [true, false]) {
    for (let start = 0; start < voyageTime * 2; start += 0.7) {
      let clock = start;
      for (let i = 0; i < 400; i++) clock = harborClock(clock, 0.125, true, train);
      assert.ok(clock >= start && clock - start <= voyageTime);
      assert.equal(harborClock(clock, 600, true, train), clock);
      const t = clock % voyageTime;
      // 배는 접안해 있고 옮기던 짐이 없다.
      assert.equal(voyageTime * Math.floor(clock / voyageTime) + (train ? depart : 26), clock);
      assert.ok(t >= 6 && t <= 27);
      if (train) {
        assert.ok(exchange(t).loads.every((item) => item.at !== "hook"));
        assert.equal(trainX(t, 727, 112), trainX(depart - 1, 727, 112));
      }
      assert.equal(harborClock(clock, 0.125, false, train), clock + 0.125);
    }
  }
});
