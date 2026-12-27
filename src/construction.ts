import type { Piece } from "./art";
import { theme, type Theme } from "./theme";

// 시대 첫날에는 전 시대의 거리가 남고, 새 대지는 준공보다 앞서 비운다.
// 무엇을 언제 얼마나 오래 짓는지는 테마가 정한다.
const schedules = new WeakMap<Theme, Map<Piece, { start: number; end: number }>>();
function schedule() {
  const made = new Map<Piece, { start: number; end: number }>();
  for (const { id, at } of theme.eras)
    for (const p of theme.art.eras[id].pieces) {
      const end = p.at === at ? at + theme.works.delay(id, p) : p.at;
      made.set(p, { start: Math.max(at, end - theme.works.span(id, p)), end });
    }
  schedules.set(theme, made);
  return made;
}

export function progress(piece: Piece, points: number) {
  const { start, end } = (schedules.get(theme) ?? schedule()).get(piece)!;
  if (points >= end) return 1;
  if (points < start) return -1;
  return (points - start) / (end - start);
}

export function previousDistrict(era: string, points: number, path: string) {
  const { eras, art, works } = theme;
  const index = eras.findIndex((e) => e.id === era);
  if (index < 1) return [];
  const start = eras[index].at;
  const duration = works.linger[era];
  if (points >= start + duration) return [];
  const current = art.eras[era].pieces.filter((p) => (!p.path || p.path === path) && progress(p, points) >= 0);
  return art.eras[eras[index - 1].id].pieces.filter((p) => {
    if (p.back || p.until || p.path || p.name === "bell" || p.name === "wall" || !works.stays(p)) return false;
    const replacement = art.eras[era].pieces.some((q) => q.name === p.name || Math.abs(p.x + p.w / 2 - q.x - q.w / 2) < (p.w + q.w) * 0.35);
    if (!replacement && points - start > duration * (0.3 + (p.x % 11) / 18)) return false;
    return !current.some((q) => q.name === p.name || (!q.back && q.name !== "wall" && q.x < p.x + p.w - 2 && p.x < q.x + q.w - 2));
  });
}
