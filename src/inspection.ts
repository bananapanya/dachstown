/** 포인터 좌표는 마을 도트, 표찰은 모니터 배율에 맞춰 그리는 CSS 픽셀이다. */
export type Hint = { title: string; detail: string; sample?: HTMLCanvasElement };
export type Probe = { x: number; y: number; hint?: Hint };

export function inside(probe: Probe | undefined, x: number, y: number, w: number, h: number): probe is Probe {
  return !!probe && probe.x >= x && probe.x < x + w && probe.y >= y && probe.y < y + h;
}

/** 캔버스 사진과 클릭 영역 바깥에서 글자와 원본 도트의 확대 견본을 보여 준다. */
export function inspectionCard() {
  const panel = document.createElement("aside");
  panel.setAttribute("role", "tooltip");
  panel.style.cssText = `position:fixed;z-index:2;pointer-events:none;display:none;align-items:center;gap:10px;
    box-sizing:border-box;max-width:calc(100vw - 8px);padding:6px 10px;border:1px solid #7b8997;
    background:#182335;color:#fff4d6;box-shadow:0 2px 0 #11192780;
    font:600 14px/1.35 system-ui,sans-serif;`;
  const sample = document.createElement("canvas");
  sample.style.cssText = "position:static;flex:none;image-rendering:pixelated";
  const copy = document.createElement("div");
  const title = document.createElement("strong");
  const detail = document.createElement("div");
  detail.style.cssText = "color:#d3dfe8;font-size:12px;font-weight:500";
  copy.append(title, detail);
  panel.append(sample, copy);
  document.body.append(panel);
  let previous: Hint | undefined;
  let lastX = NaN, lastY = NaN;
  return (hint?: Hint, at?: [number, number] | null) => {
    if (!hint || !at) {
      if (previous) panel.style.display = "none";
      previous = undefined;
      return;
    }
    const changed = hint.title !== previous?.title || hint.detail !== previous.detail || hint.sample !== previous.sample;
    if (changed) {
      panel.style.display = "flex";
      title.textContent = hint.title;
      detail.textContent = hint.detail;
      sample.hidden = !hint.sample;
      if (hint.sample) {
        sample.width = hint.sample.width;
        sample.height = hint.sample.height;
        sample.style.width = sample.width * 4 + "px";
        sample.style.height = sample.height * 4 + "px";
        sample.getContext("2d")!.drawImage(hint.sample, 0, 0);
      }
    }
    if (changed || lastX !== at[0] || lastY !== at[1]) {
      panel.style.left = Math.round(Math.max(4, Math.min(innerWidth - panel.offsetWidth - 4, at[0] + 12))) + "px";
      const above = at[1] - panel.offsetHeight - 8;
      panel.style.top = Math.round(Math.max(2, above >= 2 ? above : Math.min(innerHeight - panel.offsetHeight - 2, at[1] + 10))) + "px";
    }
    [lastX, lastY] = at;
    previous = hint;
  };
}
