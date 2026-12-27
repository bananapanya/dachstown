/**
 * Windows의 보통 창에는 제목 표시줄이 없다. 마우스가 올라온 동안만 하늘에 최소화, 최대화, 닫기 버튼을 띄운다.
 * 모양은 `index.html`에 있다. macOS는 신호등 버튼을 그대로 쓴다.
 */
import { getCurrentWindow } from "@tauri-apps/api/window";
import { t } from "./tongue";

/** 10×10 칸에 그린 그림. */
const MINIMIZE = "M0 5.5h10";
const MAXIMIZE = "M.5.5h9v9h-9z";
const RESTORE = "M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2";
const CLOSE = "M.5.5l9 9M9.5.5l-9 9";

function button(run: () => Promise<void>) {
  const node = document.createElement("button");
  node.innerHTML = '<svg viewBox="0 0 10 10"><path /></svg>';
  // 누른 버튼에 포커스가 남지 않게 한다.
  node.addEventListener("mousedown", (event) => event.preventDefault());
  node.addEventListener("click", () => void run());
  return node;
}

function dress(node: HTMLElement, shape: string, name: string) {
  node.querySelector("path")!.setAttribute("d", shape);
  node.title = name;
  node.setAttribute("aria-label", name);
}

export async function addButtons() {
  const app = getCurrentWindow();
  if (app.label !== "window" || !navigator.userAgent.includes("Windows")) return;

  const minimize = button(() => app.minimize());
  const maximize = button(() => app.toggleMaximize());
  const close = button(() => app.close());
  const bar = document.createElement("nav");
  bar.append(minimize, maximize, close);

  async function label() {
    const full = await app.isMaximized();
    dress(minimize, MINIMIZE, t("최소화", "Minimize"));
    dress(maximize, full ? RESTORE : MAXIMIZE, full ? t("이전 크기로", "Restore") : t("최대화", "Maximize"));
    dress(close, CLOSE, t("닫기", "Close"));
  }
  await label();
  document.body.append(bar);
  window.addEventListener("resize", () => void label());
  // 어느 말을 쓸지는 마을을 처음 받을 때 정해진다.
  bar.addEventListener("pointerenter", () => void label());
}
