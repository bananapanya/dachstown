//! CPU, 메모리, 네트워크가 얼마나 바쁜지. 풍경이 쓰는 네 단계와 트레이 설명에 쓸 숫자만 낸다.

use serde::Serialize;
use std::time::{Duration, Instant};
use sysinfo::{Networks, System};

const EVERY: Duration = Duration::from_secs(5);

/// 0 한가함, 1 보통, 2 바쁨, 3 넘침.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Levels {
    pub cpu: u8,
    pub memory: u8,
    pub down: u8,
    pub up: u8,
}

pub struct Pc {
    /// 읽을 수 없는 PC에서는 없다. 그러면 풍경은 한가한 모습으로 남는다.
    source: Option<(System, Networks)>,
    read: Option<Instant>,
    /// CPU %, 메모리 %, 초당 받은 바이트, 초당 보낸 바이트.
    values: [f64; 4],
}

fn level(value: f64, steps: [f64; 3]) -> u8 {
    steps.iter().filter(|step| value >= **step).count() as u8
}

impl Pc {
    pub fn new() -> Self {
        Self {
            source: System::new().ok().zip(Networks::new().ok()),
            read: None,
            values: [0.0; 4],
        }
    }

    pub fn refresh(&mut self) {
        let elapsed = self.read.map(|at| at.elapsed());
        if elapsed.is_some_and(|elapsed| elapsed < EVERY) {
            return;
        }
        let Some((system, networks)) = &mut self.source else {
            return;
        };
        system.refresh_cpu_usage();
        system.refresh_memory();
        networks.refresh(true);
        self.read = Some(Instant::now());
        // 첫 번째는 비교할 앞 값이 없다. 오래 쉬었다면 그동안의 합이라 역시 쓰지 않는다.
        let Some(elapsed) = elapsed.filter(|elapsed| *elapsed < EVERY * 3) else {
            return;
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
        for (value, now) in self.values.iter_mut().zip(now) {
            *value = (*value + now) / 2.0;
        }
    }

    pub fn levels(&self) -> Levels {
        const NETWORK: [f64; 3] = [50e3, 1e6, 10e6];
        let [cpu, memory, down, up] = self.values;
        Levels {
            cpu: level(cpu, [15.0, 45.0, 80.0]),
            memory: level(memory, [50.0, 75.0, 90.0]),
            down: level(down, NETWORK),
            up: level(up, NETWORK),
        }
    }

    pub fn summary(&self) -> String {
        let [cpu, memory, down, up] = self.values;
        format!(
            "CPU {cpu:.0}% · 메모리 {memory:.0}% · ↓{:.1} ↑{:.1} MB/s",
            down / 1e6,
            up / 1e6
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_into_four_levels() {
        let steps = [15.0, 45.0, 80.0];
        assert_eq!(
            [0.0, 15.0, 79.9, 100.0].map(|v| level(v, steps)),
            [0, 1, 2, 3]
        );
    }
}
