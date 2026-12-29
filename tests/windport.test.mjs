import test from "node:test";
import assert from "node:assert/strict";
import { forage } from "../src/themes/windport/wildlife.ts";
import { tintLeaves } from "../src/themes/windport/foliage.ts";
import { cameraStart, practice, pose, duration } from "../src/themes/windport/motion.ts";

test("동료는 20초 동안 모든 동작을 마치고 원래 자리로 돌아온다", () => {
  const actions = new Set();
  let last = 0;
  for (let i = 0; i <= 600; i++) {
    const { action, time, offset } = practice(i / 30);
    actions.add(action);
    assert.ok(Math.abs(offset - last) < 0.081);
    last = offset;
    if (action in duration) assert.ok(time >= 0 && time < duration[action]);
    const { frame, lift } = pose(action, time);
    assert.ok(Number.isInteger(frame) && frame >= 0 && frame < 16);
    assert.ok(lift >= 0 && lift < 0.5);
  }
  assert.equal(last, 0);
  assert.deepEqual([...actions].sort(), ["attack", "idle", "jump", "run", "skill", "walk"]);
});

test("걷기와 달리기는 네 프레임을 따로 쓰고 점프는 착지로 끝난다", () => {
  for (let i = 0; i < 4; i++) {
    assert.equal(pose("walk", i / 8).frame, i);
    assert.equal(pose("run", i / 13).frame, 4 + i);
  }
  assert.equal(pose("jump", 0).lift, 0);
  assert.ok(pose("jump", 0.33).lift > 0.45);
  assert.equal(pose("jump", duration.jump).lift, 0);
  assert.equal(pose("jump", duration.jump).frame, 15);
});

test("바람빛 항구의 잎과 풀만 계절에 맞게 물들이고 바다와 석재는 유지한다", () => {
  for (const art of ["alley", "meadow", "valley"]) {
    const original = new Uint8ClampedArray(2172 * 4);
    original.set([27, 132, 231, 255, 241, 232, 219, 255, 50, 130, 32, 255]);
    original.set([50, 130, 32, 255], 1900 * 4);
    for (const spring of [true, false]) {
      const pixels = original.slice();
      tintLeaves(pixels, 2172, art, spring);
      assert.deepEqual(pixels.slice(0, 8), original.slice(0, 8));
      assert.equal(pixels[8] < pixels[9], spring);
      const [r, g, b, a] = pixels.slice(1900 * 4);
      assert.ok(r > g);
      assert.equal(b > g, spring);
      assert.equal(a, 255);
    }
  }
});

test("폭포 계곡의 물빛과 돌길은 계절이 바뀌어도 유지된다", () => {
  const width = 2172;
  const original = new Uint8ClampedArray(width * 480 * 4);
  const water = (width * 421 + 1196) * 4;
  const path = (width * 470 + 1577) * 4;
  const tree = (width * 200 + 2050) * 4;
  original.set([21, 192, 208, 255], water);
  original.set([251, 221, 171, 255], path);
  original.set([78, 160, 42, 255], tree);
  for (const spring of [true, false]) {
    const pixels = original.slice();
    tintLeaves(pixels, width, "valley", spring);
    for (const i of [water, path])
      assert.deepEqual(pixels.slice(i, i + 4), original.slice(i, i + 4));
    assert.equal(pixels[tree + 2] > pixels[tree + 1], spring);
  }
});

test("계곡과 호수 경계의 나무는 같은 색으로 이어지고 호수는 물들지 않는다", () => {
  for (const spring of [true, false]) {
    const valley = new Uint8ClampedArray(2172 * 4);
    const lake = new Uint8ClampedArray(2172 * 4);
    const leaf = [64, 141, 48, 255];
    const water = [28, 203, 224, 255];
    valley.set(leaf, valley.length - 4);
    lake.set(leaf);
    lake.set(water, 4);
    tintLeaves(valley, 2172, "valley", spring);
    tintLeaves(lake, 2172, "lake", spring);
    assert.deepEqual(valley.slice(-4), lake.slice(0, 4));
    assert.deepEqual([...lake.slice(4, 8)], water);
  }
});

test("항구에서는 화면 안에서 먼저 걷고 양쪽 끝에서 카메라가 멈춘다", () => {
  assert.equal(cameraStart(0, 3, 5, 9), 0);
  assert.equal(cameraStart(0, 5.9, 5, 9), 2);
  assert.equal(cameraStart(2, 4, 5, 9), 2);
  assert.ok(Math.abs(cameraStart(2, 2.1, 5, 9) - 1) < 1e-9);
  assert.equal(cameraStart(2, 0, 5, 9), 0);
  assert.equal(cameraStart(4, 9, 5, 9), 4);
  assert.equal(cameraStart(4, 9, 9, 9), 0);
});

test("초원과 계곡 구간의 계절 팔레트는 나무와 풀을 구별하고 수면과 흙길은 유지한다", () => {
  for (const [art, x, tree] of [
    ["headland", 350, false], ["pasture", 350, true],
    ["wheat", 850, false], ["springhead", 850, true],
    ["brook", 350, false], ["grove", 500, true],
    ["rapids", 800, false], ["ruins", 700, true],
  ]) {
    const original = new Uint8ClampedArray(1536 * 4);
    original.set([12, 127, 225, 255, 234, 195, 110, 255]);
    original.set([58, 154, 35, 255], 4 * x);
    for (const spring of [true, false]) {
      const pixels = original.slice();
      tintLeaves(pixels, 1536, art, spring);
      assert.deepEqual(pixels.slice(0, 8), original.slice(0, 8));
      assert.equal(pixels[x * 4] > pixels[x * 4 + 1], tree || !spring);
    }
  }
});

test("양과 사슴은 이동을 멈춰 풀을 뜯고 위치가 튀지 않게 돌아온다", () => {
  let previous = forage(0);
  for (let i = 1; i <= 2000; i++) {
    const p = forage(i / 100);
    assert.ok(Math.abs(p.offset - previous.offset) <= 0.004);
    assert.ok(Math.abs(p.offset) <= 0.5);
    assert.ok(p.raise >= 0 && p.raise <= 1);
    if (i % 1000 >= 300) assert.equal(p.step, 0);
    previous = p;
  }
  assert.equal(forage(4).raise, 1);
  assert.equal(forage(8).raise, 0);
  assert.equal(forage(10).facing, -1);
  assert.deepEqual(forage(20), forage(0));
});
