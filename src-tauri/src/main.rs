#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod fullscreen;

use serde::Serialize;
use std::{sync::Mutex, time::Duration};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
};

/// 띠 높이(도트). 화면 쪽 `main.ts`의 `H`와 같아야 한다.
const STRIP_DOTS: u32 = 64;
const WATCH: Duration = Duration::from_secs(1);
const MODES: [(&str, &str); 3] = [("idle", "쉬는 중"), ("work", "작업 중"), ("rain", "비")];

#[derive(Clone, Serialize)]
struct State {
    mode: String,
    visible: bool,
}

struct Shared {
    state: Mutex<State>,
    /// 트레이에서 고른 값. 전체 화면 때문에 숨은 것과 구분한다.
    wanted: Mutex<bool>,
}

#[tauri::command]
fn ready(shared: tauri::State<Shared>) -> State {
    shared.state.lock().unwrap().clone()
}

/// 주 모니터 작업 영역의 바닥에 붙일 자리.
fn place(window: &WebviewWindow) -> Option<(PhysicalPosition<i32>, PhysicalSize<u32>)> {
    let monitor = window.primary_monitor().ok()??;
    let area = monitor.work_area();
    let dot = (2.0 * monitor.scale_factor()).round().max(1.0) as u32;
    let height = STRIP_DOTS * dot;
    let y = area.position.y + area.size.height as i32 - height as i32;
    Some((
        PhysicalPosition::new(area.position.x, y),
        PhysicalSize::new(area.size.width, height),
    ))
}

fn refresh(app: &AppHandle, last: &mut Option<(PhysicalPosition<i32>, PhysicalSize<u32>)>) {
    let Some(window) = app.get_webview_window("strip") else {
        return;
    };
    if let Some(spot) = place(&window)
        && Some(spot) != *last
    {
        let (position, size) = spot;
        // 배율이 다른 모니터로 옮기면 크기가 바뀔 수 있어 위치를 먼저 정한다.
        let _ = window.set_position(position);
        let _ = window.set_size(size);
        *last = Some(spot);
    }
    let shared = app.state::<Shared>();
    let visible = *shared.wanted.lock().unwrap() && !fullscreen::active();
    let mut state = shared.state.lock().unwrap();
    if state.visible != visible {
        state.visible = visible;
        let _ = if visible {
            window.show()
        } else {
            window.hide()
        };
        let _ = app.emit("state", state.clone());
    }
}

fn main() {
    // 측정할 때만 쓴다: DACHSTOWN_MODE=idle|work|rain|hidden
    let start = std::env::var("DACHSTOWN_MODE").unwrap_or_default();
    let mode = MODES.iter().find(|m| m.0 == start).map_or("work", |m| m.0);
    let shared = Shared {
        // 자리를 잡은 뒤 처음 보여 주므로 숨은 상태로 시작한다.
        state: Mutex::new(State {
            mode: mode.into(),
            visible: false,
        }),
        wanted: Mutex::new(start != "hidden"),
    };

    tauri::Builder::default()
        .manage(shared)
        .invoke_handler(tauri::generate_handler![ready])
        .setup(move |app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let window = WebviewWindowBuilder::new(app, "strip", WebviewUrl::default())
                .title("DachsTown")
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .resizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .focusable(false)
                .focused(false)
                .visible(false)
                .build()?;
            window.set_ignore_cursor_events(true)?;

            let show = CheckMenuItem::with_id(
                app,
                "show",
                "띠 보이기",
                true,
                start != "hidden",
                None::<&str>,
            )?;
            let modes = MODES
                .iter()
                .map(|(id, name)| {
                    CheckMenuItem::with_id(app, *id, *name, true, *id == mode, None::<&str>)
                })
                .collect::<Result<Vec<_>, _>>()?;
            let quit = MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?;
            let (top, bottom) = (
                PredefinedMenuItem::separator(app)?,
                PredefinedMenuItem::separator(app)?,
            );
            let menu = Menu::with_items(
                app,
                &[&show, &top, &modes[0], &modes[1], &modes[2], &bottom, &quit],
            )?;
            TrayIconBuilder::new()
                .icon(app.default_window_icon().expect("앱 아이콘").clone())
                .tooltip("DachsTown")
                .menu(&menu)
                .on_menu_event(move |app, event| {
                    let shared = app.state::<Shared>();
                    match event.id.as_ref() {
                        "quit" => app.exit(0),
                        "show" => {
                            *shared.wanted.lock().unwrap() = show.is_checked().unwrap_or(true)
                        }
                        id => {
                            for item in &modes {
                                let _ = item.set_checked(item.id() == id);
                            }
                            let mut state = shared.state.lock().unwrap();
                            state.mode = id.into();
                            let _ = app.emit("state", state.clone());
                        }
                    }
                })
                .build(app)?;

            let app = app.handle().clone();
            std::thread::spawn(move || {
                let mut last = None;
                loop {
                    refresh(&app, &mut last);
                    std::thread::sleep(WATCH);
                }
            });
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("DachsTown을 시작하지 못했습니다");
}
