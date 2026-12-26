//! 세션 파일이 가리키는 프로세스가 아직 살아 있는지.

/// 번호를 물려받은 다른 프로세스는 세션보다 한참 뒤에 시작했다. 파일을 쓰기까지의 틈으로 1분을 준다.
#[cfg_attr(not(windows), allow(dead_code))]
fn taken_over(session_started: Option<i64>, process_started: i64) -> bool {
    session_started.is_some_and(|at| process_started > at + 60_000)
}

#[cfg(windows)]
pub fn alive(pid: u32, started: Option<i64>) -> bool {
    use windows_sys::Win32::{
        Foundation::{CloseHandle, FILETIME, STILL_ACTIVE},
        System::Threading::{
            GetExitCodeProcess, GetProcessTimes, OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION,
        },
    };
    const EPOCH_DIFFERENCE_MS: i64 = 11_644_473_600_000;
    // SAFETY: 핸들은 확인하고 쓰며 모든 경로에서 닫는다. 나머지 포인터는 지역 변수다.
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return false;
        }
        let mut code = 0u32;
        let running = GetExitCodeProcess(handle, &mut code) != 0 && code == STILL_ACTIVE as u32;
        let mut times: [FILETIME; 4] = std::mem::zeroed();
        let [created, exited, kernel, user] = &mut times;
        let known = GetProcessTimes(handle, created, exited, kernel, user) != 0;
        let ticks = (u64::from(created.dwHighDateTime) << 32) | u64::from(created.dwLowDateTime);
        CloseHandle(handle);
        running && !(known && taken_over(started, (ticks / 10_000) as i64 - EPOCH_DIFFERENCE_MS))
    }
}

#[cfg(not(windows))]
pub fn alive(pid: u32, _started: Option<i64>) -> bool {
    let Ok(pid) = libc::pid_t::try_from(pid) else {
        return false;
    };
    // SAFETY: 신호 0은 아무것도 보내지 않고 있는지만 묻는다.
    pid > 0
        && (unsafe { libc::kill(pid, 0) } == 0
            || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_this_process_and_reused_ids() {
        assert!(alive(std::process::id(), None));
        assert!(taken_over(Some(0), 60_001) && !taken_over(Some(0), 60_000));
        assert!(!taken_over(None, i64::MAX));
        #[cfg(windows)]
        assert!(!alive(std::process::id(), Some(0)));
    }
}
