//! 세션 기록, 장부, 재난, PC 상태를 모아 화면에 보낼 마을의 현재 모습을 만든다.

use crate::{
    agents::{
        Fact, Facts, Notice, Reading, Spot,
        files::{self, Folders, Live, Program, Status},
        hash,
    },
    disaster::{Disaster, Hazards},
    ledger::{Ledger, Path as Way, Store},
    options::Options,
    pc::{Levels, Pc},
    tongue::{self, t},
};
use serde::{Deserialize, Serialize};
use std::{
    path::Path,
    sync::LazyLock,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

/// 켜진 세션이 있을 때와 없을 때, 띠가 숨었을 때 세션을 읽는 간격.
const BUSY: Duration = Duration::from_secs(2);
const QUIET: Duration = Duration::from_secs(6);
const HIDDEN: Duration = Duration::from_secs(30);
/// 끝난 세션까지 모든 기록을 훑는 간격.
const SCAN: Duration = Duration::from_secs(30);
/// 상태를 알리지 않는 세션은 이만큼 조용하면 쉬는 것으로 본다.
const STALE: Duration = Duration::from_secs(600);
/// 이만큼 쉰 세션의 닥스는 집에 들어간다. 마을이 비지 않게 가장 최근에 쉰 몇은 남는다.
const REST: Duration = Duration::from_secs(3600);
const OUTSIDE: usize = 3;
/// 이보다 오래된 오류는 꺼져 있던 동안의 일이라 재난을 만들지 않는다.
const FRESH: i64 = 60_000;
const DAY: i64 = 86_400_000;
/// 가까운 미래도 다 자라면 이 점수에서 세상이 끝난다.
const END: u32 = 2100;
/// 끝나는 모습을 보여 주는 시간. `doom.ts`의 순서가 이 안에 끝난다.
const DOOM: i64 = 58_000;

#[derive(Deserialize)]
pub struct Era {
    pub id: String,
    name: String,
    en: String,
    pub at: u32,
    /// 저장 장부의 갈림길 번호. 시대 순서가 바뀌어도 그대로 둔다.
    key: usize,
}

impl Era {
    pub fn name(&self) -> &str {
        t(&self.name, &self.en)
    }
}

/// 화면 쪽과 함께 쓰는 시대 목록.
pub static ERAS: LazyLock<Vec<Era>> =
    LazyLock::new(|| serde_json::from_str(include_str!("../../src/eras.json")).expect("시대 목록"));

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Doing {
    Work,
    Think,
    Wait,
    Idle,
}

/// 켜진 세션 하나.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Dog {
    pub id: String,
    pub codex: bool,
    pub doing: Doing,
    pub spot: Option<Spot>,
    pub error: bool,
    pub pups: u32,
    /// 오래 쉬어 집에 들어갔다. 상태판에서만 센다.
    pub away: bool,
    pub notices: Vec<Notice>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct View {
    pub visible: bool,
    pub english: bool,
    /// 1도트의 물리 픽셀 수.
    pub dot: u32,
    pub points: u32,
    pub built: u32,
    pub damage: u32,
    pub path: Way,
    pub past: u32,
    pub doom: Option<i64>,
    pub dogs: Vec<Dog>,
    pub event: Option<Disaster>,
    pub pc: Option<Levels>,
    pub options: Options,
}

pub struct Town {
    folders: Option<Folders>,
    store: Store,
    ledger: Ledger,
    disaster: Hazards,
    pc: Pc,
    dogs: Vec<Dog>,
    read: Option<Instant>,
    scanned: Option<Instant>,
    started: i64,
}

pub fn now() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |at| at.as_millis() as i64)
}

/// 다음 큰 재난은 4~9일 뒤에 온다.
fn next_raid(now: i64) -> i64 {
    now + 4 * DAY + (hash(&now.to_string()) % (5 * DAY as u64)) as i64
}

impl Town {
    pub fn new(data: &Path, folders: Option<Folders>) -> Self {
        let mut store = Store::new(data);
        let mut ledger = store.load(now());
        if ledger.raid == 0 {
            ledger.raid = next_raid(now());
        }
        Self {
            folders,
            store,
            ledger,
            disaster: Hazards::default(),
            pc: Pc::new(),
            dogs: Vec::new(),
            read: None,
            scanned: None,
            started: now(),
        }
    }

