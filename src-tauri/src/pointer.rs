//! 띠는 클릭을 통과시키느라 마우스가 올라와도 모른다. 마우스가 띠 위에 있는 동안만 자리를 화면에 알려
//! 준다. 클릭은 열 수 있는 닥스 위가 아니면 그대로 뒤의 창으로 간다(`door.rs`). 보통 창은 화면이 스스로
//! 안다(`main.ts`).

use crate::{Shared, door, frame, monitors::Screen};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};

const FOLLOW: Duration = Duration::from_millis(120);
const REST: Duration = Duration::from_secs(1);

/// 띠가 차지한 자리. 마우스 자리와 같은 좌표로 적는다.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Area {
    left: f64,
    top: f64,
    width: f64,
    height: f64,
    /// 화면(CSS)의 1픽셀이 이 좌표로 얼마인지.
    unit: f64,
}

impl Area {
    pub fn new(screen: &Screen, at: PhysicalPosition<i32>, size: PhysicalSize<u32>) -> Self {
        // macOS의 마우스 자리는 배율을 곱하기 전의 값이고, 모니터 자리는 그 모니터의 배율을 곱한 값이다.
        let (scale, unit) = if cfg!(target_os = "macos") {
            (screen.scale, 1.0)
        } else {
            (1.0, screen.scale)
        };
        Self {
            left: f64::from(at.x) / scale,
            top: f64::from(at.y) / scale,
            width: f64::from(size.width) / scale,
            height: f64::from(size.height) / scale,
            unit,
        }
    }

    /// 띠의 왼쪽 위에서 잰 CSS 픽셀. 띠 밖이면 없다.
    fn inside(&self, (x, y): (f64, f64)) -> Option<(f64, f64)> {
        let (x, y) = (x - self.left, y - self.top);
        ((0.0..self.width).contains(&x) && (0.0..self.height).contains(&y))
            .then_some((x / self.unit, y / self.unit))
    }
}

/// 끝나지 않는다. 볼 닥스가 없으면 거의 쉰다.
pub fn watch(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let mut last = None;
    loop {
        let area = *shared.strip.lock().unwrap();
        let now = area.and_then(|area| area.inside(os::cursor()?));
        if now != last {
            let _ = app.emit_to(frame::STRIP, "pointer", now);
            // 화면이 멈췄더라도 띠가 클릭을 계속 가로막지 않게 한다.
            if now.is_none() {
                door::catch(app, false);
            }
            last = now;
        }
        std::thread::sleep(if area.is_some() { FOLLOW } else { REST });
    }
}

#[cfg(target_os = "macos")]
mod os {
    use objc2_app_kit::NSEvent;
    use objc2_core_graphics::{CGDisplayBounds, CGMainDisplayID};

    pub fn cursor() -> Option<(f64, f64)> {
        // AppKit은 주 모니터의 왼쪽 아래를 원점으로 위쪽을 잰다.
        let height = CGDisplayBounds(CGMainDisplayID()).size.height;
        let at = NSEvent::mouseLocation();
        Some((at.x, height - at.y))
    }
}

#[cfg(windows)]
mod os {
    use windows_sys::Win32::{Foundation::POINT, UI::WindowsAndMessaging::GetCursorPos};

    pub fn cursor() -> Option<(f64, f64)> {
        let mut at = POINT { x: 0, y: 0 };
        // SAFETY: `at`은 부르는 동안 살아 있다. 화면이 잠겨 있으면 실패한다.
        let found = unsafe { GetCursorPos(&mut at) } != 0;
        found.then_some((f64::from(at.x), f64::from(at.y)))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_pointer_only_inside_the_strip() {
        let area = Area {
            left: -100.0,
            top: 800.0,
            width: 1000.0,
            height: 126.0,
            unit: 2.0,
        };
        assert_eq!(area.inside((-100.0, 800.0)), Some((0.0, 0.0)));
        assert_eq!(area.inside((0.0, 850.0)), Some((50.0, 25.0)));
        assert_eq!(area.inside((900.0, 850.0)), None);
        assert_eq!(area.inside((0.0, 799.0)), None);
    }
}
