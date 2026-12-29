import test from "node:test";
import assert from "node:assert/strict";
import { forage } from "../src/themes/windport/wildlife.ts";
import { settleSnow, tintLeaves } from "../src/themes/windport/foliage.ts";
import {
  cameraStart, practice, pose, duration, elbowRoom, emptyLane, follow, haunt, laneOffset, post, residents, retire,
  roam, steer, stir, viewpoint,
} from "../src/themes/windport/motion.ts";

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
  assert.deepEqual([...actions].sort(), ["attack", "idle", "jump", "skill", "walk"]);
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

test("겨울 눈은 원래 수관과 꽃의 윤곽을 보존한다", () => {
  const pixels = new Uint8ClampedArray([0, 0, 0, 0, 83, 155, 31, 190, 209, 60, 124, 255]);
  const guide = new Uint8ClampedArray(pixels.length).fill(250);
  settleSnow(pixels, guide, 3);
  assert.deepEqual([pixels[3], pixels[7], pixels[11]], [0, 190, 255]);
  assert.ok(pixels[4] > 100 && pixels[6] > 60);
  assert.ok(pixels[8] - pixels[9] > 80);
});

function party(count, leader, spacing, body) {
  const members = [];
  for (let i = 0; i < count; i++) {
    const lane = emptyLane(members);
    members.push({
      x: leader + laneOffset(lane, spacing) * body,
      lane, home: 0, facing: 1, gait: "idle", stride: 0, trailing: 0, placed: true, settled: 0, shift: 0, room: 0,
    });
  }
  return members;
}

test("모험가는 걸어서 줄지어 따라오고 주인공이 멈추면 그 자리에 선다", () => {
  const body = 0.1, spacing = 2.4, walk = 0.3, run = 0.52, dt = 1 / 60;
  const members = party(5, 3, spacing, body);
  const trail = { leader: 3, heading: 0, pace: 0, body, spacing, walk, run, min: body, max: 17 - body };
  const gaits = new Set();
  const step = (heading, pace, seconds) => {
    gaits.clear();
    for (let i = 0; i < seconds * 60; i++) {
      trail.heading = heading;
      trail.pace = heading ? pace : 0;
      trail.leader += heading * pace * dt;
      for (const c of members) {
        const before = c.x + c.shift;
        follow(c, trail, dt, members);
        assert.ok(Math.abs(c.x + c.shift - before) <= run * 1.1 * dt + 1e-12);
        gaits.add(c.gait);
      }
    }
  };
  const line = () => members.map(c => (trail.leader - c.x) / body).sort((a, b) => a - b);
  // 앞에 서 있던 동료는 주인공이 지나갈 때까지 기다리고, 뒤의 동료는 가까운 순서로 출발한다.
  const ahead = members.find(c => c.x > trail.leader);
  const waited = ahead.x;
  step(1, walk, 0.3);
  assert.equal(ahead.x, waited);
  assert.equal(ahead.facing, -1);
  for (const [pace, gait] of [[walk, "walk"], [run, "run"], [walk / 2, "walk"]]) {
    step(1, pace, 12);
    const gaps = line();
    assert.ok(gaps[0] > 1 && gaps.at(-1) < 7.5, gaps.join());
    for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i] - gaps[i - 1] > 0.9);
    for (const c of members) assert.deepEqual([c.gait, c.facing, c.settled, c.placed], [gait, 1, 0, false]);
    // 주인공이 걷는 동안에는 뛰지 않는다.
    assert.equal(gaits.has("run"), pace === run);
  }
  // 멈추면 일제히 흩어지지 않고 서 있던 줄 그대로 쉰다.
  const stopped = members.map(c => c.x);
  step(0, 0, 6);
  assert.deepEqual(members.map(c => c.x), stopped);
  assert.deepEqual([...gaits], ["idle"]);
  for (const c of members) assert.ok(c.settled > 5 && c.facing === 1);

  // 한 명씩 자기 자리로 걸어가고, 나머지는 움직이지 않는다.
  const roamer = members.find(c => c.lane === 1);
  roam(roamer, members.values(), trail);
  step(0, 0, 8);
  assert.ok(roamer.placed && Math.abs(roamer.x - post(1, trail)) < 1e-9 && roamer.x > trail.leader);
  assert.deepEqual([...gaits].sort(), ["idle", "walk"]);
  assert.deepEqual(members.filter(c => c !== roamer).map(c => c.x), stopped.filter((_, i) => members[i] !== roamer));
  // 자리를 잡은 뒤에는 가까운 빈자리로 옮긴다.
  roamer.shift = 0.05;
  roam(roamer, members.values(), trail);
  assert.equal(new Set(members.map(c => c.lane)).size, 5);
  assert.ok([5, 6].includes(roamer.lane));
  step(0, 0, 0.1);
  assert.deepEqual([roamer.shift, roamer.settled, roamer.gait], [0, 0, "walk"]);
  step(0, 0, 8);
  assert.ok(Math.abs(roamer.x - post(roamer.lane, trail)) < 1e-9);

  // 다시 출발하면 뒤에 있던 동료부터 차례로 따라붙는다.
  step(1, walk, 0.5);
  assert.ok(members.some(c => c.gait === "walk") && members.some(c => c.gait === "idle"));
  step(1, walk, 12);
  assert.ok(line()[0] > 1 && line().at(-1) < 8.5 && !gaits.has("run"));
});

