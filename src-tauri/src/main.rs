#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod agents;
mod alert;
mod clock;
mod disaster;
mod door;
mod frame;
mod fullscreen;
mod gpu;
mod ledger;
mod monitors;
mod options;
mod pc;
mod photo;
mod pointer;
mod shortcut;
mod startup;
mod themes;
mod tongue;
mod town;
mod tray;
mod updates;

use agents::files::Folders;
use monitors::Screen;
use options::Options;
use serde::Serialize;
use std::{
    fs,
    path::PathBuf,
    sync::{Condvar, Mutex, atomic::AtomicBool},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, RunEvent, WindowEvent};
use town::{Report, Town, View};
use updates::Updates;

/// 띠 높이(도트). 화면 쪽 `art.ts`의 `H`와 같아야 한다.
const STRIP_DOTS: u32 = 84;
const WATCH: Duration = Duration::from_secs(1);

struct Shared {
    options: Mutex<Options>,
    /// 마지막으로 보낸 모습. 화면이 뒤늦게 준비돼도 여기서 받아 간다.
    view: Mutex<Option<View>>,
    /// 기록 창이 열려 있는 동안 마지막으로 보낸 기록.
    report: Mutex<Option<Report>>,
    /// 마우스를 따라갈 띠의 자리. 띠가 안 보이거나 따라갈 까닭이 없으면 비어 있다.
    strip: Mutex<Option<pointer::Area>>,
    /// 마우스가 있는 땅 뒤에 바탕화면뿐인지. macOS에서만 참이 된다.
    bare: AtomicBool,
    /// 마우스가 열 수 있는 닥스 위에 있는지.
    open: AtomicBool,
    /// 메뉴를 고르면 다음 1초를 기다리지 않고 반영한다.
    wake: Condvar,
    data: PathBuf,
}

#[tauri::command]
fn ready(shared: tauri::State<Shared>) -> Option<View> {
    shared.view.lock().unwrap().clone()
}

#[tauri::command]
fn records(shared: tauri::State<Shared>) -> Option<Report> {
    shared.report.lock().unwrap().clone()
}

/// 첫 안내에 적을 것. 단축키를 켜지 못했으면 안내하지 않는다.
#[derive(Serialize)]
struct Welcome {
    english: bool,
    mac: bool,
    key: Option<&'static str>,
}

#[tauri::command]
fn welcome(app: AppHandle) -> Welcome {
    Welcome {
        english: tongue::english(),
        mac: cfg!(target_os = "macos"),
        key: shortcut::enabled(&app).then_some(shortcut::NAME),
    }
}

/// 화면이 그린 마을 사진(PNG)을 받아 저장한다.
#[tauri::command(async)]
fn photo(app: AppHandle, request: tauri::ipc::Request) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(png) = request.body() else {
        return Err("PNG가 아닙니다".into());
    };
    let pictures = app
        .path()
        .picture_dir()
        .map_err(|error| error.to_string())?;
    let saved = photo::save(&pictures, png).and_then(|path| photo::reveal(&path));
    saved.map_err(|error| {
        eprintln!("사진을 저장하지 못했습니다: {error}");
        error.to_string()
    })
}

/// 모니터에서 고를 수 있는 1도트의 물리 픽셀 수를 작은 것부터 셋까지 늘어놓는다. 배율만 보면 배율이 낮은
/// 4K에서 띠가 얇아져, 화면 높이로도 재서 큰 쪽에서 시작한다. 마을이 다 들어가지 않는 크기는 뺀다.
fn dots(screen: &Screen) -> Vec<u32> {
    let short = f64::from(screen.size.width.min(screen.size.height));
    let most = (screen.area.1.width / frame::TOWN_DOTS).max(1);
    let least = screen.scale.max(short / 1080.0).round() as u32;
    let least = least.clamp(1, most);
    (least..=most.min(least + 2)).collect()
}