    /// 읽을 때가 됐으면 읽는다. 자주 불러도 된다. `seen`은 마을이 정말 눈에 보이는지 묻는다.
    pub fn update(&mut self, options: &Options, visible: bool, seen: impl FnOnce() -> bool) {
        if visible && (options.pc || options.board) {
            self.pc.refresh();
        }
        let every = match (visible, self.dogs.is_empty()) {
            (false, _) => HIDDEN,
            (true, true) => QUIET,
            (true, false) => BUSY,
        };
        if self.read.is_none_or(|at| at.elapsed() >= every) {
            self.read = Some(Instant::now());
            self.read_sessions(options);
            // 저장하지 못해도 메모리의 마을은 계속된다. 다음 읽기에서 다시 저장한다.
            let _ = self.store.save(&self.ledger);
        }
        if self.disaster.tick(now()) {
            self.ledger.trophies += 1;
        }
        self.turn_age(now(), || visible && !options.tour && seen());
    }

    /// 시대가 바뀌면 갈림길을 정하고, 마지막 시대까지 다 자라면 세상을 끝내고 다시 시작한다.
    fn turn_age(&mut self, now: i64, seen: impl FnOnce() -> bool) {
        let grown = self.ledger.built - self.ledger.base;
        match self.ledger.doom {
            Some(at) if now - at >= DOOM => self.ledger.restart(),
            Some(_) => {}
            // 띠가 숨었거나 재난 진행 중이면 기다린다. 한 번뿐인 장면이다.
            None if grown >= END && self.disaster.event.is_none() && seen() => {
                self.ledger.doom = Some(now);
            }
            None => self.ledger.choose_path(ERAS[era_at(grown)].key),
        }
    }

    fn read_sessions(&mut self, options: &Options) {
        let Some(folders) = &mut self.folders else {
            return;
        };
        let now = now();
        let live = folders.live();
        let mut records: Vec<_> = live
            .iter()
            .filter_map(|l| Some((l.program, l.record.clone()?)))
            .collect();
        if self.scanned.is_none_or(|at| at.elapsed() >= SCAN) {
            self.scanned = Some(Instant::now());
            for record in folders.records(self.ledger.since) {
                if !records.contains(&record) {
                    records.push(record);
                }
            }
        }
        for (program, path) in records {
            let mut facts = Facts::new();
            let mut reading = self
                .ledger
                .files
                .get(&files::key(&path))
                .cloned()
                .unwrap_or_default();
            while files::read(program, &path, &mut reading, &mut facts) {}
            self.ledger.files.insert(files::key(&path), reading);
            self.ledger.count(&facts);
            self.handle_hazards(hash(&files::key(&path)), &facts, options, now);
        }
        let ledger = &self.ledger;
        self.dogs = live
            .iter()
            .map(|l| dog(l, ledger, self.started.max(now - 30_000)))
            .collect();
        send_home(&mut self.dogs, &live);
        self.dogs.sort_by(|a, b| a.id.cmp(&b.id));
        let working = self.dogs.iter().any(|dog| dog.doing == Doing::Work);
        if working && now >= self.ledger.raid && self.ledger.doom.is_none() {
            self.ledger.raid = next_raid(now);
            if options.disaster != crate::disaster::Often::Off {
                let level = 2 + u32::from(hash(&now.to_string()).is_multiple_of(3));
                self.disaster.start(level, now, &mut self.ledger.damage);
            }
        }
    }

    fn handle_hazards(&mut self, session: u64, facts: &Facts, options: &Options, now: i64) {
        if self.ledger.doom.is_some() {
            return;
        }
        for (at, fact) in facts {
            if now - at > FRESH {
                continue;
            }
            match fact {
                Fact::Error(streak) => self.disaster.error(
                    session,
                    *streak,
                    options.disaster,
                    now,
                    &mut self.ledger.damage,
                ),
                Fact::Ok | Fact::Turn(_) => self.disaster.success(session, now),
                Fact::Tool(_) => {}
            }
        }
    }