test("쉬는 모험가는 주인공이나 다른 동료와 겹치지 않게 비켜 서고 멀리 뒤처졌을 때만 뛴다", () => {
  const body = 0.1, dt = 1 / 60;
  const trail = { leader: 5, heading: 0, pace: 0, body, spacing: 2.4, walk: 0.3, run: 0.52, min: body, max: 17 - body };
  const make = (lane, x) => ({ x, lane, home: x, facing: 1, gait: "idle", stride: 0, trailing: 0, placed: false, settled: 0, shift: 0, room: 0 });
  const members = [make(0, 4.98), make(1, 4.7), make(2, 4.72), make(3, 3.9)];
  const gaits = members.map(() => new Set());
  for (let i = 0; i < 600; i++)
    members.forEach((c, n) => { follow(c, trail, dt, members); gaits[n].add(c.gait); });
  const [beside, kept, yielded, late] = members;
  assert.ok(Math.abs(beside.x - 4.89) < 1e-9);
  assert.equal(kept.x, 4.7);
  assert.ok(kept.x - yielded.x >= 0.9 * body && kept.x - yielded.x <= body + 1e-9);
  // 줄에서 두 걸음 넘게 벌어졌으면 걸어와서 앞사람 뒤에 선다.
  assert.ok(Math.abs(yielded.x - late.x - body) < 1e-9);
  assert.ok(!gaits.some(seen => seen.has("run")));

  // 연습은 바깥쪽 이웃과 화면 끝까지 남은 자리만큼만 걸어 나간다.
  const [inner, outer, edge] = [make(0, 4.875), make(2, 4.635), make(1, 16.85)];
  inner.placed = outer.placed = edge.placed = true;
  assert.ok(Math.abs(elbowRoom(outer, [inner, outer, edge], trail, -1) - 1.4 / 1.425) < 1e-9);
  assert.ok(Math.abs(elbowRoom(inner, [inner, outer, edge], trail, -1) - 1.4 / 1.425) < 1e-9);
  outer.lane = 7;
  outer.placed = false;
  outer.x = 4.75;
  assert.equal(elbowRoom(inner, [inner, outer, edge], trail, -1), 0);
  assert.ok(Math.abs(elbowRoom(edge, [inner, outer, edge], trail, 1) - 0.5 / 1.425) < 1e-9);

  const far = make(0, 3);
  trail.leader = 5;
  let ran = false;
  for (let i = 0; i < 900; i++) {
    follow(far, trail, dt, [far]);
    ran ||= far.gait === "run";
  }
  assert.ok(ran && Math.abs(far.x - (5 - 1.25 * body)) < 1e-9);
});

