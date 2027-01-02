//! 마을을 담는 창. 띠와 보통 창은 필요한 속성이 정반대라 하나를 바꿔 쓰지 않고 따로 만든다.

use crate::{STRIP_DOTS, fullscreen, ledger, options::Options, tongue::t};
use std::{fs, path::Path};
use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};

pub const STRIP: &str = "strip";
pub const WINDOW: &str = "window";
pub const RECORDS: &str = "records";
pub const WELCOME: &str = "welcome";
/// 산에서 항구까지 다 보이는 가장 좁은 너비(도트). 화면 쪽 `main.ts`의 `TOWN`과 같아야 한다.
pub const TOWN_DOTS: u32 = 920;
/// 처음 여는 창의 하늘 높이(도트).
const SKY_DOTS: u32 = 88;
/// 창 버튼(macOS의 신호등, Windows는 `buttons.ts`)이 마을을 가리지 않게 가장 낮은 창에도 남기는 하늘.
const BUTTONS: u32 = 40;
#[tauri::command]
pub fn minimum_window_size() -> (u32, u32) {
    (TOWN_DOTS, STRIP_DOTS + BUTTONS)
}
const FILE: &str = "window.json";

/// 보통 창의 자리(물리 픽셀). x, y, 너비, 높이.
pub type Frame = (i32, i32, u32, u32);

/// 모드에 맞는 창을 숨긴 채로 만든다.
pub fn open(app: &AppHandle, options: &Options, data: &Path) -> tauri::Result<WebviewWindow> {
    // 보통 창은 다른 창에 가려지므로 Dock에서 찾을 수 있어야 한다.
    #[cfg(target_os = "macos")]
    app.set_activation_policy(if options.windowed() {
        tauri::ActivationPolicy::Regular
    } else {
        tauri::ActivationPolicy::Accessory
    })?;
    if options.windowed() {
        open_window(app, data)
    } else {
        open_strip(app)
    }
}

fn open_strip(app: &AppHandle) -> tauri::Result<WebviewWindow> {
    let strip = WebviewWindowBuilder::new(app, STRIP, WebviewUrl::default())
        .title("DachsTown")
        .transparent(true)
        .decorations(false)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .visible_on_all_workspaces(true)
        .skip_taskbar(true)
        .focusable(false)
        .focused(false)
        // 포커스를 받지 않는 창이라 이것이 없으면 닥스를 눌러도 모른다.
        .accept_first_mouse(true)
        .visible(false)
        .build()?;
    strip.set_ignore_cursor_events(true)?;
    let target = strip.clone();
    strip.run_on_main_thread(move || {
        if let Err(error) = fullscreen::stay_out(&target) {
            eprintln!("전체 화면 공간에서 띠를 빼지 못했습니다: {error}");
        }
    })?;
    Ok(strip)
}

fn open_window(app: &AppHandle, data: &Path) -> tauri::Result<WebviewWindow> {
    let builder = WebviewWindowBuilder::new(app, WINDOW, WebviewUrl::default())
        .title("DachsTown")
        .accept_first_mouse(true)
        .visible(false);
    // 하늘이 창 맨 위까지 이어지고 신호등 버튼만 그 위에 뜬다. 창은 마을을 끌어 옮긴다(`index.html`).
    #[cfg(target_os = "macos")]
    let builder = builder
        .title_bar_style(tauri::TitleBarStyle::Overlay)
        .hidden_title(true);
    // Windows에는 버튼만 남기는 방법이 없어 제목 표시줄을 통째로 떼고 버튼은 화면이 그린다(`buttons.ts`).
    #[cfg(windows)]
    let builder = builder.decorations(false);
    let window = builder.build()?;
    // 배율이 가장 낮은 모니터로 옮겨도 마을이 잘리지 않게 논리 픽셀로 정한다.
    let (width, height) = minimum_window_size();
    window.set_min_size(Some(LogicalSize::new(width, height)))?;

    let screens: Vec<Frame> = window
        .available_monitors()?
        .iter()
        .map(|m| {
            let (at, size) = (m.position(), m.size());
            (at.x, at.y, size.width, size.height)
        })
        .collect();
    let saved = load(data).filter(|frame| reachable(*frame, &screens));
    let frame = match saved {
        Some(frame) => Some(frame),
        None => window.primary_monitor()?.map(|monitor| {
            let area = monitor.work_area();
            first((
                area.position.x,
                area.position.y,
                area.size.width,
                area.size.height,
            ))
        }),
    };
    if let Some((x, y, width, height)) = frame {
        // 배율이 다른 모니터로 옮기면 크기가 바뀔 수 있어 위치를 먼저 정한다.
        window.set_position(PhysicalPosition::new(x, y))?;
        window.set_size(PhysicalSize::new(width, height))?;
        window.set_position(PhysicalPosition::new(x, y))?;
    }
    Ok(window)
}

