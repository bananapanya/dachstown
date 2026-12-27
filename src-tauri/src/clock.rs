//! 이 컴퓨터의 시간대로 본 날짜와 시각.

/// 년, 월, 일, 시, 분, 초.
pub type Local = [u32; 6];

/// `2026-12-27`. 이름순으로 늘어놓으면 날짜순이다.
pub fn day(at: i64) -> String {
    let [year, month, day, ..] = local(at);
    format!("{year:04}-{month:02}-{day:02}")
}

#[cfg(unix)]
pub fn local(at: i64) -> Local {
    // SAFETY: `tm`은 0으로 채워도 되는 구조체이고, 두 포인터 모두 부르는 동안 살아 있다.
    let tm = unsafe {
        let mut tm: libc::tm = std::mem::zeroed();
        libc::localtime_r(&at.div_euclid(1000), &mut tm);
        tm
    };
    [
        tm.tm_year + 1900,
        tm.tm_mon + 1,
        tm.tm_mday,
        tm.tm_hour,
        tm.tm_min,
        tm.tm_sec,
    ]
    .map(|n| n.max(0) as u32)
}

#[cfg(windows)]
pub fn local(at: i64) -> Local {
    use windows_sys::Win32::{
        Foundation::{FILETIME, SYSTEMTIME},
        System::Time::{FileTimeToSystemTime, SystemTimeToTzSpecificLocalTimeEx},
    };
    // Windows는 1601년부터 100나노초씩 센다.
    let ticks = ((at + 11_644_473_600_000) * 10_000).max(0) as u64;
    let file = FILETIME {
        dwLowDateTime: ticks as u32,
        dwHighDateTime: (ticks >> 32) as u32,
    };
    // SAFETY: `SYSTEMTIME`은 0으로 채워도 되고, 시간대를 비우면 지금 시간대를 쓴다.
    let time = unsafe {
        let mut utc: SYSTEMTIME = std::mem::zeroed();
        FileTimeToSystemTime(&file, &mut utc);
        let mut local = utc;
        SystemTimeToTzSpecificLocalTimeEx(std::ptr::null(), &utc, &mut local);
        local
    };
    [
        time.wYear,
        time.wMonth,
        time.wDay,
        time.wHour,
        time.wMinute,
        time.wSecond,
    ]
    .map(u32::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_the_local_day() {
        // 시간대가 달라도 하루 넘게 어긋나지 않는다.
        let noon = 1_798_372_800_000; // 2026-12-27T12:00:00Z
        assert!(["2026-12-27", "2026-12-28"].contains(&day(noon).as_str()));
        let [year, month, _, hour, minute, second] = local(noon);
        assert_eq!((year, month, second), (2026, 12, 0));
        assert!(hour < 24 && minute < 60);
        assert_ne!(day(noon), day(noon + 2 * 86_400_000));
    }
}
