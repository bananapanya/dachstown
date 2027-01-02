import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import themes from "../src/themes.json" with { type: "json" };
import art from "../src/themes/fantasy/art.json" with { type: "json" };
import { Rally, bridgePost, campaign, orders, bosses, clash, siegeMeteors } from "../src/themes/fantasy/campaign.ts";
import { impactRuin, reachedByWave } from "../src/meteor.ts";
import { along, dogRoad, grainTrip, lowlandFront, lowlandLanes, routes } from "../src/themes/fantasy/routes.ts";
import { bridgeCounter, Duel, motion } from "../src/themes/fantasy/combat.ts";
import { facades } from "../src/themes/fantasy/facades.ts";

const { eras, end } = themes.find((t) => t.id === "fantasy");

test("검은 강의 초소는 완료한 턴으로 탈환·공사·보급 단계를 복원한다", () => {
  for (const [points,expected] of [[839,null],[840,"enemy"],[1510,"enemy"],[1511,"captured"],
    [1516,"captured"],[1517,"building"],[1528,"building"],[1529,"open"],[1600,"open"],[end,"open"],[0,null]]) {
    const {stage,fronts}=campaign(eras,end,points);
    assert.equal(bridgePost(stage,fronts[1]),expected);
  }
});

test("방패병이 버티고 세 화살이 순서대로 날아 적 대열이 벌어진 뒤 기병이 돌격한다", () => {
  const ready=bridgeCounter(0.8);
  assert.equal(ready.brace,1);
  assert.ok(ready.shot.every(flight=>flight<0));
  const volley=bridgeCounter(1.55);
  assert.ok(volley.shot.every(flight=>flight>0 && flight<1));
  assert.ok(volley.shot[0]>volley.shot[1] && volley.shot[1]>volley.shot[2]);
  assert.equal(volley.gap,0);
  const hit=bridgeCounter(1.8);
  assert.ok(hit.shot[0]>=1 && hit.gap>0 && hit.charge===0);
  assert.ok(bridgeCounter(2.8).charge>0);
  assert.equal(bridgeCounter(4.9).charge,1);
});

test("대형 운석 세 개가 각 거점을 차례로 무너뜨리고 충격파가 돌다리까지 닿는다", () => {
  assert.deepEqual(siegeMeteors.map(m => m.name), ["gate", "castle", "throne"]);
  for (const width of [920, 960, 1440, 3840]) {
    const positions = [48, 353, 790];
    const sites = siegeMeteors.map((m, i) => ({ ...m,
      x: Math.round(positions[i] * width / 960) + Math.round(art.buildings[m.name].w / 2), y: 53,
    }));
    const speed = width / 13;
    const reached = (time, x) => reachedByWave(sites, impactRuin(time, speed, width), width, speed, x);
    for (const [i, site] of sites.entries()) {
      assert.equal(reachedByWave(sites, 0.55, width, speed, site.x), false);
      if (i) assert.equal(reached(site.delay - 0.01, site.x), false);
      assert.equal(reached(site.delay, site.x), true);
    }
    const bridge = Math.round(601 * width / 960);
    assert.equal(reached(3, bridge), false);
    assert.equal(reached(7, bridge), true);
    for (let x = 0; x < width; x += 5) assert.ok(reached(13, x));
  }
});

test("곡물 수레는 정차 중에 짐을 옮기고 같은 길을 가득 실어 갔다가 빈 채 돌아온다", () => {
  const legs = { loaded: [], empty: [] };
  let previous = grainTrip(0);
  for (let i = 1; i <= 288; i++) {
    const trip = grainTrip(i / 10);
    if (trip.sacks !== previous.sacks) assert.equal(trip.progress, previous.progress);
    if (trip.moving) {
      const back = trip.returning;
      assert.equal(trip.sacks, back ? 0 : 3);
      assert.ok(back ? trip.progress <= previous.progress : trip.progress >= previous.progress);
      legs[back ? "empty" : "loaded"].push(trip.progress);
    }
    previous = trip;
  }
  assert.deepEqual(previous, grainTrip(0));
  for (const samples of Object.values(legs)) {
    assert.ok(Math.min(...samples) < 0.01 && Math.max(...samples) > 0.99);
  }
});

