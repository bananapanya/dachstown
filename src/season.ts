/** 지금 계절. 시연과 미리보기는 고른 계절을 쓴다. */
const query = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
export const localSeason =
  query?.get("season") ||
  ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][
    new Date().getMonth()
  ];
export let season = localSeason;
export function setSeason(value?: string) {
  season = value ?? localSeason;
}
