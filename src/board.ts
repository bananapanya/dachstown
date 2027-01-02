import type { View } from "./state";

export type Detail = "pc_samples" | "session_activity";
type Monitor = {
  update(view: View): void;
  recordFrame(stamp: number, width: number, height: number, interval: number): void;
  resetFrames(): void;
  destroy(): void;
};
type Actions = { visit(id: string): void; readHistory(detail: Detail): Promise<unknown> };

declare global {
  interface Window {
    TownMonitor: { create(parent: HTMLElement, actions: Actions): Monitor };
  }
}

/** Both renderers use the native history in the app and the same fixture in the browser. */
export async function readHistory(detail: Detail, view: View) {
  if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
    return (await import("./demo")).monitorPreview(detail, view);
  }
  return (await import("@tauri-apps/api/core")).invoke(detail);
}

export const openBoard = (actions: Actions) => window.TownMonitor.create(document.body, actions);