/// 메뉴 밖에서 옵션을 바꾼다. 저장하고, 메뉴의 표시를 맞추고, 바로 반영한다.
fn change(app: &AppHandle, edit: impl FnOnce(&mut Options)) {
    // 켜는 중에 단축키가 눌리면 아직 바꿀 것이 없다.
    let Some(shared) = app.try_state::<Shared>() else {
        return;
    };
    let mut options = shared.options.lock().unwrap();
    edit(&mut options);
    options.save(&shared.data);
    tray::mark(app, &options);
    drop(options);
    shared.wake.notify_one();
}

type Spot = (PhysicalPosition<i32>, PhysicalSize<u32>);

/// 도트 크기와, 모니터 작업 영역의 바닥이나 천장에 붙일 자리.
fn place(screen: &Screen, options: &Options) -> (u32, Spot) {
    place_strip(screen, options, cfg!(target_os = "windows"))
}

fn place_strip(screen: &Screen, options: &Options, windows: bool) -> (u32, Spot) {
    let (at, size) = screen.area;
    let dots = dots(screen);
    let dot = dots[options.zoom_step().min(dots.len() - 1)];
    let fit = f64::from(size.width) / f64::from(frame::TOWN_DOTS);
    let rows = STRIP_DOTS + options.extra_rows();
    let height = if windows && options.harbor() {
        // Keep the default near 1/14 of the display even at fractional Windows DPI.
        let short = f64::from(screen.size.width.min(screen.size.height));
        let zoom = 1.0 + 0.5 * f64::from(dot - dots[0]);
        let base = (short / 14.0 * zoom).round().max(1.0);
        (base * f64::from(rows) / f64::from(STRIP_DOTS)).round() as u32
    } else {
        (f64::from(rows) * f64::from(dot).min(fit)).ceil() as u32
    };
    let below = if options.mode == "top" {
        0
    } else {
        size.height as i32 - height as i32
    };
    let spot = (
        PhysicalPosition::new(at.x, at.y + below),
        PhysicalSize::new(size.width, height),
    );
    (dot, spot)
}

