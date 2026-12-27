/** 원근이 있는 전장. 지형과 이동이 같은 길을 쓰며 마지막 구간은 현재 교전 지점으로 이어진다. */
export type Point = [number, number];
export type Route = { points: Point[]; distance: number[]; length: number };

export function route(points: Point[]): Route {
  const distance = [0];
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1];
    distance.push(distance[i - 1] + Math.hypot(points[i][0] - x, (points[i][1] - y) * 1.45));
  }
  return { points, distance, length: distance[distance.length - 1] };
}

export function along(path: Route, t: number) {
  const { points, distance, length } = path;
  const at = Math.max(0, Math.min(t, 1)) * length;
  let i = 1;
  while (i < distance.length - 1 && distance[i] < at) i++;
  const a = points[i - 1],
    b = points[i];
  const f = (at - distance[i - 1]) / Math.max(0.001, distance[i] - distance[i - 1]);
  return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, left: b[0] < a[0] };
}

/** 능선과 협곡 입구는 시대마다 고정하고 매복 지점은 전선과 함께 옮긴다. */
export function routes(stage: number, fronts: number[], width: number, road: (x: number) => number) {
  const scale = width / 960;
  const [pass, center, forest] = fronts;
  const crest = Math.round([351, 492, 566, 718, 786][stage] * scale);
  const mouth = Math.round([282, 457, 546, 665, 736][stage] * scale);
  const rise = 14;
  const ridge = route([
    [crest, rise],
    [crest - 36, rise + 4],
    [crest - 44, rise + 8],
    [crest - 13, rise + 13],
    [crest - 20, rise + 17],
    [crest - 52, rise + 21],
    [Math.min(crest - 55, pass + 6), 39],
    [pass - 12, 43],
  ]);
  const gorge = route([
    [mouth, 24],
    [mouth - 13, 30],
    [mouth - 18, 36],
    [mouth - 9, 43],
    [mouth + 2, 47],
    [mouth - 6, 52],
    [center + 13, road(center + 13)],
    [center - 12, road(center - 12)],
  ]);
  // 강을 건너는 동안에는 왼쪽 물가의 숲을 출발점으로 삼는다.
  const cover = Math.min(forest - 87, 601 * scale - 62);
  const woods = route([
    [cover, 63],
    [cover + 8, 58],
    [cover + 22, 61],
    [cover + 31, 71],
    [forest - 37, 76],
    [forest - 18, 77],
  ]);
  // 화산 기슭의 야영지에서 협곡으로 도착하는 후속 부대.
  const east = Math.round(751 * scale);
  const march: Point[] = [
    [east + 17, 27],
    [east - 17, 35],
    [east - 30, 42],
    [east - 15, 49],
    [east - 19, 55],
    [east - 24, road(east - 24)],
  ];
  const entry = Math.max(center + 55, mouth + 15);
  if (stage < 4) {
    for (let x = east - 30; x > entry; x -= 5) march.push([x, road(x)]);
    march.push([entry, road(entry)]);
  }
  return { ridge, gorge, woods, reserves: route(march) };
}
