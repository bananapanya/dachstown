/**
 * 보통 창의 최소 크기 전환. Windows의 제목 표시줄 버튼도 여기에 그린다.
 */
import { getCurrentWindow } from "@tauri-apps/api/window";
import { invoke } from "@tauri-apps/api/core";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { t } from "./tongue";

/** 10×10 칸에 그린 그림. */
const MINIMIZE = "M0 5.5h10";
const MAXIMIZE = "M.5.5h9v9h-9z";
const RESTORE = "M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2";
const CLOSE = "M.5.5l9 9M9.5.5l-9 9";
const COMPACT = "M.5.5h9v9h-9zM1 6h5v3M9 1 6 4m0-2v2h2";

function button(run: () => Promise<void>) {
  const node = document.createElement("button");
  node.innerHTML = '<svg viewBox="0 0 10 10"><path /></svg>';
  // 누른 버튼에 포커스가 남지 않게 한다.
  node.addEventListener("mousedown", (event) => event.preventDefault());
  node.addEventListener("click", () => void run().catch(console.error));
  return node;
}

function dress(node: HTMLElement, shape: string, name: string) {
  node.querySelector("path")!.setAttribute("d", shape);
  node.title = name;
  node.setAttribute("aria-label", name);
}

export async function addButtons() {
  const app = getCurrentWindow();
  if (app.label !== "window") return;
  const windows = navigator.userAgent.includes("Windows");
  const [minWidth, minHeight] = await invoke<[number,number]>("minimum_window_size");
  const minimum = new LogicalSize(minWidth, minHeight);
  const atMinimum = () => Math.abs(innerWidth-minWidth) <= 1 && Math.abs(innerHeight-minHeight) <= 1;
  let previous: { size: LogicalSize; maximized: boolean } | null = null;
  let resizing = false;
  const compact = button(async () => {
    if (resizing) return;
    resizing = true;
    try {
      if (atMinimum() && previous) {
        await app.setSize(previous.size);
        if (previous.maximized) await app.maximize();
        previous = null;
      } else {
        const maximized = await app.isMaximized();
        if (maximized) await app.unmaximize();
        previous = { size: (await app.innerSize()).toLogical(await app.scaleFactor()), maximized };
        await app.setSize(minimum);
      }
    } finally {
      resizing = false;
      await label();
    }
  });

  const minimize = button(() => app.minimize());
  const maximize = button(() => app.toggleMaximize());
  const close = button(() => app.close());
  const bar = document.createElement("nav");
  bar.append(compact);
  if (windows) bar.append(minimize, maximize, close);
  close.className = "window-close";

  async function label() {
    const full = await app.isMaximized();
    const small = atMinimum() && !full;
    compact.disabled = small && !previous;
    dress(compact, small && previous ? RESTORE : COMPACT, small && previous ? t("이전 창 크기로", "Restore window size") : t("최소 크기로", "Resize to minimum"));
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
