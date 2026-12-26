//! 점수 장부. 점수와 기록을 읽은 위치를 한 파일에 함께 저장해, 언제 꺼져도 둘이 어긋나지 않는다.

use crate::agents::{Fact, Facts, Reading, Spot};
use serde::{Deserialize, Serialize};
use std::{
    collections::{BTreeMap, VecDeque},
    fs, io,
    path::PathBuf,
};

/// 이어받은 세션은 앞 기록을 통째로 베껴 가므로, 파일이 달라도 같은 턴은 한 번만 센다.
const SEEN: usize = 2048;

/// 지난 시대에 가장 많이 한 일에 따라 마을이 걷는 길. 학문, 장인, 공업, 무역이다.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Path {
    #[default]
    Read,
    Edit,
    Run,
    Web,
}

impl Path {
    pub fn name(self) -> &'static str {
        match self {
            Self::Read => "학문의 길",
            Self::Edit => "장인의 길",
            Self::Run => "공업의 길",
            Self::Web => "무역의 길",
        }
    }
}

/// 명령은 읽기나 편집보다 훨씬 자주 쓰므로, 흔한 만큼 덜 쳐서 견준다.
const PATHS: [(Path, Spot, u32); 4] = [
    (Path::Read, Spot::Read, 5),
    (Path::Edit, Spot::Edit, 8),
    (Path::Run, Spot::Run, 1),
    (Path::Web, Spot::Web, 16),
];

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Ledger {
    /// 처음 실행한 시각. 이보다 앞선 턴은 세지 않는다.
    pub since: i64,
    pub points: u32,
    /// 건물이 따라온 점수. 부서진 것을 다 고칠 때까지 새 건물은 기다린다.
    pub built: u32,
    pub damage: u32,
    pub trophies: u32,
    /// 다음 큰 침공 시각.
    pub raid: i64,
    /// 지금 문명이 시작된 점수. `points`는 줄지 않고, 시대는 여기서부터 센다.
    pub base: u32,
    /// 앞서 끝난 문명의 수.
    pub past: u32,
    /// 세상의 끝이 시작된 시각.
    pub doom: Option<i64>,
    pub path: Path,
    /// 갈림길을 마지막으로 정한 시대와 그때의 도구 사용 횟수.
    era: usize,
    marks: BTreeMap<Spot, u32>,
    /// 일터별 도구 사용 횟수.
    pub tools: BTreeMap<Spot, u32>,
    seen: VecDeque<u64>,
    /// 기록 파일(경로의 해시)마다 읽은 위치.
    pub files: BTreeMap<String, Reading>,
}

impl Ledger {
    pub fn new(now: i64) -> Self {
        Self {
            since: now,
            ..Self::default()
        }
    }

    /// 시대가 바뀌었으면 지난 시대에 한 일로 갈림길을 정한다.
    pub fn choose_path(&mut self, era: usize) {
        if era == self.era {
            return;
        }
        let used = |spot: &Spot| {
            let count = |tools: &BTreeMap<Spot, u32>| tools.get(spot).copied().unwrap_or(0);
            count(&self.tools).saturating_sub(count(&self.marks))
        };
        let score = |&(_, spot, weight): &(Path, Spot, u32)| used(&spot).saturating_mul(weight);
        if let Some(best) = PATHS
            .iter()
            .max_by_key(|p| score(p))
            .filter(|p| score(p) > 0)
        {
            self.path = best.0;
        }
        self.era = era;
        self.marks = self.tools.clone();
    }

    /// 세상이 끝나고 구석기로 돌아간다. 쌓은 점수는 그대로 두고 문명만 새로 센다.
    pub fn restart(&mut self) {
        self.base = self.points;
        self.built = self.points;
        self.damage = 0;
        self.trophies = 0;
        self.past += 1;
        self.doom = None;
        self.era = 0;
        self.marks = self.tools.clone();
    }

