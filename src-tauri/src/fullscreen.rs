//! 주 모니터를 가득 채운 앱(게임, 발표, 영상)이 앞에 있는지 본다.

#[cfg(windows)]
pub fn active() -> bool {
    use windows_sys::Win32::{
        Foundation::RECT,
        Graphics::Gdi::{
            GetMonitorInfoW, MONITOR_DEFAULTTONEAREST, MONITORINFO, MonitorFromWindow,
        },
        UI::WindowsAndMessaging::{
            GWL_STYLE, GetClassNameW, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect,
            WS_CAPTION,
        },
    };
    const PRIMARY: u32 = 1;
    unsafe {
        let window = GetForegroundWindow();
        if window.is_null() {
            return false;
        }
        // 바탕 화면도 모니터를 가득 채운다.
        let mut name = [0u16; 32];
        let length = GetClassNameW(window, name.as_mut_ptr(), name.len() as i32).max(0) as usize;
        if ["Progman", "WorkerW"].contains(&String::from_utf16_lossy(&name[..length]).as_str()) {
            return false;
        }
        // 제목 표시줄이 있으면 최대화한 보통 창이다.
        if GetWindowLongPtrW(window, GWL_STYLE) as u32 & WS_CAPTION == WS_CAPTION {
            return false;
        }
        let mut rect: RECT = std::mem::zeroed();
        let mut info: MONITORINFO = std::mem::zeroed();
        info.cbSize = size_of::<MONITORINFO>() as u32;
        if GetWindowRect(window, &mut rect) == 0
            || GetMonitorInfoW(
                MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST),
                &mut info,
            ) == 0
        {
            return false;
        }
        let m = info.rcMonitor;
        info.dwFlags & PRIMARY != 0
            && rect.left <= m.left
            && rect.top <= m.top
            && rect.right >= m.right
            && rect.bottom >= m.bottom
    }
}

/// macOS의 전체 화면은 별도 공간이고, 띠는 `stay_out`으로 그 공간에 들어가지 않아 숨길 일이 없다.
#[cfg(not(windows))]
pub fn active() -> bool {
    false
}

/// 모든 데스크탑에 나오는 창은 전체 화면 앱도 덮으므로 그 공간에서만 뺀다. 메인 스레드에서 불러야 한다.
#[cfg(target_os = "macos")]
pub fn stay_out(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior};
    // SAFETY: Tauri가 만든 살아 있는 NSWindow이고, 빌린 동안 `window`가 붙들고 있다.
    let window = unsafe { &*window.ns_window()?.cast::<NSWindow>() };
    window.setCollectionBehavior(
        window.collectionBehavior() | NSWindowCollectionBehavior::FullScreenNone,
    );
    Ok(())
}

#[cfg(not(target_os = "macos"))]
pub fn stay_out(_: &tauri::WebviewWindow) -> tauri::Result<()> {
    Ok(())
}
