/** 기록 창. 날짜별로 한 일과 토큰, 사용 한도, 지나온 문명을 보여 준다. */
import { ceiling, fresh, recent, streak, type Civ, type Day, type Limits, type Report } from "./diary";
import type { Path } from "./state";
import { speak, t } from "./tongue";

const HEIGHT = 170;
/** 눈금 글자와 날짜가 들어갈 자리. */
const [LEFT, TOP, BOTTOM] = [46, 8, 22];

const root = document.getElementById("records")!;
let report: Report | null = null;
let span: 7 | 30 = 7;
let table = false;
/** 말풍선이 떠 있어 미룬 새 기록이 있다. */
let late = false;

type Child = Node | string | null;
/** Tauri가 붙이는 보안 정책은 `style` 속성을 막는다. 스크립트로 넣은 스타일은 막지 않는다. */
function dress(node: HTMLElement | SVGElement, attributes: Record<string, string | number>) {
  for (const [key, value] of Object.entries(attributes)) {
    if (key === "style") node.style.cssText = String(value);
    else node.setAttribute(key, String(value));
  }
}
function el(name: string, attributes: Record<string, string> = {}, ...children: Child[]): HTMLElement {
  const node = document.createElement(name);
  dress(node, attributes);
  node.append(...children.filter((c) => c !== null));
  return node;
}
function shape(name: string, attributes: Record<string, string | number>, text?: string): SVGElement {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  dress(node, attributes);
  if (text !== undefined) node.textContent = text;
  return node;
}

const locale = () => t("ko", "en");
const full = (n: number) => n.toLocaleString(locale());
const short = (n: number) =>
  n < 10_000 ? full(n) : new Intl.NumberFormat(locale(), { notation: "compact", maximumFractionDigits: n < 1e7 ? 1 : 0 }).format(n);
const noon = (day: string) => new Date(`${day}T12:00:00`);
const named = (day: string) => noon(day).toLocaleDateString(locale(), { month: "short", day: "numeric", weekday: "short" });
const date = (at: number) => new Date(at).toLocaleDateString(locale(), { year: "numeric", month: "short", day: "numeric" });

type Row = { name: string; value: number; color?: string };
type Part = { value: number; color: string };

