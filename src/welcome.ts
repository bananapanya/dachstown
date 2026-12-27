/** 처음 켰을 때 한 번 보여 주는 안내. 브라우저에서는 `/welcome.html?lang=en&os=windows`처럼 연다. */
// 보안 정책이 `data:` 그림을 막으므로 작아도 파일로 둔다.
import icon from "../src-tauri/icons/128x128.png?no-inline";
import { speak, t } from "./tongue";

/** `main.rs`의 `Welcome`과 같다. */
type Welcome = { english: boolean; mac: boolean; key: string | null };

function el(name: string, kind = "", ...children: (Node | string)[]) {
  const node = document.createElement(name);
  if (kind) node.className = kind;
  node.append(...children);
  return node;
}

function item(picture: Node[], title: string, text: string, kind = "picture") {
  return el("li", "", el("div", kind, ...picture), el("div", "", el("b", "", title), el("p", "", text)));
}

function show({ english, mac, key }: Welcome, close: () => void) {
  speak(english);
  const tray = new Image(64, 64);
  tray.src = icon;
  tray.alt = "";
  const start = el("button", "", t("확인", "OK"));
  start.addEventListener("click", close);
  document.getElementById("welcome")!.replaceChildren(
    el("h1", "", t("DachsTown이 켜졌습니다", "DachsTown is running")),
    el("p", "", t("화면 아래에 보이는 게 마을입니다. Claude Code나 Codex로 일하면 조금씩 커집니다.", "That strip at the bottom of your screen is the town. It grows as you work in Claude Code or Codex.")),
    el(
      "ul",
      "",
      item(
        [el("div", "dog"), el("div", "dog black")],
        t("닥스는 켜 둔 세션입니다", "A dachshund is an open session"),
        t("크림색이 Claude Code, 검은색이 Codex입니다. 세션을 닫으면 닥스도 사라집니다.", "Cream is Claude Code, black is Codex. Close the session and the dog leaves."),
        "picture sky",
      ),
      item(
        [el("span", "point", "+1")],
        t("턴을 끝내면 1점", "One point per turn"),
        t("도구를 쓴 턴만 셉니다. 구석기에서 시작해서 점수가 쌓이면 다음 시대로 넘어갑니다.", "Only turns that used a tool count. The town starts in the Stone Age and moves on as you score."),
      ),
      item(
        [tray],
        mac ? t("메뉴는 위쪽 메뉴 막대에", "The menu is up in the menu bar") : t("메뉴는 작업 표시줄 오른쪽에", "The menu is by the clock"),
        mac
          ? t("설정은 마을이 아니라 여기에 있습니다. 위치나 알림을 바꿀 때, 앱을 끌 때 이 아이콘을 누르세요.", "Settings aren't in the town. Click this icon to move it, change notifications or quit.")
          : t("설정은 마을이 아니라 여기에 있습니다. 바꾸거나 앱을 끌 때 이 아이콘을 누르세요. 안 보이면 ^ 안에 있습니다.", "Settings aren't in the town. Click this icon to change them or to quit. If it's missing, look under ^."),
        "picture sky",
      ),
      ...(key
        ? [
            item(
              [el("kbd", "", key)],
              t("잠깐 숨기기", "Hide it for a while"),
              t("화면을 공유할 때 쓰세요. 한 번 더 누르면 돌아옵니다.", "Handy when you share your screen. Press again to bring it back."),
            ),
          ]
        : []),
    ),
    el("footer", "", start),
  );
  start.focus();
}

if (import.meta.env.DEV && !("__TAURI_INTERNALS__" in window)) {
  const query = new URLSearchParams(location.search);
  const mac = query.get("os") !== "windows";
  show({ english: query.get("lang") === "en", mac, key: query.has("nokey") ? null : mac ? "⌃⌥D" : "Ctrl+Alt+D" }, () => {});
} else {
  const { invoke } = await import("@tauri-apps/api/core");
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  show(await invoke<Welcome>("welcome"), () => void getCurrentWindow().close());
}
