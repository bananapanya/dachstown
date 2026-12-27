//! 띠를 붙일 모니터. 고른 모니터가 빠지면 주 모니터로 옮기고, 다시 꽂으면 돌아간다.

use crate::tongue::t;
use tauri::{AppHandle, Monitor, PhysicalPosition, PhysicalSize, Position, Size};

/// 주 모니터를 따라간다.
pub const AUTO: &str = "auto";

#[derive(Debug, Clone, PartialEq)]
pub struct Screen {
    /// 껐다 켜도 같은 모니터를 찾는 이름표. 옵션에 저장한다.
    pub key: String,
    /// 메뉴에 보여 줄 이름. 운영체제가 알려 주지 않으면 없다.
    pub name: Option<String>,
    pub primary: bool,
    pub scale: f64,
    pub at: PhysicalPosition<i32>,
    pub size: PhysicalSize<u32>,
    /// 작업 표시줄이나 Dock을 뺀 자리.
    pub area: (PhysicalPosition<i32>, PhysicalSize<u32>),
}

impl Screen {
    fn new(monitor: &Monitor, primary: Option<PhysicalPosition<i32>>) -> Self {
        let device = monitor.name().cloned().unwrap_or_default();
        let area = monitor.work_area();
        Self {
            key: os::key(&device).unwrap_or(device),
            name: None,
            primary: primary == Some(*monitor.position()),
            scale: monitor.scale_factor(),
            at: *monitor.position(),
            size: *monitor.size(),
            area: (area.position, area.size),
        }
    }

    /// 창을 옮길 때 쓰는 자리. macOS는 물리 픽셀을 창이 지금 있는 모니터의 배율로 되돌리므로,
    /// 배율이 다른 모니터로 옮기려면 갈 곳의 배율로 먼저 바꿔야 한다.
    pub fn place(&self, at: PhysicalPosition<i32>, size: PhysicalSize<u32>) -> (Position, Size) {
        if cfg!(target_os = "macos") {
            (
                at.to_logical::<f64>(self.scale).into(),
                size.to_logical::<f64>(self.scale).into(),
            )
        } else {
            (at.into(), size.into())
        }
    }

    /// 모니터를 늘어놓은 좌표. macOS는 모니터마다 자기 배율을 곱해 알려 준다.
    fn corner(&self) -> (f64, f64) {
        let scale = if cfg!(target_os = "macos") {
            self.scale
        } else {
            1.0
        };
        (f64::from(self.at.x) / scale, f64::from(self.at.y) / scale)
    }
}

/// 켜진 모니터를 왼쪽부터 늘어놓는다. 이름은 `name`으로 따로 붙인다.
pub fn list(app: &AppHandle) -> Vec<Screen> {
    let primary = app.primary_monitor().ok().flatten().map(|m| *m.position());
    let monitors = app.available_monitors().unwrap_or_default();
    let mut screens: Vec<_> = monitors.iter().map(|m| Screen::new(m, primary)).collect();
    line_up(&mut screens);
    screens
}

/// 같은 제품이 여럿이면 이름표도 같다. 왼쪽부터 번호를 붙여 구분한다.
fn line_up(screens: &mut [Screen]) {
    screens.sort_by(|a, b| a.corner().partial_cmp(&b.corner()).unwrap());
    let keys: Vec<String> = screens.iter().map(|screen| screen.key.clone()).collect();
    for (i, screen) in screens.iter_mut().enumerate() {
        let before = keys[..i].iter().filter(|key| **key == screen.key).count();
        if before > 0 {
            screen.key += &format!(" ({})", before + 1);
        }
    }
}

/// 고른 모니터. 없으면 주 모니터다.
pub fn pick<'a>(screens: &'a [Screen], wanted: &str) -> Option<&'a Screen> {
    let chosen = screens.iter().find(|screen| screen.key == wanted);
    chosen.or_else(|| screens.iter().find(|screen| screen.primary))
}

/// 메뉴에 보여 줄 이름을 붙인다. 메인 스레드를 기다리므로 모니터가 바뀌었을 때만 부른다.
pub fn name(app: &AppHandle, screens: &mut [Screen]) {
    let names = os::names(app);
    for screen in screens {
        let (x, y) = screen.corner();
        let here = |(left, top, _): &&(f64, f64, String)| (left - x).hypot(top - y) < 1.0;
        screen.name = names.iter().find(here).map(|(.., name)| name.clone());
    }
}

/// 메뉴 항목. 이름을 모르는 모니터는 번호와 해상도로 구분한다.
pub fn label(screens: &[Screen], index: usize) -> String {
    let screen = &screens[index];
    let mut text = match &screen.name {
        Some(name) => name.clone(),
        None => format!(
            "{} {} · {}×{}",
            t("모니터", "Display"),
            index + 1,
            screen.size.width,
            screen.size.height
        ),
    };
    if screen.primary {
        text += t(" (주 모니터)", " (main)");
    }
    text
}

#[cfg(target_os = "macos")]
mod os {
    use objc2::MainThreadMarker;
    use objc2_app_kit::NSScreen;
    use std::sync::mpsc;
    use tauri::AppHandle;

    /// 받은 이름이 모델 번호라 다시 켜도 같다.
    pub fn key(_: &str) -> Option<String> {
        None
    }

