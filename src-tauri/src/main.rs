#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agents;
mod fullscreen;
mod ledger;
mod options;
mod pc;
mod town;
mod tray;
mod war;

use agents::files::Folders;
use options::Options;
use std::{
    fs,
    path::PathBuf,
    sync::{Condvar, Mutex},
    time::Duration,
};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder,
};
use town::{Town, View};

/// 띠 높이(도트). 화면 쪽 `art.ts`의 `H`와 같아야 한다.
const STRIP_DOTS: u32 = 64;
const WATCH: Duration = Duration::from_secs(1);

struct Shared {
    options: Mutex<Options>,
    /// 마지막으로 보낸 모습. 화면이 뒤늦게 준비돼도 여기서 받아 간다.
    view: Mutex<Option<View>>,
    /// 메뉴를 고르면 다음 1초를 기다리지 않고 반영한다.
    wake: Condvar,
    data: PathBuf,
}

#[tauri::command]
fn ready(shared: tauri::State<Shared>) -> Option<View> {
    shared.view.lock().unwrap().clone()
}

type Spot = (PhysicalPosition<i32>, PhysicalSize<u32>);

/// 주 모니터 작업 영역의 바닥에 붙일 자리.
fn place(window: &WebviewWindow) -> Option<Spot> {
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

fn watch(app: &AppHandle, mut town: Town) {
    let shared = app.state::<Shared>();
    let (mut last, mut shown, mut tooltip) = (None, false, String::new());
    loop {
        let options = shared.options.lock().unwrap().clone();
        let visible = options.show && !fullscreen::active();
        town.update(&options, visible);

        if let Some(window) = app.get_webview_window("strip") {
            if let Some(spot) = place(&window)
                && Some(spot) != last
            {
                // 배율이 다른 모니터로 옮기면 크기가 바뀔 수 있어 위치를 먼저 정한다.
                let _ = window.set_position(spot.0);
                let _ = window.set_size(spot.1);
                // macOS는 아래쪽을 기준으로 크기를 바꿔 위쪽이 밀리므로 다시 정한다.
                let _ = window.set_position(spot.0);
                last = Some(spot);
            }
            if visible != shown {
                shown = visible;
                let _ = if visible {
                    window.show()
                } else {
                    window.hide()
                };
            }
        }

        let view = town.view(&options, visible);
        let mut sent = shared.view.lock().unwrap();
        if sent.as_ref() != Some(&view) {
            let _ = app.emit("town", &view);
            *sent = Some(view);
        }
        drop(sent);

        let text = town.summary(&options);
        if text != tooltip
            && let Some(tray) = app.tray_by_id("tray")
        {
            let _ = tray.set_tooltip(Some(&text));
            tooltip = text;
        }

        let options = shared.options.lock().unwrap();
        let _ = shared.wake.wait_timeout(options, WATCH);
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![ready])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            // 시험할 때 실제 마을을 건드리지 않게 저장 폴더를 바꿀 수 있다.
            let data = match std::env::var_os("DACHSTOWN_DATA") {
                Some(folder) => PathBuf::from(folder),
                None => app.path().app_data_dir()?,
            };
            fs::create_dir_all(&data)?;
            // 두 번 켜면 띠가 겹치고 점수를 두 곳에서 센다. 잠금은 끝날 때까지 쥐고 있는다.
            let lock = fs::File::create(data.join("lock"))?;
            if matches!(lock.try_lock(), Err(fs::TryLockError::WouldBlock)) {
                std::process::exit(0);
            }
            app.manage(lock);

            let options = Options::load(&data);
            tray::build(app, &options)?;
            let town = Town::new(&data, Folders::from_env());
            app.manage(Shared {
                options: Mutex::new(options),
                view: Mutex::new(None),
                wake: Condvar::new(),
                data,
            });

            WebviewWindowBuilder::new(app, "strip", WebviewUrl::default())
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
                .build()?
                .set_ignore_cursor_events(true)?;

            let app = app.handle().clone();
            std::thread::spawn(move || watch(&app, town));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("DachsTown을 시작하지 못했습니다");
}