test("길 끝에서는 모험가가 안쪽으로만 자리를 잡고 유람은 경치마다 쉬었다가 끝에서 되돌아온다", () => {
  const body = 0.1, trail = { leader: 0.15, heading: 0, pace: 0, body, spacing: 2, walk: 0.3, run: 0.52, min: body, max: 17 - body };
  const members = party(4, trail.leader, 2, body);
  for (let i = 0; i < 600; i++) for (const c of members) follow(c, trail, 1 / 60, members);
  const spots = members.map(c => c.x).sort((a, b) => a - b);
  assert.ok(spots[0] >= trail.min);
  for (let i = 1; i < spots.length; i++) assert.ok(spots[i] - spots[i - 1] > 1.9 * body);

  const stops = [];
  let at = 1.2, heading = 1;
  for (let i = 0; i < 14; i++) {
    const next = viewpoint(at, heading, 17, 3);
    assert.ok((next.stop - at) * next.heading > 0);
    ({ stop: at, heading } = next);
    stops.push(at);
  }
  assert.deepEqual(stops, [3.5, 6.5, 9.5, 12.5, 15.5, 16.5, 15.5, 12.5, 9.5, 6.5, 3.5, 0.5, 3.5, 6.5]);
  assert.deepEqual(viewpoint(16.9, 1, 17, 1), { stop: 16.5, heading: -1 });
});

test("마우스를 띠 끝에 대면 그쪽으로 걷고 맨 끝에서는 뛴다", () => {
  assert.deepEqual(steer(500, 1000), { direction: 0, run: false });
  assert.deepEqual(steer(60, 1000), { direction: -1, run: false });
  assert.deepEqual(steer(940, 1000), { direction: 1, run: false });
  assert.deepEqual(steer(0, 1000), { direction: -1, run: true });
  assert.deepEqual(steer(999, 1000), { direction: 1, run: true });
  // 좁은 창에서는 걷는 구역과 뛰는 구역이 함께 줄어든다.
  assert.deepEqual(steer(20, 400), { direction: -1, run: false });
  assert.deepEqual(steer(5, 400), { direction: -1, run: true });
});

test("세션이 없는 모험가는 마을에서 지내다가 세션이 생기면 주인공을 찾아오고 끝나면 돌아간다", () => {
  const body = 0.1, dt = 1 / 60;
  const trail = { leader: 9, heading: 0, pace: 0, body, spacing: 2.4, walk: 0.3, run: 0.52, min: 8, max: 10 };
  const c = { x: 2.5, lane: -1, home: 2.5, facing: 1, gait: "idle", stride: 0, trailing: 0, placed: false, settled: 0, shift: 0, room: 0 };
  const bystander = { ...c, x: 8.875, lane: 0, settled: 9 };
  const gaits = new Set();
  const run = (act, seconds) => {
    gaits.clear();
    for (let i = 0; i < seconds * 60; i++) {
      act();
      gaits.add(c.gait);
    }
  };
  // 마을에서는 집 근처 자리를 걸어서 오간다.
  const places = new Set();
  for (let seconds = 0; seconds < 600; seconds += 1) {
    const place = haunt(3, seconds);
    assert.ok(Math.abs(place) <= 2.2 + 1e-9);
    places.add(place);
    c.home = 2.5 + place * body;
    run(() => retire(c, trail, dt), 1);
    assert.ok(!gaits.has("run") && Math.abs(c.x - 2.5) <= 2.2 * body + 1e-9);
  }
  assert.ok(places.size >= 4);
  assert.ok(c.settled > 0 && c.lane === -1);

  // 세션이 생기면 멀리서 달려와 줄 끝에 서고, 지나가는 동안 서 있던 동료는 비키지 않는다.
  c.lane = 1;
  run(() => { follow(c, trail, dt, [c, bystander]); follow(bystander, trail, dt, [c, bystander]); }, 30);
  assert.ok(Math.abs(c.x - (9 - 2.25 * body)) < 1e-9 && c.settled > 5);
  assert.equal(bystander.x, 8.875);

  // 길 앞쪽 멀리 있던 동료는 다가오는 주인공을 마중 나온다.
  const ahead = { ...c, x: 12, lane: 0, settled: 0 };
  trail.heading = 1;
  trail.pace = 0.3;
  for (let i = 0; i < 600; i++) follow(ahead, trail, dt, [ahead]);
  assert.ok(Math.abs(ahead.x - (9 + 7.25 * body)) < 1e-9 && ahead.gait === "idle");

  // 세션이 끝나면 걸어서 마을로 돌아간다.
  trail.heading = 0;
  c.home = 2.5;
  run(() => retire(c, trail, dt), 30);
  assert.deepEqual([c.x, c.lane, c.placed, [...gaits].sort().join()], [2.5, -1, false, "idle,walk"]);
});

