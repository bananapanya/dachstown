//! Claude Code와 Codex가 남기는 파일을 읽어 마을이 쓰는 사실만 뽑는다.
//! 기록은 읽기만 하고, 프롬프트·코드·명령·폴더 이름은 자료형에 담지 않는다.
//! 파일 형식 해석은 DachsTerm의 `crates/agent-monitor`(Apache-2.0)를 줄여 옮겼다.

pub mod claude;
pub mod codex;
pub mod files;
mod milestones;
pub mod process;
mod shell;

pub use milestones::{Milestone, Notice};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// 도구 종류에 따른 일터.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Spot {
    Read,
    Edit,
    Run,
    Web,
    /// 서브에이전트를 부르는 도구.
    Play,
    Plaza,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Fact {
    Tool(Spot),
    /// 도구가 성공했다.
    Ok,
    /// 도구가 실패했다. 값은 연속 횟수.
    Error(u32),
    /// 도구를 쓴 턴이 정상 완료됐다. 값은 턴 ID의 해시.
    Turn(u64),
}

/// 기록 파일 하나를 어디까지 읽었고 그때 무엇을 하던 중이었는지. 점수와 함께 저장한다.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Reading {
    pub offset: u64,
    #[serde(skip)]
    pub notices: Vec<Notice>,
    #[serde(skip)]
    pending: BTreeMap<u64, Vec<Milestone>>,
    /// 아직 결과가 오지 않은 도구와 그것을 부른 응답.
    #[serde(skip)]
    calls: BTreeMap<u64, u64>,
    /// 마지막으로 실패한 도구를 부른 응답.
    #[serde(skip)]
    stumbled: Option<u64>,
    /// 이번 턴에 도구를 썼다.
    pub tool: bool,
    /// 턴이 끝나지 않았다.
    pub open: bool,
    /// 다른 세션이 부른 세션이라 점수를 세지 않는다 (Codex).
    pub side: bool,
    pub streak: u32,
    pub spot: Option<Spot>,
}

impl Reading {
    fn use_tool(&mut self, spot: Spot) -> Fact {
        self.tool = true;
        self.open = true;
        self.spot = Some(spot);
        Fact::Tool(spot)
    }

    /// 도구를 부른 응답을 기억한다. 한 응답에서 함께 부른 도구를 묶는 데 쓴다.
    fn call(&mut self, tool: Option<&str>, message: Option<&str>) {
        if let (Some(tool), Some(message)) = (tool, message) {
            self.calls.insert(hash(tool), hash(message));
        }
    }

    /// 한 응답에서 함께 부른 도구는 여럿이 실패해도 한 번 틀린 것이다.
    fn result(&mut self, tool: Option<&str>, failed: bool) -> Fact {
        let message = tool.and_then(|id| self.calls.remove(&hash(id)));
        if failed {
            if message.is_none() || message != self.stumbled {
                self.streak += 1;
            }
            self.stumbled = message;
            Fact::Error(self.streak)
        } else {
            self.streak = 0;
            self.stumbled = None;
            Fact::Ok
        }
    }

    /// 턴을 닫는다. 도구를 쓴 턴만 사실로 남긴다.
    fn finish(&mut self, id: &str, at: i64) -> Option<Fact> {
        let used = self.tool;
        self.drop_turn();
        if used && !self.side {
            self.notice(at, Milestone::Done, id);
            Some(Fact::Turn(hash(id)))
        } else {
            None
        }
    }

    fn drop_turn(&mut self) {
        self.pending.clear();
        self.calls.clear();
        self.stumbled = None;
        self.open = false;
        self.tool = false;
        self.spot = None;
        self.streak = 0;
    }
}

/// 기록 한 줄이 말하는 사실들과 그 시각(밀리초).
pub type Facts = Vec<(i64, Fact)>;

/// FNV-1a. 저장 파일에 남으므로 실행마다 같은 값이어야 한다.
pub fn hash(text: &str) -> u64 {
    text.bytes().fold(0xcbf2_9ce4_8422_2325, |h, b| {
        (h ^ u64::from(b)).wrapping_mul(0x0100_0000_01b3)
    })
}

/// 파일 이름을 만드는 데 쓰이므로 UUID 같은 글자만 받는다.
pub fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 64 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
}

/// `2026-12-03T12:34:56.789Z`를 밀리초로. 기록은 언제나 UTC로 쓴다.
pub fn parse_time(text: &str) -> Option<i64> {
    let b = text.as_bytes();
    if b.len() < 20 || !text.is_ascii() || b[10] != b'T' || !text.ends_with('Z') {
        return None;
    }
    let num = |from: usize, to: usize| -> Option<i64> { text[from..to].parse().ok() };
    let (year, month, day) = (num(0, 4)?, num(5, 7)?, num(8, 10)?);
    let (hour, minute, second) = (num(11, 13)?, num(14, 16)?, num(17, 19)?);
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let millis = if b[19] == b'.' {
        let digits: String = text[20..text.len() - 1].chars().take(3).collect();
        format!("{digits:0<3}").parse().ok()?
    } else {
        0
    };
    // 1970-01-01부터의 날수 (Howard Hinnant의 방법).
    let y = if month <= 2 { year - 1 } else { year };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let days = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    Some(((days * 24 + hour) * 60 + minute) * 60_000 + second * 1000 + millis)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_record_times() {
        assert_eq!(parse_time("1970-01-01T00:00:00.000Z"), Some(0));
        assert_eq!(
            parse_time("2026-12-03T12:34:56.789Z"),
            Some(1_796_301_296_789)
        );
        assert_eq!(parse_time("2026-12-03T12:34:56Z"), Some(1_796_301_296_000));
        assert_eq!(parse_time("2026-12-03 12:34:56"), None);
        assert_eq!(parse_time("한글이 섞인 이상한 시각 값Z"), None);
    }

    #[test]
    fn refuses_ids_that_could_reach_other_paths() {
        assert!(valid_id("fb0e2867-9915-431a-aeb5-a90b8b6c1192"));
        assert!(!valid_id("../x") && !valid_id("a b") && !valid_id(""));
    }
}
