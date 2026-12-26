/**
 * 브라우저에서 마을만 볼 때 쓰는 가짜 상태. `npm run dev`로 열고 주소에 적는다.
 * 예: `/?points=200&time=night&dogs=work:read,wait,idle&battle=4&damage=3`
 * `doom=20`은 세상이 끝나기 시작해 20초가 지난 모습, `path=run`은 갈림길이다.
 * 콘솔에서 `demo({ points: 201 })`로 바꿀 수 있다. 배포본에는 들어가지 않는다.
 */
import type { Path, Place, Session, View } from "./state";

export function start(receive: (view: View) => void) {
  const query = new URLSearchParams(location.search);
  const number = (name: string, or = 0) => Number(query.get(name) ?? or);
  const points = number("points", 40);
  const level = number("battle");
  const dogs = (query.get("dogs") ?? "work:edit,work:run,think").split(",").filter(Boolean);
  let view: View = {
    visible: true,
    dot: number("dot", Math.round(2 * devicePixelRatio)),
    points,
    built: points,
    damage: number("damage"),
    trophies: number("trophies"),
    path: (query.get("path") ?? "read") as Path,
    past: number("past"),
    doom: query.has("doom") ? Date.now() - number("doom") * 1000 : null,
    dogs: dogs.map((text, i): Session => {
      const [doing, spot] = text.split(":");
      return { id: (i * 7 + 16).toString(16), codex: i % 2 === 1, doing: doing as Session["doing"], spot: (spot as Place) ?? null, error: query.has("error") && i === 0, pups: i === 0 ? number("pups", 2) : 0 };
    }),
    battle: level ? { id: 1, level, phase: "fight" } : null,
    pc: { cpu: number("cpu", 1), memory: number("memory", 1), gpu: number("gpu", 1), down: number("down", 1), up: number("up", 1), now: [23, 67, 41, 12, 3] },
    options: { era: query.get("era") ?? "auto", time: query.get("time") ?? "day", weather: query.get("weather") ?? "clear", pc: true, board: !query.has("noboard") },
  };
  document.body.style.background = query.get("time") === "night" ? "#1e2230" : "#fbfbfd";
  Object.assign(window, {
    demo: (change: Partial<View>) => {
      view = { ...view, ...change };
      receive(view);
    },
  });
  receive(view);
}
