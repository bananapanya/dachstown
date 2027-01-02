import type { Piece } from "./art";

export type Meteor = { x: number; y: number; delay: number; flight: number; radius: number; drift: number; building?: Piece };
export const IMPACT_RUIN = 0.6;

/** 첫 충돌 이후의 진행을 지형 스냅샷에 담는다. 초당 최대 다섯 번 땅을 다시 그린다. */
export function impactRuin(seconds: number, speed: number, width: number) {
  const distance = speed * Math.floor(seconds * 5) / 5;
  return IMPACT_RUIN + (1 - IMPACT_RUIN) * Math.min(1, distance / Math.max(1, width));
}

/** 어느 한 충격파라도 건물의 중앙에 닿으면 무너진다. 반 도트는 홀수 너비 건물의 반올림 오차다. */
export function reachedByWave(sites: readonly Meteor[], ruin: number, width: number, speed: number, x: number) {
  if (ruin < IMPACT_RUIN) return false;
  const distance = (ruin - IMPACT_RUIN) * width / (1 - IMPACT_RUIN);
  return sites.some(site => Math.abs(x - site.x) + site.delay * speed <= distance + 0.5);
}
