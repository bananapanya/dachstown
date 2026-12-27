//! 세션 파일이 가리키는 프로세스가 아직 살아 있는지.

use std::path::PathBuf;
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

/// `pid`와, 그것을 켠 프로그램들의 실행 파일. 가까운 것부터 몇 개만 본다.
pub fn programs(pid: u32) -> Vec<PathBuf> {
    let Ok(mut system) = System::new() else {
        return Vec::new();
    };
    let mut programs = Vec::new();
    let mut next = Some(Pid::from_u32(pid));
    while let Some(pid) = next.filter(|_| programs.len() < 6) {
        let exe = ProcessRefreshKind::nothing().with_exe(UpdateKind::Always);
        system.refresh_processes_specifics(ProcessesToUpdate::Some(&[pid]), true, exe);
        let Some(process) = system.process(pid) else {
            break;
        };
        programs.push(process.exe().map_or_else(PathBuf::new, PathBuf::from));
        next = process.parent();
    }
    programs
}

/// 번호를 물려받은 다른 프로세스는 세션보다 한참 뒤에 시작했다. 파일을 쓰기까지의 틈으로 1분을 준다.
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

/// 프로세스가 시작한 시각(ms). `proc_pidinfo`는 다른 사용자의 프로세스를 알려 주지 않아 sysctl로 묻는다.
#[cfg(not(windows))]
fn process_started(pid: libc::pid_t) -> Option<i64> {
    /// libc에 없는 `kinfo_proc`(648바이트). 맨 앞이 시작 시각이고 나머지는 쓰지 않는다.
    #[repr(C)]
    struct Info {
        started: libc::timeval,
        _rest: [u8; 632],
    }
    let mut name = [libc::CTL_KERN, libc::KERN_PROC, libc::KERN_PROC_PID, pid];
    let mut size = size_of::<Info>();
    // SAFETY: 0으로 채워도 되는 값뿐이고, 커널은 `size`를 넘겨 쓰지 않는다.
    let (info, result) = unsafe {
        let mut info: Info = std::mem::zeroed();
        let result = libc::sysctl(
            name.as_mut_ptr(),
            name.len() as libc::c_uint,
            (&raw mut info).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        );
        (info, result)
    };
    (result == 0 && size == size_of::<Info>())
        .then(|| info.started.tv_sec * 1000 + i64::from(info.started.tv_usec) / 1000)
}

#[cfg(not(windows))]
pub fn alive(pid: u32, started: Option<i64>) -> bool {
    let Ok(pid) = libc::pid_t::try_from(pid) else {
        return false;
    };
    // SAFETY: 신호 0은 아무것도 보내지 않고 있는지만 묻는다.
    let running = pid > 0
        && (unsafe { libc::kill(pid, 0) } == 0
            || std::io::Error::last_os_error().raw_os_error() == Some(libc::EPERM));
    running && !process_started(pid).is_some_and(|at| taken_over(started, at))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_what_started_this_process() {
        let programs = programs(std::process::id());
        assert_eq!(programs[0], std::env::current_exe().unwrap());
        assert!(programs.len() > 1);
        assert!(super::programs(u32::MAX - 1).is_empty());
    }

    #[test]
    fn knows_this_process_and_reused_ids() {
        assert!(alive(std::process::id(), None));
        assert!(taken_over(Some(0), 60_001) && !taken_over(Some(0), 60_000));
        assert!(!taken_over(None, i64::MAX));
        assert!(!alive(std::process::id(), Some(0)));
        let now = std::time::UNIX_EPOCH.elapsed().unwrap().as_millis() as i64;
        assert!(alive(std::process::id(), Some(now)));
        // 다른 사용자(root)의 프로세스가 물려받은 번호도 가려낸다.
        #[cfg(not(windows))]
        assert!(alive(1, None) && !alive(1, Some(0)));
    }
}