    pub fn view(&self, options: &Options, visible: bool, dot: u32) -> View {
        View {
            visible,
            english: tongue::english(),
            dot,
            points: self.ledger.points - self.ledger.base,
            built: self.ledger.built - self.ledger.base,
            damage: self.ledger.damage,
            path: self.ledger.path,
            past: self.ledger.past,
            doom: self.ledger.doom,
            dogs: self.dogs.clone(),
            event: self.disaster.event.clone(),
            pc: (options.pc || options.board).then(|| self.pc.levels()),
            options: options.clone(),
        }
    }

    /// 승인을 기다리는 세션 수.
    pub fn waiting(&self) -> usize {
        let waits = |dog: &&Dog| dog.doing == Doing::Wait;
        self.dogs.iter().filter(waits).count()
    }

    /// 지금 앱을 다시 시작해도 방해가 되지 않는지.
    pub fn quiet(&self) -> bool {
        self.ledger.doom.is_none()
            && self.disaster.event.is_none()
            && self.dogs.iter().all(|dog| dog.doing == Doing::Idle)
    }

    /// 트레이 아이콘 설명. Windows는 127자까지만 보여 준다. `news`는 새 버전의 표시다.
    pub fn summary(&self, options: &Options, news: Option<&str>) -> String {
        let points = self.ledger.points - self.ledger.base;
        let era = era_at(points);
        let mut text = format!("DachsTown · {} {points}", ERAS[era].name());
        // 영어는 길어서 다음 시대의 점수만 적는다.
        text += &match ERAS.get(era + 1) {
            next if tongue::english() => format!("/{}", next.map_or(END, |next| next.at)),
            Some(next) => format!("점 (다음 {} {}점)", next.name(), next.at),
            None => format!("점 (종말 {END}점)"),
        };
        // 뒤가 잘려도 보이게 앞쪽에 적는다.
        if self.waiting() > 0 {
            text += &format!("\n{} {}", t("승인 대기", "Waiting:"), self.waiting());
        }
        if let Some(news) = news {
            text += &format!("\n{news}");
        }
        if era > 0 {
            text += &format!("\n{}", self.ledger.path.name());
        }
        if self.ledger.past > 0 {
            let nth = self.ledger.past + 1;
            text += &if tongue::english() {
                format!("\nCiv {nth}")
            } else {
                format!("\n{nth}번째 문명")
            };
        }
        if self.ledger.damage > 0 {
            let left = self.ledger.damage;
            text += &if tongue::english() {
                format!("\nRepairs: {left} turns")
            } else {
                format!("\n복구 중: 턴 {left}번 남음")
            };
        }
        if options.pc || options.board {
            text += &format!("\n{}", self.pc.summary());
        }
        text
    }
}

/// 이 점수의 시대가 몇 번째인지.
fn era_at(points: u32) -> usize {
    ERAS.iter().rposition(|era| era.at <= points).unwrap_or(0)
}

fn dog(live: &Live, ledger: &Ledger, since: i64) -> Dog {
    let empty = Reading::default();
    let reading = live
        .record
        .as_deref()
        .and_then(|path| ledger.files.get(&files::key(path)))
        .unwrap_or(&empty);
    let busy = match live.status {
        Status::Busy => true,
        Status::Unknown => {
            let quiet = |at: SystemTime| at.elapsed().is_ok_and(|age| age >= STALE);
            reading.open && live.touched.is_some_and(|at| !quiet(at))
        }
        _ => false,
    };
    Dog {
        // 세션 ID 자체는 화면에 필요 없다.
        id: format!("{:08x}", hash(&live.id) as u32),
        codex: live.program == Program::Codex,
        doing: match (live.status, busy, reading.spot) {
            (Status::Waiting, ..) => Doing::Wait,
            (_, true, Some(_)) => Doing::Work,
            (_, true, None) => Doing::Think,
            _ => Doing::Idle,
        },
        spot: reading.spot.filter(|_| busy),
        error: busy && reading.streak > 0,
        pups: live.pups,
        away: false,
        notices: reading
            .notices
            .iter()
            .filter(|n| n.at >= since)
            .cloned()
            .collect(),
    }
}

