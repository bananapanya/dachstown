import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { works } from "../src/themes/europe/works.ts";
import { borough, fountain, streets, streetcar, coastExtension, squareX, stream, trails, walk } from "../src/themes/europe/valley.ts";

test("유럽의 닥스는 기본형에서 윗길에 남고 지형을 펼치면 아래 산책로에 나뉜다", () => {
  for (const shore of [687, 727, 1147]) {
    const paths = trails(shore);
    for (const [height, rows] of [
      [84, 1],
      [125, 1],
      [126, 2],
      [167, 2],
      [168, 3],
    ]) {
      assert.equal(walk(paths, height, 0, 1), paths[rows - 2]);
      for (let i = 0; i < 6; i++) {
        const path = walk(paths, height, i, 6);
        if (i % rows === 0) {
          assert.equal(path, undefined);
          continue;
        }
        assert.equal(path, paths[rows - 1 - (i % rows)]);
        assert.ok(path.right < shore);
        for (let x = 1; x <= path.right; x++) {
          assert.ok(path.foot(x) >= 84 && path.foot(x) <= height - 4);
          assert.ok(Math.abs(path.foot(x) - path.foot(x - 1)) <= 1);
        }
      }
    }
  }
});

test("광장 앞을 돌아가는 두 산책로는 넓어지는 앞바다에 닿기 전에 끝난다", () => {
  for (let shore = 687; shore <= 1147; shore += 10) {
    const paths = trails(shore);
    assert.equal(paths[0].foot(squareX(shore)), 118);
    assert.ok(coastExtension(shore, 83) < coastExtension(shore, 41));
    for (const path of paths) {
      let crosses = false;
      for (let x = 0; x <= path.right; x++) {
        const y = path.foot(x);
        if (Math.abs(x - stream(y)) <= 1) crosses = true;
        assert.ok(x + 18 < coastExtension(shore, y - 84));
      }
      assert.ok(crosses);
    }
  }
});

test("포도밭과 와이너리는 산기슭에 남고 산업시대부터 전차가 구시가와 바닷가를 왕복한다", () => {
  for (const shore of [687, 727, 900, 1147]) {
    for (const era of ["camp", "village", "medieval", "capital"]) assert.equal(streetcar(shore, era, 12), null);
    for (const era of ["industrial", "modern", "future"]) {
      const { start, end, winery } = borough(shore, era);
      const [, path] = trails(shore, era);
      assert.ok(145 < winery - 33 && winery + 32 < start);
      assert.ok(end < path.right);
      for (let x = start; x <= end; x++) {
        assert.equal(path.sidewalk(x), path.foot(x) + 4);
        assert.ok(path.sidewalk(x) < 164);
        assert.ok(x + 12 < coastExtension(shore, path.sidewalk(x) - 84));
      }
      const dog = walk(trails(shore, era), 168, 0, 1);
      assert.equal(dog.foot(start), path.sidewalk(start));
      const west = streetcar(shore, era, 1);
      const east = streetcar(shore, era, 21);
      assert.equal(west.x, start + 8);
      assert.equal(east.x + east.length, end - 8);
      assert.ok(west.doors && east.doors);
      for (let i = 0; i < 800; i++) {
        const car = streetcar(shore, era, i / 20);
        const next = streetcar(shore, era, (i + 1) / 20);
        assert.ok(Math.abs(next.x - car.x) <= 1);
        assert.ok(car.x >= west.x && car.x <= east.x);
        if (car.doors) assert.equal(car.x, next.x);
      }
    }
  }
});

test("시대 전환 시 준공한 윗마을 건물에 맞춰 광장과 주택가가 따로 바뀐다", () => {
  const { eras } = JSON.parse(readFileSync(new URL("../src/themes/europe/art.json", import.meta.url)));
  for (const [era, previous, start, plaza, district] of [
    ["village", "camp", 30, 34, 38],
    ["medieval", "village", 180, 211, 223],
    ["capital", "medieval", 330, 435, 394],
    ["industrial", "capital", 840, 888, 895],
    ["modern", "industrial", 1200, 1262, 1238],
    ["future", "modern", 1600, 1670, 1628],
  ]) {
    const at = (points) =>
      streets(era, (name) => {
        const piece = eras[era].pieces.find((p) => p.name === name);
        assert.ok(piece && !piece.path && !piece.until);
        return points >= piece.at + (piece.at === start ? works.delay(era, piece) : 0);
      });
    assert.deepEqual(at(start), { square: previous, district: previous });
    assert.equal(at(plaza - 1).square, previous);
    assert.equal(at(plaza).square, era);
    assert.equal(at(district - 1).district, previous);
    assert.equal(at(district).district, era);
    if (era === "industrial") {
      assert.equal(streetcar(727, at(district - 1).district, 1), null);
      assert.ok(streetcar(727, at(district).district, 1));
    }
  }
});

test("모닥불과 우물에는 물줄기가 없고 분수의 물줄기는 수반 안에 떨어진다", () => {
  for (const era of ["camp", "village"]) assert.equal(fountain(era).length, 0);
  for (const era of ["medieval", "capital", "industrial", "modern", "future"]) {
    const jets = fountain(era);
    assert.ok(jets.length);
    for (const { spout, height, reach, lift } of jets) {
      const radius = era === "medieval" ? 18 : 23;
      assert.ok(Math.max(spout, reach) + 3 <= radius);
      assert.ok(height > 0 && lift > 0);
      if (era === "modern" || era === "future") assert.ok(height <= 3);
      else assert.ok(height > 3);
    }
  }
});