test("계곡 시설은 왕성 절반보다 낮고 색을 빼도 서로 다른 윤곽을 가진다", () => {
  const silhouettes = new Set();
  for (const [name, rows] of Object.entries(facades)) {
    assert.ok(rows.length > 0 && rows.length < art.buildings.castle.h / 2, name);
    for (const row of rows) assert.match(row, /^[.1-5#=+*abcdeorR!gGBvV-]+$/, name);
    const outline = rows.map((row) => row.replace(/[^.]/g, "#").replace(/\.+$/, "")).join("\n");
    assert.ok(!silhouettes.has(outline), name);
    silhouettes.add(outline);
  }
});

test("유럽을 기본으로 유지하고, 같은 점수에서 문명이 끝난다", () => {
  assert.equal(themes[0].id, "europe");
  assert.equal(end, themes[0].end);
  assert.equal(bosses.length, eras.length);
  assert.equal(new Set(eras.map((e) => e.key)).size, eras.length);
  for (const [stage, era] of eras.entries()) {
    assert.equal(campaign(eras, end, era.at).stage, stage);
    if (stage) assert.ok(campaign(eras, end, era.at - 1).fronts.every((x, i) => x <= campaign(eras, end, era.at).fronts[i]));
  }
});

test("세 전선은 한 곳씩 전진하며 마지막에도 적 요새를 남긴다", () => {
  let previous = campaign(eras, end, 0).fronts;
  const moves = [0, 0, 0];
  for (let p = 1; p <= end; p++) {
    const { fronts } = campaign(eras, end, p);
    assert.ok(fronts[0] > fronts[1] && fronts[1] > fronts[2]);
    assert.ok(fronts[0] < 790);
    assert.equal(fronts.filter((x, i) => x !== previous[i]).length, 1);
    fronts.forEach((x, i) => {
      assert.ok(x >= previous[i]);
      if (x > previous[i]) moves[i]++;
    });
    previous = fronts;
  }
  assert.equal(
    moves.reduce((a, b) => a + b),
    end,
  );
  assert.ok(moves.every((x) => x > 690));
  assert.deepEqual(campaign(eras, end, 999999).fronts, previous);
});

test("각 시대의 산길은 굽어 내려오고 협곡과 숲길은 서로 다른 높이에서 전선에 닿는다", () => {
  for (const width of [920, 960, 1440]) {
    const road = (x) => 60 + Math.round(4 * Math.sin(x / 50));
    for (const points of [...eras.flatMap(({ at }) => [at - 1, at]), end]) {
      const { stage, fronts } = campaign(eras, end, points);
      const tracks = routes(stage, fronts.map((x) => (x * width) / 960), width, road);
      const { ridge, gorge, woods } = tracks;
      assert.ok(along(ridge, 1).y - along(ridge, 0).y >= 25);
      assert.ok(along(ridge, 0).left);
      assert.ok(ridge.distance.some((d) => !along(ridge, d / ridge.length).left));
      const exit = along(gorge, 1);
      assert.equal(exit.y, road(exit.x));
      assert.ok(along(ridge, 1).y < exit.y && exit.y < along(woods, 1).y);
      for (const track of Object.values(tracks)) {
        for (const [i, [x, y]] of track.points.entries()) {
          const p = along(track, track.distance[i] / track.length);
          assert.ok(Math.hypot(p.x - x, p.y - y) < 1e-6);
          assert.ok(x >= 0 && x < width && y >= 0 && y < 84);
        }
      }
    }
  }
});

test("평시에도 마왕군이 우세하고 완료 시 반격한 뒤 확보한 경계에서 다시 수비한다", () => {
  for (let tick = 0; tick < 600; tick++)
    for (let i = 0; i < 3; i++) {
      const idle = clash(tick / 10, i, 0, 60);
      const busy = clash(tick / 10, i, 3, 60);
      const victory = clash(tick / 10, i, 3, 2);
      assert.ok(idle.line < 0 && busy.line < idle.line);
      assert.ok(victory.line > 0);
      assert.deepEqual(clash(tick / 10, i, 3, 6), busy);
    }
});

test("반격 중에 다른 세션이 끝나도 전선이 튀지 않고, 끝난 뒤 한 번만 더 반격한다", () => {
  for (const second of [125, 1000, 2000, 3500, 4250, 4875]) {
    const rally = new Rally();
    const starts = [];
    let before;
    for (let now = 10_000; now < 26_000; now += 125) {
      if (now === 10_000 || now === 10_000 + second) rally.call(now);
      rally.update(now);
      if (rally.start !== starts.at(-1)) starts.push(rally.start);
      const lines = [0, 1, 2].map((lane) => clash(1, lane, 3, (now - rally.start) / 1000).line);
      if (before) lines.forEach((line, i) => assert.ok(Math.abs(line - before[i]) < 8, `${second}ms: ${before[i]} → ${line}`));
      before = lines;
    }
    // 거의 함께 온 신호는 같은 턴으로 본다.
    assert.deepEqual(starts, second < 900 ? [10_000] : [10_000, 15_000]);
  }
});

test("시위를 당겨 발사한 뒤 명중한 순간에만 피격하며 방어하면 덜 밀린다", () => {
  assert.ok(motion(-0.6, false, true).windup);
  const flight = motion(-0.2, false, true);
  assert.ok(flight.flight > 0 && flight.flight < 1);
  assert.equal(flight.impact, false);
  assert.equal(flight.recoil, 0);
  const hit = motion(0, false, true);
  assert.equal(hit.flight, null);
  assert.ok(hit.impact && hit.hurt);
  assert.equal(motion(0, false, false).step, 1);
  const guard = motion(0.21, true, false);
  assert.ok(guard.brace && !guard.hurt);
  assert.ok(guard.recoil > 0 && guard.recoil < motion(0.21, false, false).recoil);
  const rest = motion(0.9, false, false);
  assert.equal(rest.step + rest.recoil, 0);
  assert.equal(rest.impact, false);
});

test("전선별 반격과 공방 시점은 다르고, 한 합 도중에는 공격자가 바뀌지 않는다", () => {
  const wave = [0, 1, 2].map((lane) => clash(1, lane, 2, 0.8).counter);
  assert.ok(wave[1] > wave[0] && wave[0] > wave[2]);
  for (const dt of [0.125, 0.25]) {
    const duels = [0, 1, 2, 3].map((id) => new Duel(id));
    const first = [];
    for (const duel of duels) {
      const hits = new Set();
      for (let tick = 0; tick < 30 / dt; tick++) {
        const { age, ally } = duel;
        duel.update(dt, false, false);
        if (duel.age >= age) assert.equal(ally, duel.ally);
        if (age < 0 && duel.age >= 0) {
          if (!hits.size) first.push(tick);
          hits.add(duel.ally);
          assert.ok(motion(duel.age, duel.blocked, false).impact);
        }
      }
      assert.equal(hits.size, 2);
      for (let tick = 0; tick < 3 / dt; tick++) duel.update(dt, true, false);
      assert.ok(duel.ally && !duel.blocked);
    }
    assert.equal(new Set(first).size, duels.length);
  }
});

test("수비대는 일의 종류에 맞춰 지원하며 대기와 오류는 가산하지 않는다", () => {
  for (const [spot, order] of Object.entries({ read: "grove", edit: "road", run: "pass", web: "supply" })) {
    const work = { doing: "work", spot };
    const active = orders([work]);
    assert.ok(active.pressure && active[order]);
    assert.equal(Object.values(active).filter(Boolean).length, 2);
    assert.equal(
      orders([{ ...work, away: true }, { ...work, error: true }, ...["idle", "wait", "think"].map((doing) => ({ doing, spot }))])
        .pressure,
      0,
    );
  }
  assert.ok(Object.values(orders(["read", "edit", "run", "web"].map((spot) => ({ doing: "work", spot })))).every(Boolean));
});

test("건물과 밤 조명, 전투 동작, 닥스 복장이 도트 시트 안에 있다", () => {
  function checkSheet(name) {
    const png = readFileSync(new URL("../public/themes/fantasy/" + name + ".png", import.meta.url));
    return ([x, y, w, h]) =>
      assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= png.readUInt32BE(16) && y + h <= png.readUInt32BE(20));
  }
  const town = checkSheet("town"),
    sprite = checkSheet("sprites");
  for (const { src, w, h, lit } of Object.values(art.buildings)) town([...src, w, lit ? 2 * h : h]);
  for (const [, boxes] of Object.values(art.sprites)) boxes.forEach(sprite);
  assert.equal(art.sprites["grain-cart"][1].length, 2);
  assert.equal(art.sprites["grain-sack"][1].length, 1);
  for (const name of ["standard", "raider"]) assert.equal(art.sprites[name][1].length, 4);
  for (const name of ["guard", "archer", "axe", "mage", "goblin", "orc", "skeleton", "demon"])
    assert.equal(art.sprites[name][1].length, 6);
  assert.equal(art.sprites.knight[1].length, 7);
  for (const name of [...bosses, "island", "griffin", "wyrm", "axe", "archer", "guard", "mage", "cannon", "knight"])
    assert.ok(art.sprites[name]);
  for (const coat of ["cream", "black"])
    for (const hat of ["mage", "horn", "helm", "wing"]) {
      assert.equal(art.sprites[`dog/${coat}/${hat}`][1].length, 11);
    }
  for (const era of eras) for (let i = 0; i < 7; i++) assert.ok(art.sprites[`man/${era.id}/${i}`]);
});

test("숲에서 여울까지 영토가 이어지고 두 교전 지점은 한 턴도 뒤로 튀지 않는다", () => {
  for (const width of [920, 960, 1440, 2560]) {
    let previous = [0, 0];
    for (let p = 0; p <= end; p++) {
      const forest = (campaign(eras, end, p).fronts[2] * width) / 960;
      assert.equal(lowlandFront(forest, width, 77), forest);
      const lanes = lowlandLanes(forest, width);
      lanes.forEach(({ center, foot }, i) => {
        const y = foot(center);
        assert.ok(center >= previous[i] && center < width);
        assert.ok(Math.abs(lowlandFront(forest, width, y) - center) < (1.2 * width) / 960);
        assert.ok(i === 0 ? y > 84 && y < 126 : y > 126 && y < 168);
        previous[i] = center;
      });
    }
  }
});

test("가까운 두 전장도 평시 공세와 반격에 참여하고 각자 공방을 이어간다", () => {
  for (const lane of [3, 4]) {
    const duel = new Duel(lane + 1);
    let hits = 0;
    for (let tick = 0; tick < 360; tick++) {
      const t = tick / 30;
      const normal = clash(t, lane, 0, 60);
      assert.ok(normal.line < 0);
      assert.ok(clash(t, lane, 3, 60).line < normal.line);
      assert.equal(clash(t, lane, 0, 2.5).line, 18);
      duel.update(1 / 30, false, false);
      if (motion(duel.age, duel.blocked, false).impact) hits++;
    }
    assert.ok(hits > 0);
  }
});

test("닥스는 펼쳐진 길에 나뉘어 서고 여울과 전선 앞에서 멈춘다", () => {
  for (const width of [920, 960, 1440]) {
    for (const points of [0, 60, 800, 1950, end - 1]) {
      const forest = campaign(eras, end, points).fronts[2] * width / 960;
      const lanes = lowlandLanes(forest, width);
      const crossing = Math.round(601 * width / 960);
      const road = (height, index, count) => dogRoad(lanes, height, crossing, index, count);
      assert.equal(road(84, 0, 1), undefined);
      assert.equal(road(125, 1, 2), undefined);
      assert.equal(road(167, 0, 1).foot, lanes[0].foot);
      for (const [height, deepest] of [[126, 0], [168, 1]]) {
        assert.equal(road(height, 0, 2), undefined);
        const solo = road(height, 0, 1);
        assert.equal(solo.foot, lanes[deepest].foot);
        assert.equal(road(height, 1, 2).foot, solo.foot);
        assert.ok(solo.right >= 20 && solo.right <= Math.min(crossing - 45, lanes[deepest].center - 58));
        for (let x = 0; x < solo.right; x++) assert.ok(solo.foot(x) > height - 42 && solo.foot(x) <= height - 4);
      }
      assert.equal(road(168, 2, 3).foot, lanes[0].foot);
      assert.equal(road(168, 3, 4), undefined);
    }
  }
});

test("아래 두 길은 서로 다른 높이에서 고지를 돌고, 경사에서도 병력이 한 걸음씩 움직인다", () => {
  for (const width of [920, 960, 1440, 2560]) {
    const [upper, lower] = lowlandLanes(width / 2, width);
    const heights = [upper, lower].map(({ foot }) => Array.from({ length: width }, (_, x) => foot(x)));
    for (const road of heights) {
      assert.ok(Math.max(...road) - Math.min(...road) >= 25);
      assert.ok(road.every((y, x) => x === 0 || Math.abs(road[x - 1] - y) <= 1));
    }
    const separation = heights[1].map((y, x) => y - heights[0][x]);
    assert.ok(Math.min(...separation) >= 20);
    assert.ok(Math.max(...separation) - Math.min(...separation) >= 25);
  }
});
