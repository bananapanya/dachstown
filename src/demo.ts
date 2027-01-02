/**
 * 브라우저에서 마을만 볼 때 쓰는 가짜 상태. `npm run dev`로 열고 주소에 적는다.
 * 예: `/?points=200&time=night&dogs=work:read,wait,idle&disaster=4&damage=3`
 * `lang=en`은 영어, `doom=20`은 세상이 끝나기 시작해 20초가 지난 모습, `path=run`은 갈림길이다.
 * `theme=europe`은 테마다.
 * 콘솔에서 `demo({ points: 201 })`로 바꿀 수 있다. 배포본에는 들어가지 않는다.
 */
import type { Notice, Path, Place, Session, View } from "./state";
import { speak, t } from "./tongue";

/** Stand-in for the two native history commands in the browser preview. */
export function monitorPreview(detail: string, view: View) {
  const at = Date.now();
  if (detail === "pc_samples") {
    const pc = view.pc;
    if (!pc) return [];
    return Array.from({length:120}, (_, i) => [at - (119-i)*5000, ...pc.now.map((v,j) =>
      v === null ? null : Math.max(0, Math.min(j < 3 ? 100 : Infinity, Math.round(v*(1 + .2*Math.sin((119-i)/(5+j)))))))]);
  }
  return view.dogs.flatMap(d => {
    const session = {session:d.id, name:d.name || d.project || (d.codex ? "Codex" : "Claude Code")};
    const events = (d.notices ?? []).filter(n => n.kind === "done").map(n => ({...session, kind:"done", at:n.at}));
    if (d.doing === "wait" || d.error) events.push({...session, kind:d.doing === "wait" ? "wait" : "error", at:d.since ?? at});
    return events;
  }).sort((a,b) => b.at-a.at);
}

export function start(receive: (view: View) => void) {
  const query = new URLSearchParams(location.search);
  const number = (name: string, or = 0) => Number(query.get(name) ?? or);
  const points = number("points", 40);
  const level = number("disaster");
  const dogs = (query.get("dogs") ?? "work:edit,work:run,think").split(",").filter(Boolean);
  const kind = query.get("scene") === "hurricane" ? "hurricane" : "fire";
  const english = !(query.get("lang") ?? navigator.language).startsWith("ko");
  speak(english);
  let view: View = {
    visible: true,
    english,
    dot: number("dot", Math.round(2 * devicePixelRatio)),
    points,
    built: points,
    damage: number("damage"),
    path: (query.get("path") ?? "read") as Path,
    past: number("past"),
    doom: query.has("doom") ? Date.now() - number("doom") * 1000 : null,
    dogs: dogs.map((text, i): Session => {
      const [doing, spot] = text.split(":");
      return {
        id: (i * 7 + 16).toString(16),
        codex: query.has("agent") ? query.get("agent") === "codex" : i % 2 === 1,
        doing: doing as Session["doing"],
        spot: (spot as Place) ?? null,
        error: query.has("error") && i === 0,
        since: Date.now() - [200_000, 45_000, 9_000_000][i % 3],
        pups: i === 0 ? number("pups", 2) : 0,
        project: ["dachstown", "bananapanya.com", "dachsrun"][i % 3],
        name: [t("알림 및 단축키 기능", "Alerts and shortcuts"), t("소개 페이지 문구 다듬기", "Polish the landing page"), null][i % 3],
        opens: i % 2 === 0,
      };
    }),
    event: level ? { kind, id: 1, level, phase: "active" } : null,
    pc: {
      cpu: number("cpu", 1),
      memory: number("memory", 1),
      gpu: number("gpu", 1),
      down: number("down", 1),
      up: number("up", 1),
      now: [23, 67, 41, 12, 3],
    },
    options: {
      phase: query.get("phase") ? number("phase") : undefined,
      tour: query.get("scene") === "tour",
      mode: query.get("mode") ?? "bottom",
      depth: query.get("depth") ?? "small",
      transparency: query.get("transparency") ?? "off",
      size: query.get("size") ?? "small",
      theme: query.get("theme") ?? "europe",
      era: query.get("era") ?? "auto",
      time: query.get("time") ?? "day",
      weather: query.get("weather") ?? "clear",
      pc: true,
      board: !query.has("noboard"),
    },
  };
  document.body.style.background = query.get("time") === "night" ? "#1e2230" : "#fbfbfd";
  Object.assign(window, {
    landscape: (size: string, depth: string) => {
      view = { ...view, options: { ...view.options, size, depth } };
      receive(view);
    },
    demo: (change: Partial<View>) => {
      view = { ...view, ...change };
      receive(view);
    },
  });
  receive(view);
  if (view.doom !== null) {
    // 배포 앱에서는 town.rs의 turn_age가 같은 시점에 새 문명을 시작한다.
    const began = view.doom;
    setTimeout(
      () => {
        if (view.doom !== began) return;
        view = {
          ...view,
          points: 0,
          built: 0,
          damage: 0,
          past: view.past + 1,
          doom: null,
          event: null,
          path: "read",
          options: { ...view.options, era: "auto" },
        };
        receive(view);
      },
      Math.max(0, began + 58_000 - Date.now()),
    );
    return;
  }
  const scene = query.get("scene");
  if (view.dogs.length && (scene === "party" || scene === "done" || scene === "commit" || scene === "push")) {
    const events: Notice["kind"][] = scene === "party" ? ["done", "commit", "push"] : [scene];
    events.forEach((kind, i) =>
      setTimeout(
        () => {
          const dogs = view.dogs.map((dog, j): Session =>
            j !== i % view.dogs.length
              ? dog
              : {
                  ...dog,
                  doing: kind === "done" ? "idle" : "work",
                  spot: kind === "done" ? null : "run",
                  error: false,
                  notices: [{ kind, at: Date.now(), key: String(i) }],
                },
          );
          view = { ...view, dogs };
          receive(view);
        },
        600 + i * 4600,
      ),
    );
  }
  if (query.get("scene") === "fire" || query.get("scene") === "hurricane") {
    const stage = (ms: number, change: Partial<View>) =>
      setTimeout(() => {
        view = { ...view, ...change };
        receive(view);
      }, ms);
    stage(500, { event: { kind, id: 2, level: 5, phase: "active" }, damage: 6 });
    stage(16200, { event: { kind, id: 2, level: 5, phase: "resolved" }, damage: 0 });
    stage(26500, { event: null });
  }
  if (query.get("scene") === "growth") {
    const end = number("end", points + 20);
    const timer = setInterval(() => {
      const built = Math.min(end, view.built + Math.max(1, Math.ceil((end - points) / 80)));
      view = { ...view, built, points: built };
      receive(view);
      if (built >= end) clearInterval(timer);
    }, 380);
  }
}