/// 기록 창을 연다. 이미 열려 있으면 앞으로 가져온다. Windows에서는 메뉴를 누른 자리에서 바로 만들면
/// 멈추므로 다른 스레드에서 불러야 한다.
pub fn open_records(app: &AppHandle) -> tauri::Result<()> {
    let window = match app.get_webview_window(RECORDS) {
        Some(window) => window,
        None => WebviewWindowBuilder::new(app, RECORDS, WebviewUrl::App("records.html".into()))
            .title(t("DachsTown 기록", "DachsTown Records"))
            .inner_size(760.0, 720.0)
            .min_inner_size(520.0, 420.0)
            .center()
            .build()?,
    };
    window.unminimize()?;
    window.show()?;
    window.set_focus()
}

/// 처음 켰을 때 한 번 보여 주는 안내.
pub fn open_welcome(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, WELCOME, WebviewUrl::App("welcome.html".into()))
        .title("DachsTown")
        // macOS는 제목 표시줄까지 이 높이에 넣는다.
        .inner_size(500.0, 590.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .center()
        .build()?
        .set_focus()
}

/// 처음 여는 자리. 작업 영역 너비의 7할 안에서 도트가 정수배로 떨어지는 가장 큰 크기로 가운데에 둔다.
fn first((x, y, w, h): Frame) -> Frame {
    let dot = (w * 7 / 10 / TOWN_DOTS).max(1);
    let (width, height) = (TOWN_DOTS * dot, (STRIP_DOTS + SKY_DOTS) * dot);
    (
        x + (w as i32 - width as i32) / 2,
        y + (h as i32 - height as i32) / 2,
        width,
        height,
    )
}

/// 창 위쪽을 잡을 수 있는 자리인가. 떼어 낸 모니터에 두었던 창은 다시 가운데에 연다.
fn reachable((x, y, width, _): Frame, screens: &[Frame]) -> bool {
    let (x, y) = (x + width as i32 / 2, y + 10);
    screens.iter().any(|&(left, top, w, h)| {
        (left..left + w as i32).contains(&x) && (top..top + h as i32).contains(&y)
    })
}

/// 지금 자리. 최소화하거나 화면을 채운 동안의 자리는 기억할 것이 아니다.
pub fn current(window: &WebviewWindow) -> Option<Frame> {
    if window.is_minimized().ok()? || window.is_maximized().ok()? || window.is_fullscreen().ok()? {
        return None;
    }
    let (at, size) = (window.outer_position().ok()?, window.inner_size().ok()?);
    Some((at.x, at.y, size.width, size.height))
}

pub fn load(data: &Path) -> Option<Frame> {
    serde_json::from_slice(&fs::read(data.join(FILE)).ok()?).ok()
}

pub fn save(data: &Path, frame: Frame) {
    if let Ok(bytes) = serde_json::to_vec(&frame) {
        let _ = ledger::write(&data.join(FILE), &bytes);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn first_window_sits_in_the_middle_of_the_screen() {
        assert_eq!(first((0, 0, 1920, 1080)), (500, 454, 920, 172));
        assert_eq!(first((0, 78, 3600, 2200)), (880, 1006, 1840, 344));
        assert_eq!(first((0, 0, 800, 600)).2, 920);
    }

    #[test]
    fn window_left_on_a_missing_monitor_is_not_reachable() {
        let main = (0, 0, 1920, 1080);
        let left = (-1920, 0, 1920, 1080);
        let frame = (-1500, 200, 920, 172);
        assert!(reachable(frame, &[main, left]));
        assert!(!reachable(frame, &[main]));
        assert!(!reachable((100, -40, 920, 172), &[main]));
    }
}