    /// 시스템 설정에 나오는 모니터 이름과 왼쪽 위 자리.
    pub fn names(app: &AppHandle) -> Vec<(f64, f64, String)> {
        let (sender, receiver) = mpsc::channel();
        let asked = app.run_on_main_thread(move || {
            let Some(main) = MainThreadMarker::new() else {
                return;
            };
            let screens = NSScreen::screens(main);
            // AppKit은 첫 모니터의 왼쪽 아래를 원점으로 위쪽을 잰다.
            let height = screens.iter().next().map_or(0.0, |s| s.frame().size.height);
            let names = screens.iter().map(|screen| {
                let frame = screen.frame();
                let top = height - frame.origin.y - frame.size.height;
                (frame.origin.x, top, screen.localizedName().to_string())
            });
            let _ = sender.send(names.collect());
        });
        match asked {
            Ok(()) => receiver.recv().unwrap_or_default(),
            Err(_) => Vec::new(),
        }
    }
}

#[cfg(windows)]
mod os {
    use tauri::AppHandle;
    use windows_sys::Win32::{
        Graphics::Gdi::{DISPLAY_DEVICEW, EnumDisplayDevicesW},
        UI::WindowsAndMessaging::EDD_GET_DEVICE_INTERFACE_NAME,
    };

    /// `\\.\DISPLAY1` 같은 번호는 모니터를 뺐다 꽂으면 바뀐다. 제품과 단자로 정해지는 이름을 쓴다.
    pub fn key(device: &str) -> Option<String> {
        let device: Vec<u16> = device.encode_utf16().chain([0]).collect();
        // SAFETY: 구조체는 0으로 채워도 되는 값뿐이고, 크기를 적어 넘긴다.
        let mut found: DISPLAY_DEVICEW = unsafe { std::mem::zeroed() };
        found.cb = size_of::<DISPLAY_DEVICEW>() as u32;
        // SAFETY: `device`는 0으로 끝나고, `found`는 부르는 동안 살아 있다.
        let ok = unsafe {
            EnumDisplayDevicesW(
                device.as_ptr(),
                0,
                &mut found,
                EDD_GET_DEVICE_INTERFACE_NAME,
            )
        };
        let id = &found.DeviceID;
        let end = id.iter().position(|c| *c == 0).unwrap_or(id.len());
        (ok != 0 && end > 0).then(|| String::from_utf16_lossy(&id[..end]))
    }

    /// 대부분 `Generic PnP Monitor`로만 나와 번호와 해상도로 보여 준다.
    pub fn names(_: &AppHandle) -> Vec<(f64, f64, String)> {
        Vec::new()
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod os {
    use tauri::AppHandle;

    pub fn key(_: &str) -> Option<String> {
        None
    }

    pub fn names(_: &AppHandle) -> Vec<(f64, f64, String)> {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn screen(key: &str, x: i32, scale: f64, primary: bool) -> Screen {
        let (at, size) = (PhysicalPosition::new(x, 0), PhysicalSize::new(1920, 1080));
        Screen {
            key: key.into(),
            name: None,
            primary,
            scale,
            at,
            size,
            area: (at, size),
        }
    }

    #[test]
    fn missing_monitor_falls_back_to_the_primary_one() {
        let screens = [screen("a", -1920, 1.0, false), screen("b", 0, 2.0, true)];
        let key = |wanted| pick(&screens, wanted).map(|screen| screen.key.as_str());
        assert_eq!(key("a"), Some("a"));
        assert_eq!(key(AUTO), Some("b"));
        assert_eq!(key("unplugged"), Some("b"));
        assert_eq!(pick(&[], "a"), None);
    }

    #[test]
    fn twin_monitors_are_numbered_from_the_left() {
        let mut screens = [
            screen("twin", 1920, 1.0, false),
            screen("other", 0, 1.0, true),
            screen("twin", -1920, 1.0, false),
            screen("twin", 3840, 1.0, false),
        ];
        line_up(&mut screens);
        let keys = screens.each_ref().map(|screen| screen.key.as_str());
        assert_eq!(keys, ["twin", "other", "twin (2)", "twin (3)"]);
        assert_eq!(screens[0].at.x, -1920);
        let first = t("모니터 1 · 1920×1080", "Display 1 · 1920×1080");
        assert_eq!(label(&screens, 0), first);
        let main = t(
            "모니터 2 · 1920×1080 (주 모니터)",
            "Display 2 · 1920×1080 (main)",
        );
        assert_eq!(label(&screens, 1), main);
        screens[2].name = Some("S27F350".into());
        assert_eq!(label(&screens, 2), "S27F350");
    }

    /// 배율이 2인 화면에 있는 창을 배율이 1인 화면으로 옮길 때 자리가 반으로 줄면 안 된다.
    #[test]
    fn moves_use_the_scale_of_the_target() {
        let target = screen("a", 1800, 1.0, false);
        let main = screen("b", 0, 2.0, true);
        let moved = |screen: &Screen| {
            screen.place(
                PhysicalPosition::new(1800, 500),
                PhysicalSize::new(1920, 84),
            )
        };
        let (at, size) = moved(&target);
        assert_eq!(at.to_logical::<f64>(1.0).x, 1800.0);
        assert_eq!(size.to_logical::<f64>(1.0).width, 1920.0);
        if cfg!(target_os = "macos") {
            assert_eq!(at.to_logical::<f64>(2.0).x, 1800.0);
            assert_eq!(moved(&main).0.to_logical::<f64>(1.0).x, 900.0);
        }
    }
}