    /// 새로 읽은 사실로 점수를 매긴다.
    pub fn count(&mut self, facts: &Facts) {
        for (at, fact) in facts {
            if *at < self.since {
                continue;
            }
            match fact {
                Fact::Tool(spot) => *self.tools.entry(*spot).or_default() += 1,
                Fact::Turn(id) if !self.seen.contains(id) => {
                    self.seen.push_back(*id);
                    if self.seen.len() > SEEN {
                        self.seen.pop_front();
                    }
                    self.points += 1;
                    self.damage = self.damage.saturating_sub(1);
                }
                _ => {}
            }
        }
        if self.damage == 0 {
            self.built = self.points;
        }
    }
}

pub struct Store {
    path: PathBuf,
    saved: Option<Ledger>,
}

impl Store {
    pub fn new(folder: &std::path::Path) -> Self {
        Self {
            path: folder.join("town.json"),
            saved: None,
        }
    }

    /// 저장 파일이 깨졌으면 바로 앞 저장본을 쓴다. 둘 다 없거나 깨졌으면 새로 시작한다.
    pub fn load(&mut self, now: i64) -> Ledger {
        let read = |path: &std::path::Path| -> Option<Ledger> {
            serde_json::from_slice(&fs::read(path).ok()?).ok()
        };
        if let Some(ledger) = read(&self.path) {
            self.saved = Some(ledger.clone());
            return ledger;
        }
        // 깨진 파일은 다음 저장에 덮이지 않게 치워 둔다.
        let _ = fs::rename(&self.path, self.path.with_extension("broken.json"));
        read(&self.path.with_extension("bak.json")).unwrap_or_else(|| Ledger::new(now))
    }

    pub fn save(&mut self, ledger: &Ledger) -> io::Result<()> {
        if self.saved.as_ref() == Some(ledger) {
            return Ok(());
        }
        write(&self.path, &serde_json::to_vec(ledger)?)?;
        self.saved = Some(ledger.clone());
        Ok(())
    }
}

