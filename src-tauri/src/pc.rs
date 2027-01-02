//! CPU, 메모리, GPU, 네트워크가 얼마나 바쁜지. 풍경이 쓰는 네 단계와, 전광판과 트레이에 쓸 숫자를 낸다.

use crate::{gpu::Gpu, tongue::t};
use serde::Serialize;
use std::time::{Duration, Instant};
use sysinfo::{Networks, System};

const EVERY: Duration = Duration::from_secs(5);

/// 0 한가함, 1 보통, 2 바쁨, 3 넘침.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Levels {
    pub cpu: u8,
    pub memory: u8,
    pub gpu: Option<u8>,
    pub down: u8,
    pub up: u8,
    /// CPU %, 메모리 %, GPU %, 초당 받은 양과 보낸 양(0.1MB).
    pub now: (u32, u32, Option<u32>, u32, u32),
}

pub struct Pc {
    /// 읽을 수 없는 PC에서는 없다. 그러면 풍경은 한가한 모습으로 남는다.
    source: Option<(System, Networks)>,
    read: Option<Instant>,
    /// CPU %, 메모리 %, 초당 받은 바이트, 초당 보낸 바이트. 처음 재기 전에는 없다.
    values: Option<[f64; 4]>,
    gpu: Option<Gpu>,
    gpu_value: Option<f64>,
}

fn level(value: f64, steps: [f64; 3]) -> u8 {
    steps.iter().filter(|step| value >= **step).count() as u8
}

/// 앞 값과 평균을 내 튀는 것을 누른다. 앞 값이 없으면 잰 그대로다.
fn smooth(before: Option<f64>, now: f64) -> f64 {
    (before.unwrap_or(now) + now) / 2.0
}

impl Pc {
    pub fn new() -> Self {
        Self {
            source: System::new().ok().zip(Networks::new().ok()),
            read: None,
            values: None,
            gpu: Gpu::new(),
            gpu_value: None,
        }
    }

    pub fn refresh(&mut self) -> bool {
        let elapsed = self.read.map(|at| at.elapsed());
        if elapsed.is_some_and(|elapsed| elapsed < EVERY) {
            return false;
        }
        let Some((system, networks)) = &mut self.source else {
            return false;
        };
        system.refresh_cpu_usage();
        system.refresh_memory();
        networks.refresh(true);
        let gpu = self.gpu.as_mut().and_then(Gpu::read);
        self.read = Some(Instant::now());
        // 첫 번째는 비교할 앞 값이 없다. 오래 쉬었다면 그동안의 합이라 역시 쓰지 않는다.
        let Some(elapsed) = elapsed.filter(|elapsed| *elapsed < EVERY * 3) else {
            self.values = None;
            self.gpu_value = None;
            return false;
        };
        // 가상 어댑터가 같은 통신을 되풀이해 세므로 더하지 않고 가장 큰 것을 쓴다.
        let busiest = |bytes: fn(&sysinfo::NetworkData) -> u64| {
            let most = networks.values().map(bytes).max().unwrap_or(0);
            most as f64 / elapsed.as_secs_f64()
        };
        let memory = system.used_memory() as f64 / system.total_memory().max(1) as f64;
        let now = [
            f64::from(system.global_cpu_usage()),
            memory * 100.0,
            busiest(sysinfo::NetworkData::received),
            busiest(sysinfo::NetworkData::transmitted),
        ];
        self.values = Some(std::array::from_fn(|i| {
            smooth(self.values.map(|values| values[i]), now[i])
        }));
        self.gpu_value = gpu.map(|now| smooth(self.gpu_value, now));
        true
    }

    pub fn levels(&self) -> Option<Levels> {
        const NETWORK: [f64; 3] = [50e3, 1e6, 10e6];
        let [cpu, memory, down, up] = self.values?;
        Some(Levels {
            cpu: level(cpu, [15.0, 45.0, 80.0]),
            memory: level(memory, [50.0, 75.0, 90.0]),
            gpu: self.gpu_value.map(|gpu| level(gpu, [15.0, 45.0, 80.0])),
            down: level(down, NETWORK),
            up: level(up, NETWORK),
            now: (
                cpu.round() as u32,
                memory.round() as u32,
                self.gpu_value.map(|gpu| gpu.round() as u32),
                (down / 1e5).round() as u32,
                (up / 1e5).round() as u32,
            ),
        })
    }

    pub fn summary(&self) -> String {
        let Some([cpu, memory, down, up]) = self.values else {
            return t("PC 측정값 없음", "No computer sample").into();
        };
        let gpu = self
            .gpu_value
            .map_or(String::new(), |gpu| format!(" · GPU {gpu:.0}%"));
        format!(
            "CPU {cpu:.0}% · {} {memory:.0}%{gpu} · ↓{:.1} ↑{:.1} MB/s",
            t("메모리", "RAM"),
            down / 1e6,
            up / 1e6
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn distinguishes_a_missing_sample_from_zero_usage() {
        let mut pc = Pc {
            source: None,
            read: None,
            values: None,
            gpu: None,
            gpu_value: None,
        };
        assert_eq!(pc.levels(), None);
        pc.values = Some([0.0, 42.0, 120_000.0, 0.0]);
        assert_eq!(pc.levels().unwrap().now, (0, 42, None, 1, 0));
    }

    #[test]
    fn first_reading_is_shown_as_it_is() {
        assert_eq!(smooth(None, 60.0), 60.0);
        assert_eq!(smooth(Some(20.0), 60.0), 40.0);
    }

    #[test]
    fn splits_into_four_levels() {
        let steps = [15.0, 45.0, 80.0];
        assert_eq!(
            [0.0, 15.0, 79.9, 100.0].map(|v| level(v, steps)),
            [0, 1, 2, 3]
        );
    }
}