test("주민과 동물은 제 구역 안에서 걷다 쉬기를 되풀이하고 고양이가 가장 오래 쉰다", () => {
  const body = 0.13, walk = 0.32, dt = 1 / 60;
  const folk = residents();
  const away = { leader: 16, pace: 0, walk, body };
  const moving = { baker: 0, dog: 0, cat: 0 }, count = { baker: 0, dog: 0, cat: 0 };
  const trips = folk.map(() => 0);
  for (let i = 0; i < 600 * 60; i++) {
    folk.forEach((r, n) => {
      const before = r.x, was = r.moving;
      stir(r, dt, away);
      assert.ok(r.x >= r.from && r.x <= r.to);
      assert.ok(Math.abs(r.x - before) <= 0.26 * walk * dt + 1e-12);
      assert.equal(r.mood, "roam");
      if (r.moving) moving[r.kind]++;
      if (r.moving && !was) trips[n]++;
      count[r.kind]++;
    });
  }
  // 열 분 동안 누구나 여러 번 자리를 옮기되 한꺼번에 움직이지는 않는다.
  assert.ok(trips.every(n => n >= 8), trips.join());
  assert.ok(new Set(trips).size > 5);
  const share = kind => moving[kind] / count[kind];
  assert.ok(share("cat") < share("baker") && share("cat") < share("dog"));
  assert.ok(share("dog") < 0.6);
  // 같은 씨앗이면 같은 하루를 보낸다.
  const [a, b] = [residents(), residents()];
  for (let i = 0; i < 3000; i++) for (const r of [...a, ...b]) stir(r, dt, away);
  assert.deepEqual(a, b);
});

test("개는 주인공을 반기러 와서 곁에 앉고 고양이는 달려오는 주인공을 피한다", () => {
  const body = 0.13, walk = 0.32, dt = 1 / 60;
  const folk = residents();
  const corgi = folk.find(r => r.kind === "dog" && r.from === 2.12);
  const trail = { leader: 2.4, pace: 0, walk, body };
  const run = (seconds, each) => {
    for (let i = 0; i < seconds * 60; i++) {
      each?.();
      stir(corgi, dt, trail);
    }
  };
  run(4);
  assert.equal(corgi.mood, "greet");
  assert.ok(Math.abs(Math.abs(corgi.x - 2.4) - 0.85 * body) < 1e-9 && !corgi.moving);
  assert.equal(corgi.facing, Math.sign(2.4 - corgi.x));
  // 걸으면 구역 끝까지 따라오고, 구역을 벗어나면 배웅한 뒤 제 볼일로 돌아간다.
  trail.pace = walk;
  run(1.2, () => { trail.leader += walk * dt; });
  assert.ok(corgi.x === corgi.to && corgi.mood === "greet");
  run(2, () => { trail.leader += walk * dt; });
  assert.ok(corgi.mood === "roam" && corgi.cool > 20);
  // 곁에 오래 서 있으면 흥미를 잃었다가 한참 뒤 다시 온다.
  trail.leader = 2.3;
  trail.pace = 0;
  corgi.cool = 0;
  let greetings = 0, mood = corgi.mood;
  run(120, () => { if (corgi.mood === "greet" && mood !== "greet") greetings++; mood = corgi.mood; });
  assert.ok(greetings >= 2 && greetings <= 4, String(greetings));

  const cat = folk.find(r => r.kind === "cat" && r.from === 3.3);
  cat.x = cat.goal = 3.4;
  const chase = { leader: 3.4 - 1.5 * body, pace: walk, walk, body };
  stir(cat, dt, chase);
  assert.equal(cat.mood, "roam");
  chase.pace = walk * 1.73;
  let fastest = 0;
  for (let i = 0; i < 240; i++) {
    const before = cat.x;
    stir(cat, dt, chase);
    fastest = Math.max(fastest, (cat.x - before) / dt);
  }
  assert.ok(cat.x === cat.to && cat.mood === "roam" && !cat.moving);
  assert.ok(Math.abs(fastest - 0.7 * walk) < 1e-9);
});