/// 오래 쉰 닥스를 집에 들인다. `dogs`와 `live`는 같은 순서다.
fn send_home(dogs: &mut [Dog], live: &[Live]) {
    let rested = |live: &Live| {
        live.touched
            .and_then(|at| at.elapsed().ok())
            .unwrap_or_default()
    };
    let mut idle: Vec<_> = dogs
        .iter_mut()
        .zip(live.iter().map(rested))
        .filter(|(dog, _)| dog.doing == Doing::Idle)
        .collect();
    idle.sort_by_key(|(_, rested)| *rested);
    for (dog, rested) in idle.into_iter().skip(OUTSIDE) {
        dog.away = rested >= REST;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    #[test]
    fn eras_come_in_order() {
        assert_eq!(ERAS[0].at, 0);
        assert_eq!(
            [839, 840, 1199, 1200, 1600].map(|p| ERAS[era_at(p)].key),
            [3, 6, 6, 4, 5]
        );
        assert!(ERAS.windows(2).all(|pair| pair[0].at < pair[1].at));
        assert!(ERAS.last().unwrap().at < END);
        assert_eq!([0, 29, 30, END].map(era_at), [0, 0, 1, ERAS.len() - 1]);
    }

    #[test]
    fn ends_the_world_and_starts_over() {
        let root = std::env::temp_dir().join(format!("dachstown-doom-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let mut town = Town::new(&root, None);
        (town.ledger.points, town.ledger.built) = (END + 5, END + 5);
        town.turn_age(1_000, || false);
        assert_eq!(town.ledger.doom, None);
        town.turn_age(1_000, || true);
        assert_eq!(town.ledger.doom, Some(1_000));
        town.turn_age(1_000 + DOOM - 1, || true);
        assert_eq!(town.ledger.past, 0);
        town.turn_age(1_000 + DOOM, || true);
        let view = town.view(&Options::default(), true, 2);
        assert_eq!((view.points, view.built, view.past), (0, 0, 1));
        assert_eq!((view.doom, town.ledger.points), (None, END + 5));
        // Windows 트레이 설명의 한도.
        town.ledger.points += END - 1;
        town.ledger.past = 98;
        town.ledger.damage = 6;
        assert!(!town.summary(&Options::default(), None).contains("12"));
        assert!(town.quiet());
        let waiting = Live {
            program: Program::Claude,
            id: "a".into(),
            status: Status::Waiting,
            record: None,
            touched: None,
            pups: 0,
        };
        town.dogs = vec![dog(&waiting, &town.ledger, 0); 12];
        assert_eq!(town.waiting(), 12);
        assert!(!town.quiet());
        for (english, waits) in [(false, "승인 대기 12"), (true, "Waiting: 12")] {
            tongue::tests::SPOKEN.set(Some(english));
            let text = town.summary(&Options::default(), Some("0.2.0"));
            assert!(text.contains(&format!("\n{waits}\n0.2.0\n")), "{text}");
            for era in ERAS.iter() {
                town.ledger.points = town.ledger.base + era.at;
                let text = town.summary(&Options::default(), None);
                assert!(text.encode_utf16().count() <= 127, "{text}");
            }
        }
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn long_rested_dogs_go_home_but_never_all_of_them() {
        let live = |hours: u64, status| Live {
            program: Program::Claude,
            id: hours.to_string(),
            status,
            record: None,
            touched: Some(SystemTime::now() - Duration::from_secs(hours * 3600 + 60)),
            pups: 0,
        };
        let ledger = Ledger::default();
        let away = |live: &[Live]| {
            let mut dogs: Vec<Dog> = live.iter().map(|l| dog(l, &ledger, 0)).collect();
            send_home(&mut dogs, live);
            dogs.iter().map(|dog| dog.away).collect::<Vec<_>>()
        };
        let all: Vec<Live> = [30, 0, 5, 0, 0, 0, 9]
            .map(|hours| live(hours, Status::Idle))
            .into();
        assert_eq!(away(&all), [true, false, true, false, false, false, true]);
        let few: Vec<Live> = [30, 5, 9, 7].map(|h| live(h, Status::Idle)).into();
        assert_eq!(away(&few), [true, false, false, false]);
        // 승인을 기다리거나 일하는 닥스는 오래 걸려도 밖에 있다.
        let busy: Vec<Live> = [30, 31, 32, 33].map(|h| live(h, Status::Waiting)).into();
        assert_eq!(away(&busy), [false; 4]);
    }

    /// 세션 하나가 일하고, 틀리고, 끝내는 동안의 마을.
    #[test]
    fn follows_a_session() {
        let root = std::env::temp_dir().join(format!("dachstown-town-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let (claude, data) = (root.join("claude"), root.join("data"));
        fs::create_dir_all(claude.join("sessions")).unwrap();
        fs::create_dir_all(claude.join("projects/p")).unwrap();
        fs::create_dir_all(&data).unwrap();
        let session = |status: &str| {
            let me = std::process::id();
            let text = format!(r#"{{"pid":{me},"sessionId":"s-1","status":"{status}"}}"#);
            fs::write(claude.join("sessions/1.json"), text).unwrap();
        };
        let folders = || Some(Folders::new(claude.clone(), root.join("codex")));
        let options = Options::default();
        let mut town = Town::new(&data, folders());
        town.ledger.since = 0;
        let mut text = String::new();
        let mut step = |town: &mut Town, status: &str, line: &str| {
            session(status);
            // 재난은 방금 일어난 일에만 벌어지므로 시각을 지금으로 적는다.
            text += &line.replace("NOW", &stamp(now()));
            text.push('\n');
            fs::write(claude.join("projects/p/s-1.jsonl"), &text).unwrap();
            town.read = None;
            town.update(&options, true, || true);
            town.view(&options, true, 2)
        };
        let use_tool = r#"{"type":"assistant","timestamp":"NOW","message":{"id":"m","stop_reason":"tool_use","content":[{"type":"tool_use","name":"Bash"}]}}"#;
        let failed = r#"{"type":"user","timestamp":"NOW","message":{"content":[{"type":"tool_result","is_error":true}]}}"#;
        let end = r#"{"type":"assistant","timestamp":"NOW","message":{"id":"m","stop_reason":"end_turn","content":[]}}"#;

        let view = step(&mut town, "busy", use_tool);
        assert_eq!(view.dogs[0].doing, Doing::Work);
        assert_eq!(view.dogs[0].spot, Some(Spot::Run));
        assert!(step(&mut town, "busy", failed).dogs[0].error);
        step(&mut town, "busy", failed);
        let view = step(&mut town, "busy", failed);
        assert_eq!(view.event.unwrap().level, 3);
        assert_eq!(view.damage, 1);
        assert_eq!(step(&mut town, "waiting", "{}").dogs[0].doing, Doing::Wait);
        let view = step(&mut town, "idle", end);
        assert_eq!(view.dogs[0].doing, Doing::Idle);
        assert_eq!((view.points, view.built, view.damage), (1, 1, 0));

        // 다시 켜도 점수가 같고, 지난 오류로 재난이 벌어지지 않는다.
        let mut town = Town::new(&data, folders());
        town.update(&options, true, || true);
        let view = town.view(&options, true, 2);
        assert_eq!(view.points, 1);
        assert!(view.event.is_none());
        let _ = fs::remove_dir_all(root);
    }

    fn stamp(at: i64) -> String {
        // `parse_time`의 반대.
        let day = at.div_euclid(DAY);
        let (h, m, s) = (at / 3_600_000 % 24, at / 60_000 % 60, at / 1000 % 60);
        let z = day + 719_468;
        let era = z.div_euclid(146_097);
        let doe = z - era * 146_097;
        let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
        let mp = (5 * doy + 2) / 153;
        let (d, month) = (
            doy - (153 * mp + 2) / 5 + 1,
            if mp < 10 { mp + 3 } else { mp - 9 },
        );
        let year = yoe + era * 400 + i64::from(month <= 2);
        format!(
            "{year:04}-{month:02}-{d:02}T{h:02}:{m:02}:{s:02}.{:03}Z",
            at % 1000
        )
    }
}