/// 임시 파일에 다 쓴 뒤 바꿔 넣는다. 앞 내용은 `.bak.json`으로 남긴다.
pub fn write(path: &std::path::Path, bytes: &[u8]) -> io::Result<()> {
    use io::Write;
    let fresh = path.with_extension("new.json");
    let mut file = fs::File::create(&fresh)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);
    if path.exists() {
        fs::copy(path, path.with_extension("bak.json"))?;
    }
    fs::rename(&fresh, path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::files::{Program, read};
    use std::io::Write;

    fn temp(name: &str) -> PathBuf {
        let path = std::env::temp_dir().join(format!("dachstown-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        fs::create_dir_all(&path).unwrap();
        path
    }

    fn turn(id: u32, at: &str) -> String {
        format!(
            r#"{{"type":"assistant","timestamp":"{at}","message":{{"id":"m{id}","stop_reason":"tool_use","content":[{{"type":"tool_use","name":"Edit"}}]}}}}
{{"type":"user","timestamp":"{at}","message":{{"content":[{{"type":"tool_result"}}]}}}}
{{"type":"assistant","timestamp":"{at}","message":{{"id":"m{id}","stop_reason":"end_turn","content":[]}}}}
"#
        )
    }

    const NEW: &str = "2026-12-26T10:00:00.000Z";
    const OLD: &str = "2026-12-01T10:00:00.000Z";
    const SINCE: i64 = 1_797_000_000_000;

    fn catch_up(ledger: &mut Ledger, path: &std::path::Path) {
        let mut facts = Vec::new();
        let reading = ledger.files.entry("f".into()).or_default();
        while read(Program::Claude, path, reading, &mut facts) {}
        ledger.count(&facts);
    }

    #[test]
    fn counts_the_same_after_stopping_anywhere() {
        let folder = temp("stop");
        let record = folder.join("r.jsonl");
        let text: String = (0..6).map(|id| turn(id, NEW)).collect();
        for cut in (0..text.len())
            .step_by(37)
            .filter(|c| text.is_char_boundary(*c))
        {
            let mut store = Store::new(&folder);
            let _ = fs::remove_file(folder.join("town.json"));
            let _ = fs::remove_file(folder.join("town.bak.json"));
            let mut ledger = Ledger::new(SINCE);
            fs::write(&record, &text[..cut]).unwrap();
            catch_up(&mut ledger, &record);
            store.save(&ledger).unwrap();
            // 저장하지 못한 채 꺼진 일은 다음 실행에서 다시 읽힌다.
            catch_up(&mut ledger, &record);

            let mut ledger = Store::new(&folder).load(0);
            let mut file = fs::OpenOptions::new().append(true).open(&record).unwrap();
            file.write_all(&text.as_bytes()[cut..]).unwrap();
            catch_up(&mut ledger, &record);
            catch_up(&mut ledger, &record);
            assert_eq!(ledger.points, 6, "cut at {cut}");
            assert_eq!(ledger.tools[&Spot::Edit], 6);
        }
        let _ = fs::remove_dir_all(folder);
    }

    #[test]
    fn leaves_out_the_past_and_copied_turns() {
        let folder = temp("copied");
        let record = folder.join("r.jsonl");
        fs::write(&record, turn(1, OLD) + &turn(2, NEW)).unwrap();
        let mut ledger = Ledger::new(SINCE);
        catch_up(&mut ledger, &record);
        assert_eq!(ledger.points, 1);
        // 이어받은 세션의 새 파일.
        ledger.files.clear();
        fs::write(&record, turn(2, NEW) + &turn(3, NEW)).unwrap();
        catch_up(&mut ledger, &record);
        assert_eq!(ledger.points, 2);
        let _ = fs::remove_dir_all(folder);
    }

    #[test]
    fn repairs_before_building() {
        let mut ledger = Ledger {
            points: 10,
            built: 10,
            damage: 2,
            ..Ledger::default()
        };
        ledger.count(&vec![(0, Fact::Turn(1))]);
        assert_eq!((ledger.points, ledger.built, ledger.damage), (11, 10, 1));
        ledger.count(&vec![(0, Fact::Turn(2))]);
        assert_eq!((ledger.points, ledger.built, ledger.damage), (12, 12, 0));
    }

    #[test]
    fn chooses_a_path_by_what_was_done_in_the_last_era() {
        let mut ledger = Ledger::default();
        ledger.tools.insert(Spot::Run, 60);
        ledger.tools.insert(Spot::Edit, 10);
        ledger.choose_path(1);
        assert_eq!(ledger.path, Path::Edit);
        // 같은 시대에는 바뀌지 않고, 다음 시대에는 그동안 새로 한 일만 본다.
        ledger.tools.insert(Spot::Run, 200);
        ledger.choose_path(1);
        assert_eq!(ledger.path, Path::Edit);
        ledger.choose_path(2);
        assert_eq!(ledger.path, Path::Run);
        ledger.choose_path(3);
        assert_eq!(ledger.path, Path::Run);
    }

    #[test]
    fn restarts_without_losing_points() {
        let mut ledger = Ledger {
            points: 2_100,
            built: 2_098,
            damage: 2,
            doom: Some(1),
            ..Ledger::default()
        };
        ledger.restart();
        assert_eq!(
            (ledger.points, ledger.base, ledger.built),
            (2_100, 2_100, 2_100)
        );
        assert_eq!((ledger.damage, ledger.past, ledger.doom), (0, 1, None));
    }

    #[test]
    fn falls_back_to_the_save_before() {
        let folder = temp("broken");
        let mut store = Store::new(&folder);
        let mut ledger = Ledger::new(1);
        ledger.points = 5;
        store.save(&ledger).unwrap();
        ledger.points = 6;
        store.save(&ledger).unwrap();
        fs::write(folder.join("town.json"), "{\"points\":").unwrap();
        assert_eq!(Store::new(&folder).load(9).points, 5);
        assert!(folder.join("town.broken.json").exists());
        fs::write(folder.join("town.bak.json"), "").unwrap();
        let fresh = Store::new(&folder).load(9);
        assert_eq!((fresh.points, fresh.since), (0, 9));
        let _ = fs::remove_dir_all(folder);
    }
}
