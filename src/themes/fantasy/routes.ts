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

/** 한 왕복. 양 끝에서만 짐을 옮기며 소수 부분은 들어 올리는 자루 한 개다. */
export function grainTrip(time: number) {
  const stop = 2.4, travel = 12;
  const leg = stop + travel;
  const phase = time % (2 * leg);
  const returning = phase >= leg;
  const t = returning ? phase - leg : phase;
  const moving = t >= stop;
  const distance = Math.max(0, (t - stop) / travel);
  const handled = Math.min(3, (t / stop) * 3);
  return {
    progress: returning ? 1 - distance : distance,
    sacks: returning ? 3 - handled : handled,
    returning,
    moving,
  };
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

/** 숲 전선이 구릉을 돌아 강가까지 이어진다. 별도 점수 없이 같은 영토를 따라간다. */
export function lowlandFront(forest: number, width: number, y: number) {
  const t = Math.max(0, y - 77);
  return forest + (width / 960) * (31 * Math.sin(t / 17) - 0.12 * t);
}

// 성벽을 따라 비탈을 내려가고 강을 건넌 뒤 다시 고지로 오른다.
const slopes: Point[][] = [
  [
    [0, 114],
    [68, 119],
    [140, 96],
    [199, 101],
    [255, 119],
    [327, 122],
    [402, 100],
    [451, 94],
    [531, 121],
    [604, 99],
    [660, 107],
    [720, 121],
    [812, 95],
    [903, 117],
    [960, 101],
  ],
  [
    [0, 143],
    [84, 160],
    [156, 140],
    [217, 144],
    [282, 163],
    [347, 149],
    [412, 135],
    [501, 162],
    [562, 143],
    [613, 156],
    [676, 162],
    [742, 142],
    [821, 164],
    [917, 139],
    [960, 153],
  ],
];

/** 보급로, 징검돌, 병력의 발이 같은 지형을 따른다. u는 960도트 시안의 가로 좌표. */
export function lowlandY(u: number, lower: boolean) {
  const path = slopes[Number(lower)];
  let i = 1;
  while (i < path.length - 1 && u > path[i][0]) i++;
  const [x, y] = path[i - 1],
    [end, level] = path[i];
  const t = Math.max(0, Math.min(1, (u - x) / (end - x)));
  return y + (level - y) * t * (1 + 0.55 * (1 - t) * (2 * t - 1));
}

export function lowlandLanes(forest: number, width: number) {
  return [false, true].map((lower) => {
    const line = (x: number) => lowlandY((x * 960) / width, lower);
    // 급경사에서도 전선과 길의 교점이 흔들리지 않도록 경계 양편에서 좁힌다.
    let left = forest - width / 16,
      right = forest + width / 16;
    for (let i = 0; i < 18; i++) {
      const x = (left + right) / 2;
      if (x < lowlandFront(forest, width, line(x))) left = x;
      else right = x;
    }
    return { center: (left + right) / 2, foot: (x: number) => Math.round(line(x)) };
  });
}

/** 두 마리면 맨 위와 맨 아래, 세 마리부터는 가운데 골목까지 쓴다. */
export function dogRoad(lanes: ReturnType<typeof lowlandLanes>, height: number, crossing: number, index: number, count: number) {
  const floors = height >= 168 ? 3 : height >= 126 ? 2 : 1;
  const slot = count === 1 ? 1 : index % floors;
  if (floors === 1 || slot === 0) return;
  const lane = lanes[floors - slot - 1];
  const right = Math.floor(Math.min(lane.center - 58, crossing - 45));
  if (right >= 20) return { foot: lane.foot, right };
}
