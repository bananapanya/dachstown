//! Claude Code와 Codex가 남기는 파일을 읽어 마을이 쓰는 사실만 뽑는다.
//! 기록은 읽기만 하고, 프롬프트·코드·명령은 자료형에 담지 않는다. 세션과 프로젝트의 이름은 화면에 보여
//! 주기만 하고 저장하지 않는다.
//! 파일 형식 해석은 DachsTerm의 `crates/agent-monitor`(Apache-2.0)를 줄여 옮겼다.

pub mod claude;
pub mod codex;
pub mod files;
mod milestones;
pub mod process;
mod shell;

use files::Program;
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
    /// 모델이 토큰을 썼다. 끝의 값은 응답 ID의 해시다. Codex는 합계만 적어 어느 응답인지 모른다.
    Spent(Program, Tokens, Option<u64>),
    /// Codex가 알려 준 사용 한도.
    Limits(Limits),
}

/// 모델이 읽고 쓴 토큰.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Tokens {
    pub input: u64,
    pub output: u64,
    /// 캐시에서 다시 읽은 앞 대화. 요청마다 되풀이돼 수가 크므로 `input`에 넣지 않는다.
    pub cached: u64,
}

impl Tokens {
    pub fn add(&mut self, more: Self) {
        self.input += more.input;
        self.output += more.output;
        self.cached += more.cached;
    }

    fn since(self, before: Self) -> Self {
        Self {
            input: self.input.saturating_sub(before.input),
            output: self.output.saturating_sub(before.output),
            cached: self.cached.saturating_sub(before.cached),
        }
    }
}

/// 요금제의 사용 한도와 그것을 확인한 시각.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Limits {
    pub at: i64,
    pub windows: [Option<Window>; 2],
}

/// 한도 하나. 몇 분마다 새로 세는지, 몇 %를 썼는지, 언제 다시 0이 되는지.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Window {
    pub minutes: u32,
    pub used: u32,
    pub resets: i64,
}

/// 기록 파일 하나를 어디까지 읽었고 그때 무엇을 하던 중이었는지. 점수와 함께 저장한다.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Reading {
    pub offset: u64,
    #[serde(skip)]
    pub notices: Vec<Notice>,
    /// 턴을 마지막으로 제대로 끝낸 시각. 중단한 턴과 다른 세션이 시킨 턴은 아니다.
    #[serde(skip)]
    pub ended: i64,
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
    /// 토큰을 마지막으로 센 응답 (Claude Code). 응답 하나가 여러 줄로 나뉘어도 한 번만 센다.
    pub billed: u64,
    /// 이 세션이 지금까지 쓴 토큰 (Codex). 기록에는 언제나 합계가 적힌다.
    pub total: Tokens,
    /// 갈라낸 세션이 앞 세션의 기록을 다 베낀 시각 (Codex). 여기까지 적힌 토큰은 앞 세션이 쓴 것이다.
    pub copied: i64,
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
        if !self.side {
            self.ended = at;
        }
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

/// 말풍선에 다 들어가지 않는 긴 이름은 여기서 자른다.
const NAME: usize = 80;

/// 화면에 한 줄로 적을 이름. 빈 이름은 없는 것으로 친다.
fn title(name: &str) -> Option<String> {
    let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
    (!name.is_empty()).then(|| name.chars().take(NAME).collect())
}

/// 작업 폴더로 짐작한 프로젝트 이름. Claude Code가 만든 작업 트리면 원래 저장소의 이름이다.
fn project(folder: &str) -> Option<String> {
    let parts: Vec<&str> = folder
        .split(['/', '\\'])
        .filter(|part| !part.is_empty())
        .collect();
    let end = parts
        .windows(2)
        .position(|pair| pair == [".claude", "worktrees"])
        .unwrap_or(parts.len());
    title(parts[..end].last()?)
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
    fn names_the_project_after_its_folder() {
        let named = |folder| project(folder);
        assert_eq!(named("/Users/me/Work/town/").as_deref(), Some("town"));
        assert_eq!(named(r"C:\Work\my town").as_deref(), Some("my town"));
        let tree = "/Users/me/town/.claude/worktrees/brave-fox";
        assert_eq!(named(tree).as_deref(), Some("town"));
        assert_eq!(named("/"), None);
        assert_eq!(title(" 알림\n 기능 ").as_deref(), Some("알림 기능"));
        assert_eq!(title(&"가".repeat(200)).unwrap().chars().count(), NAME);
    }

    #[test]
    fn refuses_ids_that_could_reach_other_paths() {
        assert!(valid_id("fb0e2867-9915-431a-aeb5-a90b8b6c1192"));
        assert!(!valid_id("../x") && !valid_id("a b") && !valid_id(""));
    }
}
