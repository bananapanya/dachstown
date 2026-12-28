//! 띠는 클릭을 통과시키느라 마우스가 올라와도 모른다. 마우스가 띠 위에 있는 동안만 자리를 화면에 알려
//! 준다. 클릭은 열 수 있는 닥스 위가 아니면 그대로 뒤의 창으로 간다(`door.rs`). 다만 macOS는 바탕화면을
//! 누르면 창을 모두 치우므로, 땅 뒤에 바탕화면뿐이면 띠가 클릭을 받는다. 보통 창은 화면이 스스로 안다(`main.ts`).

use crate::{Shared, door, frame, monitors::Screen};
use std::{sync::atomic::Ordering, time::Duration};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};

const FOLLOW: Duration = Duration::from_millis(120);
/// 띠 안에서는 닥스에 올라오자마자 눌러도 놓치지 않게 더 자주 본다.
const CLOSE: Duration = Duration::from_millis(40);
const REST: Duration = Duration::from_secs(1);

/// 띠가 차지한 자리. 마우스 자리와 같은 좌표로 적는다.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Area {
    left: f64,
    top: f64,
    width: f64,
    height: f64,
    /// 하늘만 있는 위쪽의 높이.
    sky: f64,
    /// 화면(CSS)의 1픽셀이 이 좌표로 얼마인지.
    unit: f64,
}

impl Area {
    /// `sky`는 띠에서 하늘만 있는 위쪽의 비율.
    pub fn new(
        screen: &Screen,
        at: PhysicalPosition<i32>,
        size: PhysicalSize<u32>,
        sky: f64,
    ) -> Self {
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
            sky: f64::from(size.height) / scale * sky,
            unit,
        }
    }

    /// 띠의 왼쪽 위에서 잰 CSS 픽셀. 띠 밖이면 없다.
    fn inside(&self, (x, y): (f64, f64)) -> Option<(f64, f64)> {
        let (x, y) = (x - self.left, y - self.top);
        ((0.0..self.width).contains(&x) && (0.0..self.height).contains(&y))
            .then_some((x / self.unit, y / self.unit))
    }

    /// 하늘이 아니라 땅과 집이 있는 자리인지. 하늘로는 바탕화면의 아이콘이 비쳐 클릭을 막지 않는다.
    #[cfg_attr(not(target_os = "macos"), allow(dead_code))]
    fn ground(&self, at: (f64, f64)) -> bool {
        self.inside(at).is_some() && at.1 - self.top >= self.sky
    }
}

/// 끝나지 않는다. 따라갈 띠가 없으면 거의 쉰다.
pub fn watch(app: &AppHandle) {
    let shared = app.state::<Shared>();
    let mut last = None;
    loop {
        let area = *shared.strip.lock().unwrap();
        let at = area.and_then(|_| os::cursor());
        let now = area.zip(at).and_then(|(area, at)| area.inside(at));
        if now != last {
            let _ = app.emit_to(frame::STRIP, "pointer", now);
            // 화면이 멈췄더라도 띠가 클릭을 계속 가로막지 않게 한다.
            if now.is_none() {
                shared.bare.store(false, Ordering::Relaxed);
                shared.open.store(false, Ordering::Relaxed);
                door::catch(app, false);
            }
            last = now;
        }
        // 마우스가 가만히 있어도 뒤의 창은 바뀐다.
        #[cfg(target_os = "macos")]
        if now.is_some()
            && let Some((area, at)) = area.zip(at)
        {
            os::guard(app, at, area.ground(at));
        }
        std::thread::sleep(match (now, area) {
            (Some(_), _) => CLOSE,
            (None, Some(_)) => FOLLOW,
            (None, None) => REST,
        });
    }
}

#[cfg(target_os = "macos")]
mod os {
    use super::{AppHandle, Manager, Ordering, Shared, door, frame};
    use objc2::MainThreadMarker;
    use objc2_app_kit::{NSEvent, NSWindow};
    use objc2_core_foundation::{CFArray, CFDictionary, CFNumber, CFRetained, CFString, CFType};
    use objc2_core_graphics::{
        CGDisplayBounds, CGMainDisplayID, CGWindowLevelForKey, CGWindowLevelKey,
        CGWindowListCopyWindowInfo, CGWindowListOption, kCGWindowLayer,
    };
    use objc2_foundation::NSPoint;

    pub fn cursor() -> Option<(f64, f64)> {
        // AppKit은 주 모니터의 왼쪽 아래를 원점으로 위쪽을 잰다.
        let height = CGDisplayBounds(CGMainDisplayID()).size.height;
        let at = NSEvent::mouseLocation();
        Some((at.x, height - at.y))
    }

    /// 땅 뒤에 바탕화면뿐이면 띠가 클릭을 받게 한다. `door::aim`과 섞이지 않게 메인 스레드에서 정한다.
    pub fn guard(app: &AppHandle, at: (f64, f64), ground: bool) {
        let target = app.clone();
        let _ = app.run_on_main_thread(move || {
            let shared = target.state::<Shared>();
            let bare = ground && desktop(&target, at).unwrap_or(false);
            if shared.bare.swap(bare, Ordering::Relaxed) != bare {
                door::catch(&target, bare || shared.open.load(Ordering::Relaxed));
            }
        });
    }

    /// 띠가 없다면 이 자리의 클릭을 바탕화면이 받는지.
    fn desktop(app: &AppHandle, (x, y): (f64, f64)) -> Option<bool> {
        let main = MainThreadMarker::new()?;
        let strip = app.get_webview_window(frame::STRIP)?;
        // SAFETY: Tauri가 만든 살아 있는 NSWindow이고, 빌린 동안 `strip`이 붙들고 있다.
        let strip = unsafe { &*strip.ns_window().ok()?.cast::<NSWindow>() };
        let height = CGDisplayBounds(CGMainDisplayID()).size.height;
        let behind = NSWindow::windowNumberAtPoint_belowWindowWithWindowNumber(
            NSPoint::new(x, height - y),
            strip.windowNumber(),
            main,
        );
        let id = u32::try_from(behind).ok().filter(|id| *id != 0)?;
        let list = CGWindowListCopyWindowInfo(CGWindowListOption::OptionIncludingWindow, id)?;
        // SAFETY: 창마다 이름과 값을 적은 사전이 든 배열을 돌려주는 함수다.
        let list =
            unsafe { CFRetained::cast_unchecked::<CFArray<CFDictionary<CFString, CFType>>>(list) };
        // SAFETY: CoreGraphics가 늘 두는 상수다.
        let layer = list.get(0)?.get(unsafe { kCGWindowLayer })?;
        let layer = layer.downcast_ref::<CFNumber>()?.as_i32()?;
        // 아이콘을 담은 창이 바탕화면을 덮고, 배경 그림은 그보다 아래에 있다. 위젯은 더 위에 있다.
        Some(layer <= CGWindowLevelForKey(CGWindowLevelKey::DesktopIconWindowLevelKey))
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
            sky: 26.0,
            unit: 2.0,
        };
        assert_eq!(area.inside((-100.0, 800.0)), Some((0.0, 0.0)));
        assert_eq!(area.inside((0.0, 850.0)), Some((50.0, 25.0)));
        assert_eq!(area.inside((900.0, 850.0)), None);
        assert_eq!(area.inside((0.0, 799.0)), None);
        assert!(area.ground((0.0, 826.0)) && !area.ground((0.0, 825.0)));
        assert!(!area.ground((900.0, 850.0)));
    }
}