/** 위쪽 두 모서리만 둥근 기둥. */
function column(x: number, y: number, w: number, h: number, round: boolean, color: string) {
  const r = round ? Math.min(4, w / 2, h) : 0;
  const d = `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  return shape("path", { d, style: `fill:var(${color})` });
}

/** 하루에 기둥 하나. 기둥은 아래부터 쌓고, 날짜 칸 어디를 가리켜도 그날의 값이 나온다. */
function chart(label: string, days: [string, Day][], parts: (day: Day) => Part[], rows: (day: Day) => Row[]) {
  const plot = el("div", { class: "plot" });
  let drawn = 0;
  const draw = () => {
    const width = plot.clientWidth;
    if (width === drawn) return;
    drawn = width;
    const svg = shape("svg", { viewBox: `0 0 ${width} ${HEIGHT}`, height: HEIGHT, role: "group", "aria-label": label });
    const totals = days.map(([, day]) => parts(day).reduce((sum, p) => sum + p.value, 0));
    const top = ceiling(Math.max(...totals));
    const floor = HEIGHT - BOTTOM;
    const y = (value: number) => floor - (value / top) * (floor - TOP);
    for (const tick of [0, top / 2, top]) {
      const at = Math.round(y(tick)) + 0.5;
      svg.append(shape("line", { x1: LEFT, x2: width, y1: at, y2: at, style: `stroke:var(${tick ? "--grid" : "--axis"})` }));
      svg.append(shape("text", { x: LEFT - 8, y: at + 4, "text-anchor": "end" }, short(tick)));
    }
    const slot = (width - LEFT) / days.length;
    const thick = Math.min(24, slot * 0.62);
    const every = Math.ceil(days.length / Math.max(1, Math.floor((width - LEFT) / 48)));
    days.forEach(([name, day], i) => {
      const x = LEFT + slot * i + (slot - thick) / 2;
      const stack = parts(day).filter((p) => p.value > 0);
      let foot = floor;
      stack.forEach((part, n) => {
        const h = Math.max(1, (part.value / top) * (floor - TOP));
        const gap = n ? 2 : 0;
        svg.append(column(x, foot - h, thick, Math.max(1, h - gap), n === stack.length - 1, part.color));
        foot -= h;
      });
      // 오늘 날짜는 언제나 적고, 거기서부터 거꾸로 띄엄띄엄 적는다.
      if ((days.length - 1 - i) % every === 0) {
        const [, month, date] = name.split("-").map(Number);
        svg.append(shape("text", { x: x + thick / 2, y: HEIGHT - 6, "text-anchor": "middle" }, `${month}/${date}`));
      }
      const list = rows(day);
      const said = `${named(name)}. ${list.map((r) => `${r.name} ${full(r.value)}`).join(", ")}`;
      const hit = shape("rect", { class: "slot", x: LEFT + slot * i, y: TOP, width: slot, height: floor - TOP, tabindex: 0, role: "img", "aria-label": said });
      const open = () => {
        hide();
        const tip = el("div", { class: "tip" }, el("p", {}, named(name)));
        for (const row of list)
          tip.append(el("div", {}, row.color ? el("i", { style: `background:var(${row.color})` }) : null, el("b", {}, full(row.value)), ` ${row.name}`));
        plot.append(tip);
        const middle = LEFT + slot * (i + 0.5);
        const side = middle + 14 + tip.offsetWidth > width ? middle - 14 - tip.offsetWidth : middle + 14;
        tip.style.left = `${Math.max(0, side)}px`;
      };
      const hide = () => plot.querySelector(".tip")?.remove();
      const close = () => {
        hide();
        catchUp();
      };
      // 마우스로 누른 칸에 포커스가 남으면, 가리키지 않아도 말풍선이 다시 뜬다. 키보드로만 포커스를 옮긴다.
      hit.addEventListener("mousedown", (event) => event.preventDefault());
      hit.addEventListener("pointerenter", open);
      hit.addEventListener("focus", open);
      hit.addEventListener("pointerleave", close);
      hit.addEventListener("blur", close);
      svg.append(hit);
    });
    plot.replaceChildren(svg);
  };
  charts.set(plot, draw);
  resized.observe(plot);
  return plot;
}
const charts = new Map<Element, () => void>();
const resized = new ResizeObserver((all) => all.forEach((entry) => charts.get(entry.target)?.()));

function lines(head: string[], body: string[][], kind = "") {
  const row = (cell: string, texts: string[]) => el("tr", {}, ...texts.map((text) => el(cell, {}, text)));
  return el("div", { class: "scroll" }, el("table", { class: kind }, el("thead", {}, row("th", head)), el("tbody", {}, ...body.map((b) => row("td", b)))));
}

const places = () =>
  [
    ["read", t("읽기", "Read")],
    ["edit", t("편집", "Edit")],
    ["run", t("명령", "Run")],
    ["web", t("웹", "Web")],
    ["play", t("서브에이전트", "Subagents")],
    ["plaza", t("그 밖", "Other")],
  ] as const;

function turns(days: [string, Day][]) {
  const count = t("턴", "turns");
  const body = table
    ? lines(
        [t("날짜", "Day"), t("턴", "Turns"), ...places().map(([, name]) => name)],
        [...days].reverse().map(([name, day]) => [named(name), full(day.turns), ...places().map(([key]) => full(day.tools[key] ?? 0))]),
      )
    : chart(
        t("날짜별 끝낸 턴", "Finished turns by day"),
        days,
        (day) => [{ value: day.turns, color: "--turns" }],
        (day) => [
          { name: count, value: day.turns, color: "--turns" },
          ...places().flatMap(([key, name]) => (day.tools[key] ? [{ name, value: day.tools[key]! }] : [])),
        ],
      );
  return el(
    "section",
    {},
    el("h2", {}, t("끝낸 턴", "Finished turns")),
    el("p", { class: "note" }, t("도구를 쓴 턴만 셉니다. 마을의 점수와 같습니다.", "Only turns that used tools, the same as the town's points.")),
    body,
  );
}

function tokens(days: [string, Day][]) {
  const agents = [
    ["claude", "Claude Code", "--claude"],
    ["codex", "Codex", "--codex"],
  ] as const;
  const cached = t("캐시", "cached");
  const body = table
    ? lines(
        [t("날짜", "Day"), ...agents.flatMap(([, name]) => [t(`${name} 입력`, `${name} in`), t("출력", "out"), cached])],
        [...days].reverse().map(([name, day]) => [named(name), ...agents.flatMap(([key]) => [day[key].input, day[key].output, day[key].cached].map(short))]),
      )
    : chart(
        t("날짜별 토큰", "Tokens by day"),
        days,
        (day) => agents.map(([key, , color]) => ({ value: fresh(day[key]), color })),
        (day) =>
          agents.flatMap(([key, name, color]) => {
            const used = day[key];
            if (!fresh(used) && !used.cached) return [];
            return [
              { name: t(`${name} 입력`, `${name} in`), value: used.input, color },
              { name: t(`${name} 출력`, `${name} out`), value: used.output, color },
              { name: t(`${name} 캐시`, `${name} cached`), value: used.cached, color },
            ];
          }),
      );
  const legend = el("div", { class: "legend" }, ...agents.map(([, name, color]) => el("span", {}, el("i", { style: `background:var(${color})` }), name)));
  return el(
    "section",
    {},
    el("h2", {}, t("토큰", "Tokens")),
    el(
      "p",
      { class: "note" },
      t("입력과 출력의 합입니다. 캐시에서 다시 읽은 것은 빼고 따로 보여 줍니다.", "Input plus output. Cache reads are listed separately."),
    ),
    table ? null : legend,
    body,
  );
}

function ago(at: number) {
  const minutes = Math.max(0, Math.round((Date.now() - at) / 60_000));
  const format = new Intl.RelativeTimeFormat(locale(), { numeric: "auto" });
  if (minutes < 60) return minutes < 1 ? t("방금", "just now") : format.format(-minutes, "minute");
  return minutes < 48 * 60 ? format.format(-Math.round(minutes / 60), "hour") : format.format(-Math.round(minutes / 1440), "day");
}

function period(minutes: number) {
  if (minutes % 1440 === 0) return t(`${minutes / 1440}일`, `${minutes / 1440} days`);
  return minutes % 60 ? t(`${minutes}분`, `${minutes} min`) : t(`${minutes / 60}시간`, `${minutes / 60} hours`);
}

function limits(all: [string, Limits | null][]) {
  const rows = all.flatMap(([agent, limits]) =>
    (limits?.windows ?? []).flatMap((window) => {
      if (!window) return [];
      const checked = t(`${ago(limits!.at)} 확인`, `checked ${ago(limits!.at)}`);
      const over = window.resets <= Date.now();
      const resets = new Date(window.resets).toLocaleString(locale(), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      const level = over ? "" : window.used >= 95 ? "critical" : window.used >= 80 ? "warning" : "";
      const state = level && (level === "critical" ? t("⚠ 거의 다 씀 · ", "⚠ Almost used up · ") : t("⚠ 얼마 안 남음 · ", "⚠ Running low · "));
      const used = over ? 0 : Math.min(100, window.used);
      return [
        el(
          "div",
          { class: "limit" },
          el("span", {}, `${agent} · ${period(window.minutes)}`),
          el("div", { class: `meter ${level}` }, el("div", { style: `width:${used}%` })),
          el("b", {}, over ? "–" : `${window.used}%`),
          el(
            "small",
            {},
            state,
            over
              ? t(`${resets}에 초기화됨 · 그 뒤로 확인한 값 없음`, `Reset ${resets} · not checked since`)
              : t(`${resets}에 초기화 · ${checked}`, `Resets ${resets} · ${checked}`),
          ),
        ),
      ];
    }),
  );
  return el(
    "section",
    {},
    el("h2", {}, t("사용 한도", "Usage limits")),
    el(
      "p",
      { class: "note" },
      rows.length
        ? t("Claude Code와 Codex가 마지막으로 확인해 이 컴퓨터에 적어 둔 값입니다.", "The last values Claude Code and Codex saved on this computer.")
        : t("Claude Code와 Codex가 이 컴퓨터에 적어 둔 한도가 아직 없습니다.", "Claude Code and Codex have not saved any limits on this computer yet."),
    ),
    ...rows,
  );
}

function ages({ past, civs, now, era }: Report) {
  const names: Record<Path, string> = {
    read: t("학문", "Learning"),
    edit: t("장인", "Craft"),
    run: t("공업", "Industry"),
    web: t("무역", "Trade"),
  };
  const line = (civ: Civ, nth: number) => [
    t(`${nth}번째`, `No. ${nth}`),
    `${civ.began ? date(civ.began) : t("모름", "unknown")} – ${civ.ended ? date(civ.ended) : t(`지금 (${era})`, `now (${era})`)}`,
    full(civ.turns),
    civ.paths.map((path) => names[path]).join(" → ") || "–",
  ];
  const lost = past - civs.length;
  const old = civs.map((civ, i) => line(civ, lost + i + 1)).reverse();
  return el(
    "section",
    {},
    el("h2", {}, t("문명", "Civilizations")),
    lost > 0
      ? el("p", { class: "note" }, t(`앞선 문명 ${lost}개는 기록이 남아 있지 않습니다.`, `No records were kept for the first ${lost}.`))
      : null,
    lines([t("문명", "Civilization"), t("기간", "Period"), t("턴", "Turns"), t("갈림길", "Paths")], [line(now, past + 1), ...old], "words"),
  );
}

function render() {
  if (!report) return;
  late = false;
  const { today, days } = report;
  const shown = recent(days, today, span);
  const sum = (of: (day: Day) => number) => shown.reduce((total, [, day]) => total + of(day), 0);
  const tile = (name: string, value: string) => el("div", { class: "tile" }, el("span", {}, name), el("b", {}, value));
  const now = days[today];
  const button = (name: string, on: boolean, act: () => void) => {
    const node = el("button", { type: "button", "aria-pressed": String(on) }, name);
    node.addEventListener("click", () => {
      act();
      render();
    });
    return node;
  };
  charts.clear();
  resized.disconnect();
  // 새 기록이 와도 읽던 자리와 가리키던 단추를 잃지 않는다.
  const focused = [...root.querySelectorAll("button, .slot")].indexOf(document.activeElement!);
  root.replaceChildren(
    el(
      "nav",
      {},
      button(t("최근 7일", "Last 7 days"), span === 7, () => (span = 7)),
      button(t("최근 30일", "Last 30 days"), span === 30, () => (span = 30)),
      button(t("표로 보기", "Show as tables"), table, () => (table = !table)),
    ),
    el(
      "div",
      { class: "tiles" },
      tile(t("오늘 끝낸 턴", "Turns today"), full(now?.turns ?? 0)),
      tile(t(`최근 ${span}일 턴`, `Turns in ${span} days`), full(sum((day) => day.turns))),
      tile(t("이어서 일한 날", "Day streak"), t(`${streak(days, today)}일`, String(streak(days, today)))),
      tile(t("오늘 쓴 토큰", "Tokens today"), short(now ? fresh(now.claude) + fresh(now.codex) : 0)),
    ),
    turns(shown),
    tokens(shown),
    limits([
      ["Claude Code", report.claude],
      ["Codex", report.codex],
    ]),
    ages(report),
  );
  for (const draw of charts.values()) draw();
  if (focused >= 0) (root.querySelectorAll<HTMLElement>("button, .slot")[focused] ?? null)?.focus();
}

function receive(next: Report) {
  report = next;
  speak(next.english);
  late = true;
  catchUp();
}

/** 미룬 기록을 그린다. 가리키는 동안 그리면 말풍선이 사라지므로 손을 뗄 때까지 기다린다. */
function catchUp() {
  // 옆 칸으로 옮기는 중이면 곧 다음 말풍선이 뜬다.
  setTimeout(() => {
    if (late && !root.querySelector(".tip")) render();
  });
}

if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  receive((await import("./records-demo")).sample());
} else {
  const { invoke } = await import("@tauri-apps/api/core");
  const { listen } = await import("@tauri-apps/api/event");
  await listen<Report>("records", (event) => receive(event.payload));
  const now = await invoke<Report | null>("records");
  if (now && !report) receive(now);
}
// "3분 전"과 지난 한도를 고쳐 적는다.
setInterval(() => report && receive(report), 60_000);
