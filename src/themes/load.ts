/** 고를 수 있는 테마. 이름과 시대는 `themes.json`에, 그림과 움직임은 폴더마다 있다. */
import type { Look, Theme } from "../theme";
import list from "../themes.json";

const looks: Record<string, () => Promise<Look>> = {
  europe: async () => (await import("./europe")).look(),
  fantasy: async () => (await import("./fantasy")).look(),
};

/** 모르는 이름이면 첫 번째 테마다. */
export const known = (id: string) => (list.find((t) => t.id === id) ?? list[0]).id;

const loaded = new Map<string, Promise<Theme>>();
/** 테마를 읽는다. 그림은 처음 입을 때 한 번만 읽는다. */
export function load(id: string) {
  const { eras, end } = list.find((t) => t.id === id)!;
  if (!loaded.has(id)) loaded.set(id, looks[id]().then((look) => ({ ...look, id, end, eras })));
  return loaded.get(id)!;
}
