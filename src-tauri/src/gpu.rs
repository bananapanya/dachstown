//! GPU 사용률(%). 읽을 수 없는 PC에서는 `None`이다.

#[cfg(windows)]
pub use windows::Gpu;

/// `pid_…_luid_…_eng_0_engtype_3D`에서 프로세스를 뗀 엔진 이름.
#[cfg_attr(not(windows), allow(dead_code))]
fn engine(name: &str) -> &str {
    name.find("luid").map_or(name, |at| &name[at..])
}

/// 작업 관리자처럼 엔진마다 프로세스 몫을 더하고, 가장 바쁜 엔진을 쓴다.
#[cfg_attr(not(windows), allow(dead_code))]
fn busiest(parts: impl Iterator<Item = (String, f64)>) -> Option<f64> {
    let mut engines = std::collections::HashMap::<String, f64>::new();
    for (name, value) in parts {
        *engines.entry(engine(&name).to_owned()).or_default() += value;
    }
    engines.into_values().reduce(f64::max).map(|v| v.min(100.0))
}

#[cfg(windows)]
mod windows {
    use windows_sys::{
        Win32::System::Performance::{
            PDH_FMT_COUNTERVALUE_ITEM_W, PDH_FMT_DOUBLE, PDH_HCOUNTER, PDH_HQUERY, PDH_MORE_DATA,
            PdhAddEnglishCounterW, PdhCloseQuery, PdhCollectQueryData,
            PdhGetFormattedCounterArrayW, PdhOpenQueryW,
        },
        w,
    };

    /// 모든 제조사의 GPU를 관리자 권한 없이 읽는 성능 카운터.
    pub struct Gpu {
        query: PDH_HQUERY,
        counter: PDH_HCOUNTER,
    }

    // SAFETY: 핸들은 만든 스레드에 묶이지 않으며, 한 번에 한 스레드만 쓴다.
    unsafe impl Send for Gpu {}

    impl Gpu {
        pub fn new() -> Option<Self> {
            let mut gpu = Self {
                query: std::ptr::null_mut(),
                counter: std::ptr::null_mut(),
            };
            // SAFETY: 포인터는 모두 지역 변수이고, 연 쿼리는 `Drop`에서 닫는다.
            unsafe {
                if PdhOpenQueryW(std::ptr::null(), 0, &mut gpu.query) != 0 {
                    return None;
                }
                let path = w!("\\GPU Engine(*)\\Utilization Percentage");
                if PdhAddEnglishCounterW(gpu.query, path, 0, &mut gpu.counter) != 0 {
                    return None;
                }
                PdhCollectQueryData(gpu.query);
            }
            Some(gpu)
        }

        /// 지난번에 부른 뒤로의 평균.
        pub fn read(&mut self) -> Option<f64> {
            let (mut size, mut count) = (0u32, 0u32);
            // SAFETY: 첫 호출이 알려 준 크기만큼 잡은 버퍼에 받고, 이름은 그 버퍼 안을 가리킨다.
            unsafe {
                if PdhCollectQueryData(self.query) != 0 {
                    return None;
                }
                let none = std::ptr::null_mut();
                if PdhGetFormattedCounterArrayW(
                    self.counter,
                    PDH_FMT_DOUBLE,
                    &mut size,
                    &mut count,
                    none,
                ) != PDH_MORE_DATA
                {
                    return None;
                }
                let mut buffer = vec![0u64; (size as usize).div_ceil(8)];
                let items = buffer.as_mut_ptr().cast::<PDH_FMT_COUNTERVALUE_ITEM_W>();
                if PdhGetFormattedCounterArrayW(
                    self.counter,
                    PDH_FMT_DOUBLE,
                    &mut size,
                    &mut count,
                    items,
                ) != 0
                {
                    return None;
                }
                let items = std::slice::from_raw_parts(items, count as usize);
                super::busiest(
                    items
                        .iter()
                        .filter(|i| i.FmtValue.CStatus <= 1)
                        .map(|item| {
                            let length = (0..).take_while(|n| *item.szName.add(*n) != 0).count();
                            let name = std::slice::from_raw_parts(item.szName, length);
                            (
                                String::from_utf16_lossy(name),
                                item.FmtValue.Anonymous.doubleValue,
                            )
                        }),
                )
            }
        }
    }

    impl Drop for Gpu {
        fn drop(&mut self) {
            // SAFETY: `new`가 연 쿼리다.
            unsafe { PdhCloseQuery(self.query) };
        }
    }
}

/// macOS에는 공개된 함수가 없어 `ioreg`가 보여 주는 값을 읽는다.
#[cfg(not(windows))]
pub struct Gpu;

#[cfg(not(windows))]
impl Gpu {
    pub fn new() -> Option<Self> {
        Some(Self)
    }

    pub fn read(&mut self) -> Option<f64> {
        let output = std::process::Command::new("/usr/sbin/ioreg")
            .args(["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"])
            .output()
            .ok()?;
        utilization(&String::from_utf8_lossy(&output.stdout))
    }
}

#[cfg_attr(windows, allow(dead_code))]
fn utilization(text: &str) -> Option<f64> {
    text.split("\"Device Utilization %\"=")
        .skip(1)
        .filter_map(|rest| {
            let end = rest.find(|c: char| !c.is_ascii_digit())?;
            rest[..end].parse().ok()
        })
        .reduce(f64::max)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_up_processes_and_picks_the_busiest_engine() {
        let part = |name: &str, value| (name.to_owned(), value);
        let parts = [
            part("pid_1_luid_0x0_0x1_phys_0_eng_0_engtype_3D", 30.0),
            part("pid_2_luid_0x0_0x1_phys_0_eng_0_engtype_3D", 25.0),
            part("pid_1_luid_0x0_0x1_phys_0_eng_5_engtype_VideoDecode", 40.0),
        ];
        assert_eq!(busiest(parts.into_iter()), Some(55.0));
        assert_eq!(busiest(std::iter::empty()), None);
    }

    #[test]
    fn finds_the_number_in_ioreg() {
        let text = r#""PerformanceStatistics" = {"Tiler Utilization %"=3,"Device Utilization %"=17,"x"=1}"#;
        assert_eq!(utilization(text), Some(17.0));
        assert_eq!(utilization("없음"), None);
    }

    /// GPU가 없는 PC에서는 `None`이어도 된다.
    #[test]
    fn reads_this_pc() {
        let Some(mut gpu) = Gpu::new() else { return };
        std::thread::sleep(std::time::Duration::from_millis(1100));
        let value = gpu.read();
        println!("GPU {value:?}");
        assert!(value.is_none_or(|v| (0.0..=100.0).contains(&v)));
    }
}