fn watch(app: &AppHandle, mut town: Town) {
    let shared = app.state::<Shared>();
    let (mut last, mut shown, mut tooltip) = (None, false, String::new());
    let mut kept = frame::load(&shared.data);
    let mut behind = false;
    let mut dot = 2;
    let mut called = (false, false);
    let mut offered = None;
    let (mut screens, mut wanted) = (Vec::new(), String::new());
    loop {
        let options = shared.options.lock().unwrap().clone();
        let windowed = options.windowed();
        // 모니터를 고르거나, 꽂거나 빼거나, 다시 늘어놓았으면 메뉴를 고치고 띠를 새로 놓는다.
        let found = monitors::list(app);
        if !found.is_empty() && (found != screens || options.monitor != wanted) {
            tray::monitors(app, &found, &options);
            (screens, last) = (found, None);
            wanted.clone_from(&options.monitor);
        }
        let screen = monitors::pick(&screens, &options.monitor);
        let covered = || screen.is_some_and(fullscreen::active);
        let show = options.show && (windowed || !covered());
        let (label, other) = if windowed {
            (frame::WINDOW, frame::STRIP)
        } else {
            (frame::STRIP, frame::WINDOW)
        };
        let window = app.get_webview_window(label).or_else(|| {
            (last, shown, behind) = (None, false, false);
            frame::open(app, &options, &shared.data)
                .inspect_err(|error| eprintln!("창을 만들지 못했습니다: {error}"))
                .ok()
        });
        // 창이 하나도 없으면 앱이 끝나므로 새 창을 만든 뒤에 지운다.
        if window.is_some()
            && let Some(old) = app.get_webview_window(other)
        {
            let _ = old.destroy();
        }

        let mut visible = show;
        if let Some(window) = &window {
            if windowed {
                visible &= !window.is_minimized().unwrap_or(false);
                if options.behind != behind {
                    behind = options.behind;
                    let _ = window.set_always_on_bottom(behind);
                    if !behind && shown {
                        let _ = window.set_focus();
                    }
                }
                if shown
                    && let Some(now) = frame::current(window)
                    && kept != Some(now)
                {
                    frame::save(&shared.data, now);
                    kept = Some(now);
                }
            } else if let Some(screen) = screen {
                let (size, spot) = place(screen, &options);
                dot = size;
                if Some(spot) != last {
                    // 배율이 다른 모니터로 옮기면 크기가 바뀔 수 있어 위치를 먼저 정한다.
                    let (at, size) = screen.place(spot.0, spot.1);
                    let _ = window.set_position(at);
                    let _ = window.set_size(size);
                    // macOS는 아래쪽을 기준으로 크기를 바꿔 위쪽이 밀리므로 다시 정한다.
                    let _ = window.set_position(at);
                    last = Some(spot);
                }
            }
            if show != shown {
                shown = show;
                if show {
                    let _ = window.show();
                    if windowed && !behind {
                        let _ = window.set_focus();
                    }
                } else {
                    let _ = window.hide();
                }
            }
        }
        town.update(&options, visible, || {
            window.as_ref().is_some_and(fullscreen::seen)
        });

        let view = town.view(&options, visible, dot);
        *shared.strip.lock().unwrap() = screen
            .zip(last)
            // macOS는 닥스가 없어도 바탕화면으로 갈 클릭을 막아야 한다. 항구는 마우스로 걷는다.
            .filter(|_| {
                visible
                    && !windowed
                    && (cfg!(target_os = "macos") || options.harbor() || !view.dogs.is_empty())
            })
            .map(|(screen, (at, size))| pointer::Area::new(screen, at, size, options.sky_share()));
        let mut sent = shared.view.lock().unwrap();
        if sent.as_ref() != Some(&view) {
            let _ = app.emit("town", &view);
            *sent = Some(view);
        }
        drop(sent);
        if app.get_webview_window(frame::RECORDS).is_some() {
            let report = town.report(&options);
            let mut sent = shared.report.lock().unwrap();
            if sent.as_ref() != Some(&report) {
                let _ = app.emit_to(frame::RECORDS, "records", &report);
                *sent = Some(report);
            }
        }

        if options.auto_update {
            updates::tick(app, || town.quiet());
        }
        let menu = app.state::<Updates>().menu();
        let call = (town.waiting() > 0, menu.badge.is_some());
        if let Some(count) = town.call(town::now()).filter(|_| options.alert) {
            alert::waiting(count);
        }
        for id in town.resumed() {
            alert::forget(&id);
        }
        for done in town.finished().iter().filter(|_| options.done) {
            alert::done(done);
        }
        if call != called {
            if called.0 && !call.0 {
                alert::clear();
            }
            called = call;
            tray::call(app, call.0, call.1);
        }
        let text = town.summary(&options, menu.badge.as_deref());
        if offered.as_ref() != Some(&menu) {
            tray::update(app, &menu);
            offered = Some(menu);
        }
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
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            ready,
            records,
            welcome,
            photo,
            door::aim,
            door::visit
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            #[cfg(target_os = "macos")]
            alert::start();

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
            app.manage(Updates::new(app.handle()));
            tray::build(app, &options)?;
            let first = !ledger::exists(&data);
            let town = Town::new(&data, Folders::from_env());
            app.manage(Shared {
                options: Mutex::new(options),
                view: Mutex::new(None),
                report: Mutex::new(None),
                strip: Mutex::new(None),
                bare: AtomicBool::new(false),
                open: AtomicBool::new(false),
                wake: Condvar::new(),
                data,
            });

            let shared = app.state::<Shared>();
            let options = shared.options.lock().unwrap().clone();
            frame::open(app.handle(), &options, &shared.data)?;
            if first && let Err(error) = frame::open_welcome(app.handle()) {
                eprintln!("첫 안내를 열지 못했습니다: {error}");
            }

            let app = app.handle().clone();
            let follower = app.clone();
            std::thread::spawn(move || pointer::watch(&follower));
            std::thread::spawn(move || watch(&app, town));
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event
                && window.label() == frame::WINDOW
            {
                api.prevent_close();
                change(window.app_handle(), Options::close_window);
            }
        })
        .build(tauri::generate_context!())
        .expect("DachsTown을 시작하지 못했습니다")
        .run(|_, event| {
            // 모드를 빠르게 오가다 창이 잠깐 없어져도 끝내지 않는다. 종료 메뉴는 코드가 있다.
            if let RunEvent::ExitRequested {
                code: None, api, ..
            } = event
            {
                api.prevent_exit();
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen(scale: f64, width: u32, height: u32) -> Screen {
        let (at, size) = (
            PhysicalPosition::new(0, 0),
            PhysicalSize::new(width, height),
        );
        Screen {
            key: String::new(),
            name: None,
            primary: true,
            scale,
            at,
            size,
            area: (at, size),
        }
    }

    #[test]
    fn dots_follow_scale_and_screen() {
        let dots = |scale, width, height| dots(&screen(scale, width, height));
        assert_eq!(dots(1.0, 1920, 1080), [1, 2]);
        assert_eq!(dots(1.25, 1920, 1080), [1, 2]);
        assert_eq!(dots(1.5, 1920, 1080), [2]);
        for scale in [1.0, 1.5, 2.0] {
            assert_eq!(dots(scale, 3840, 2160), [2, 3, 4]);
        }
        assert_eq!(dots(2.0, 3600, 2338), [2, 3]);
        assert_eq!(dots(2.0, 5120, 2880), [3, 4, 5]);
        // 세운 화면은 짧은 변으로 재고, 마을이 들어가는 데까지만 키운다.
        assert_eq!(dots(1.0, 1080, 1920), [1]);
        assert_eq!(dots(2.0, 800, 600), [1]);
    }

    #[test]
    fn windport_height_adds_only_sky_and_ignores_windows_dpi_rounding() {
        let mut options = Options::default();
        options.choose("theme", "windport");
        options.choose("depth", "large");
        for (sky, rows) in [("small", 84), ("medium", 105), ("large", 126)] {
            options.choose("size", sky);
            let (_, (_, size)) = place_strip(&screen(2.0, 3600, 2338), &options, false);
            assert_eq!(size.height, rows * 2);
            for dpi in [1.0, 1.25, 1.5, 1.75, 2.0] {
                for (w, h, base) in [(1920, 1080, 77), (2560, 1440, 103), (3840, 2160, 154)] {
                    let (_, (pos, size)) = place_strip(&screen(dpi, w, h), &options, true);
                    assert_eq!(size.height, (base * rows + 42) / 84);
                    assert_eq!(pos.y as u32 + size.height, h);
                }
            }
        }
    }

    #[test]
    fn the_strip_grows_with_the_town_and_the_sky() {
        let mut options = Options::default();
        let mut height = |zoom: &str, sky: &str, screen: &Screen| {
            options.choose("zoom", zoom);
            options.choose("size", sky);
            let (dot, (at, size)) = place(screen, &options);
            assert_eq!(at.y as u32 + size.height, screen.size.height);
            (dot, size.height)
        };
        let (full, four) = (screen(1.0, 1920, 1080), screen(1.5, 3840, 2160));
        assert_eq!(height("small", "small", &full), (1, 84));
        assert_eq!(height("small", "small", &four), (2, 168));
        assert_eq!(height("medium", "large", &four), (3, 516));
        // 없는 크기를 골라 두었으면 그 모니터에서 가장 큰 마을이 된다.
        assert_eq!(height("large", "small", &four), (4, 336));
        assert_eq!(height("large", "small", &full), (2, 168));
    }
}
