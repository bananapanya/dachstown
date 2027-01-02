import type { Paint } from "../../theme";

// 부두 창고 왼편의 작업터. 각 도구의 움직임은 하역 시계와 함께 쉰다.
export const bench = { x: -55, width: 24, height: 19 };

export function workshop(rect: Paint, floor: number, tier: number, seconds: number, night: boolean) {
  const [ink, wood, oak, linen, steel, silver, brass, teal, glow] = night
    ? ["#292639", "#633b3d", "#a47356", "#d8c49e", "#495268", "#abbfca", "#deaa5b", "#356e79", "#93eee2"]
    : ["#30273a", "#794632", "#c18551", "#ffdfac", "#526176", "#cedbda", "#edaa46", "#317b80", "#a1f9df"];
  const r: Paint = (x, y, w, h, color) => rect(bench.x + x, floor - bench.height + y, w, h, color);
  const beat = Math.floor(seconds * 4) % 8;
  const stroke = [0, 1, 2, 3, 3, 2, 1, 0][beat];
  r(1, 17, 22, 2, "#24213866");
  if (tier === 0) {
    // 가죽을 펴 놓은 틀 옆에서 돌날을 떼어 낸다.
    for (const x of [14, 21]) r(x, 3, 1, 14, wood);
    r(13, 3, 10, 2, oak);
    r(15, 5, 6, 7, wood);
    r(16, 6, 4, 7, oak);
    r(14, 5, 2, 2, linen);
    r(20, 5, 2, 2, linen);
    r(2, 13, 8, 4, steel);
    r(3, 12, 6, 2, silver);
    r(6, 7 + stroke, 2, 4, oak);
    r(5, 6 + stroke, 4, 3, ink);
    r(5, 6 + stroke, 3, 1, silver);
    if (beat === 4 || beat === 5) r(10 + beat - 4, 12 + beat - 4, 2, 1, linen);
    return;
  }
  // 목공 작업대에서 주철 받침과 강철 조립대로 이어진다.
  const metal = tier >= 4;
  for (const x of [2, 19]) r(x, 14, 3, 4, metal ? steel : wood);
  r(1, 13, 22, 3, ink);
  r(1, 13, 22, 1, metal ? silver : oak);
  switch (tier) {
    case 1: {
      // 손잡이가 회전하며 위짝 맷돌의 홈도 따라 움직인다.
      r(2, 9, 14, 4, steel);
      r(1, 8, 16, 3, silver);
      r(3, 7, 12, 2, steel);
      r(3 + stroke * 3, 4, 2, 4, wood);
      r(3 + stroke * 3, 8, 2, 1, linen);
      r(18, 9, 4, 4, oak);
      for (const x of [17, 20, 22]) {
        r(x, 5, 1, 5, brass);
        r(x - 1, 5, 3, 2, linen);
      }
      break;
    }
    case 2: {
      for (const x of [3, 19]) r(x, 1, 2, 13, wood);
      r(2, 1, 20, 2, oak);
      for (let x = 5; x < 19; x += 2) r(x, 3, 1, 9, linen);
      r(5, 9, 14, 4, "#a74759");
      r(5, 10, 14, 1, brass);
      r(5, 6 + (beat % 2), 14, 1, wood);
      r(5 + stroke * 3, 7, 5, 2, teal);
      break;
    }
    case 3: {
      for (const x of [3, 19]) r(x, 2, 3, 12, wood);
      r(2, 2, 21, 3, oak);
      r(11, 1, 3, 8, wood);
      r(8 + stroke, 1, 9 - stroke, 1, steel);
      r(11, 5, 3, 2 + stroke, silver);
      r(6, 7 + stroke, 12, 2, ink);
      r(6, 12, 12, 1, linen);
      r(8, 11, 5, 1, steel);
      break;
    }
    case 4: {
      r(1, 6, 7, 7, wood);
      r(2, 4, 5, 3, steel);
      r(3, 1, 3, 4, ink);
      r(2, 1, 5, 1, brass);
      for (const x of [9, 15]) {
        r(x, 6, 5, 7, ink);
        r(x - 1, 7, 7, 5, steel);
        r(x + (beat % 4), 7, 1, 3, silver);
        r(x + 2, 9, 2, 2, brass);
      }
      r(15, 11, 5 + stroke, 1, "#f8a054");
      break;
    }
    case 5: {
      r(2, 2, 3, 11, steel);
      r(2, 2, 18, 3, silver);
      const head = 6 + stroke * 3;
      r(head, 4, 4, 3, teal);
      r(head + 1, 7, 2, beat === 0 || beat === 4 ? 4 : 2, steel);
      r(6, 11, 15, 2, teal);
      for (let x = 7; x <= 19; x += 4) r(x, 11, 2, 1, brass);
      r(3, 5, 1, 2, glow);
      break;
    }
    case 6: {
      r(3, 4, 2, 9, steel);
      r(19, 4, 2, 9, steel);
      for (const x of [4, 16]) {
        r(x, 3, 4, 2, silver);
        r(x, 12, 4, 1, glow);
      }
      // 셀을 두 극 사이에 띄운 채 충전 띠를 아래에서 위로 올린다.
      const bob = stroke >> 1;
      r(10, 3 + bob, 4, 1, silver);
      r(9, 4 + bob, 6, 6, ink);
      r(10, 4 + bob, 4, 5, teal);
      r(10, 8 + bob - stroke, 4, 1, glow);
      r(7, 13, 10, 1, teal);
      break;
    }
  }
}
