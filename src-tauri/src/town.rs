//! 세션 기록, 장부, 재난, PC 상태를 모아 화면에 보낼 마을의 현재 모습을 만든다.

use crate::{
    agents::{
        Fact, Facts, Limits, Notice, Reading, Spot,
        files::{self, Folders, Live, Program, Status},
        hash,
    },
    clock,
    disaster::{Disaster, Hazards},
    ledger::{Civ, Day, Ledger, Path as Way, Pup, Store},
    options::Options,
    pc::{Levels, Pc},
    themes::{self, Theme},
    tongue::{self, t},
};
use serde::{Serialize, Serializer};
use std::{
    collections::{BTreeMap, HashSet},
    path::Path,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

/// 켜진 세션이 있을 때와 없을 때, 띠가 숨었을 때 세션을 읽는 간격.
const BUSY: Duration = Duration::from_secs(2);
const QUIET: Duration = Duration::from_secs(6);
const HIDDEN: Duration = Duration::from_secs(30);
/// 띠가 숨었어도 승인 대기와 끝난 작업을 알리려면 자주 봐야 한다.
const ALERT: Duration = Duration::from_secs(5);
/// 자리에 있으면 금방 승인하므로, 이만큼 기다린 세션만 알린다.
const PATIENCE: i64 = 10_000;
/// 사람을 부르지 않고 이만큼 일한 세션이 쉬기 시작하면 작업이 끝났다고 알린다.
const LONG: i64 = 180_000;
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
/// 서브에이전트는 수가 많고 다시 쓰이지 않으므로, 이만큼 조용한 기록은 어디까지 읽었는지도 잊는다.
const PUPS: i64 = 4 * DAY;
/// 응답은 시각이 적히고 조금 뒤에 기록에 쓰인다. 훑은 때보다 이만큼 앞선 것만 이미 센 것으로 본다.
const LATE: i64 = 60_000;
/// 세션을 읽는 데 걸리는 시간. 쉬는 것을 안 때보다 이만큼 뒤에 끝난 턴까지는 그 일의 끝으로 본다.
const SLACK: i64 = 2_000;
/// 끝나는 모습을 보여 주는 시간. `doom.ts`의 순서가 이 안에 끝난다.
const DOOM: i64 = 58_000;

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
    /// 지금처럼 일하거나, 기다리거나, 쉬기 시작한 시각.
    pub since: i64,
    pub pups: u32,
    /// 오래 쉬어 집에 들어갔다. 상태판에서만 센다.
    pub away: bool,
    pub notices: Vec<Notice>,
    pub name: Option<String>,
    pub project: Option<String>,
    /// 세션을 여는 주소. 여는 방법이 없으면 비어 있다. 화면에는 열 수 있는지만 알린다.
    #[serde(rename = "opens", serialize_with = "whether")]
    pub link: Option<String>,
    /// 턴을 마지막으로 제대로 끝낸 시각.
    #[serde(skip)]
    ended: i64,
    /// 오래 조용해 쉬는 것으로 보지만 턴은 끝나지 않았다.
    #[serde(skip)]
    stalled: bool,
    /// 세션이 적어 둔, 승인을 기다리기 시작한 시각.
    #[serde(skip)]
    asked: Option<i64>,
}

fn whether<S: Serializer>(link: &Option<String>, to: S) -> Result<S::Ok, S::Error> {
    to.serialize_bool(link.is_some())
}

/// 오래 걸린 작업을 끝낸 세션.
#[derive(Debug, PartialEq, Eq)]
pub struct Done {
    pub id: String,
    pub codex: bool,
    pub minutes: i64,
}

/// 오래 일하다 쉬기 시작한 세션. 제대로 끝냈는지는 아직 모른다.
struct Rest {
    id: String,
    /// 그 일을 시작한 시각과, 쉬는 것을 안 시각.
    began: i64,
    at: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct View {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub monitor: Option<(u64, u64)>,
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

/// 기록 창에 보여 줄 것.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Report {
    pub english: bool,
    /// 오늘 날짜. `days`의 이름과 같은 모양이다.
    pub today: String,
    pub days: BTreeMap<String, Day>,
    /// 앞서 끝난 문명의 수와, 그 가운데 기록이 남은 것.
    pub past: u32,
    pub civs: Vec<Civ>,
    /// 지금 문명과 시대. 아직 끝나지 않아 `ended`는 0이다.
    pub now: Civ,
    pub era: String,
    pub claude: Option<Limits>,
    pub codex: Option<Limits>,
}

impl Dog {
    fn busy(&self) -> bool {
        matches!(self.doing, Doing::Work | Doing::Think)
    }

    /// 하던 일을 이어서 하는지. 일하다 생각하는 것은 한 가지로 본다. 승인을 받고 곧바로 다시 기다리면
    /// 새로 기다리는 것이다.
    fn goes_on_as(&self, next: &Self) -> bool {
        self.doing == next.doing && self.asked == next.asked || self.busy() && next.busy()
    }
}

pub struct Town {
    pub monitor: crate::monitor::Monitor,
    folders: Option<Folders>,
    store: Store,
    ledger: Ledger,
    disaster: Hazards,
    pc: Pc,
    dogs: Vec<Dog>,
    /// 승인을 기다린다고 이미 알린 세션과 그때 기다리기 시작한 시각.
    called: Vec<(String, i64)>,
    rested: Vec<Rest>,
    /// 작업이 끝났다고 알렸고 아직 쉬고 있는 세션.
    told: Vec<String>,
    /// Claude Code의 사용 한도와 그것을 읽은 때. 기록 창이 열려 있을 때만 읽는다.
    limits: Option<(Instant, Option<Limits>)>,
    /// 켜진 뒤로 토큰을 센 응답들.
    billed: HashSet<u64>,
    /// 마지막으로 훑은 뒤에 새로 센 것이 있다.
    counted: bool,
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
            monitor: Default::default(),
            store,
            ledger,
            disaster: Hazards::default(),
            pc: Pc::new(),
            dogs: Vec::new(),
            called: Vec::new(),
            rested: Vec::new(),
            told: Vec::new(),
            limits: None,
            billed: HashSet::new(),
            counted: false,
            read: None,
            scanned: None,
            started: now(),
        }
    }

    /// 읽을 때가 됐으면 읽는다. 자주 불러도 된다. `seen`은 마을이 정말 눈에 보이는지 묻는다.
    pub fn update(&mut self, options: &Options, visible: bool, seen: impl FnOnce() -> bool) {
        if visible && (options.pc || options.board) && self.pc.refresh()
            && let Some(levels) = self.pc.levels()
        {
            let (cpu, memory, gpu, down, up) = levels.now;
            self.monitor.lock().unwrap().sample((now(), cpu, memory, gpu, down, up));
        }
        let every = match (visible, self.dogs.is_empty()) {
            (false, false) if options.alert || options.done => ALERT,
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
        self.turn_age(now(), themes::find(&options.theme), || {
            visible && !options.tour && seen()
        });
    }

    /// 시대가 바뀌면 갈림길을 정하고, 마지막 시대까지 다 자라면 세상을 끝내고 다시 시작한다.
    fn turn_age(&mut self, now: i64, theme: &Theme, seen: impl FnOnce() -> bool) {
        let grown = self.ledger.built - self.ledger.base;
        match self.ledger.doom {
            Some(at) if now - at >= DOOM => self.ledger.restart(now),
            Some(_) => {}
            // 띠가 숨었거나 재난 진행 중이면 기다린다. 한 번뿐인 장면이다.
            None if grown >= theme.end && self.disaster.event.is_none() && seen() => {
                self.ledger.doom = Some(now);
            }
            None => {
                let era = theme.eras[theme.era_at(grown)].key;
                self.ledger.choose_path(&theme.id, era);
            }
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
        let scan = self.scanned.is_none_or(|at| at.elapsed() >= SCAN);
        if scan {
            self.scanned = Some(Instant::now());
            let mut known: HashSet<_> = records.iter().cloned().collect();
            records.extend(
                folders
                    .records(self.ledger.since)
                    .into_iter()
                    .filter(|r| known.insert(r.clone())),
            );
        }
        for (program, path) in records {
            let mut facts = Facts::new();
            let key = files::key(&path);
            let mut reading = self.ledger.files.get(&key).cloned().unwrap_or_default();
            let previous_end = reading.ended;
            let whole = files::read(program, &path, &mut reading, &mut facts);
            drop_copies(&mut facts, whole, self.ledger.scanned, &mut self.billed);
            self.counted |= !facts.is_empty();
            if (!facts.is_empty() || previous_end != reading.ended)
                && let Some(session) = live.iter().find(|s| s.record.as_ref() == Some(&path))
            {
                let ended = if previous_end != reading.ended { reading.ended } else { 0 };
                self.monitor.lock().unwrap().record(session, &facts, self.started, ended);
            }
            self.ledger.files.insert(key.clone(), reading);
            self.ledger.count(&facts);
            self.handle_hazards(hash(&key), &facts, options, now);
        }
        if scan && let Some(folders) = &self.folders {
            let unfilled = self.ledger.scanned == 0;
            if unfilled {
                self.billed = recount(&mut self.ledger, folders);
            }
            let counted = count_pups(&mut self.ledger, folders, &mut self.billed);
            // 새로 센 것이 없으면 적지 않는다. 쉬는 동안 저장 파일을 되풀이해 쓰지 않으려는 것이다.
            if unfilled || counted || self.counted {
                self.ledger.scanned = now;
                self.counted = false;
            }
        }
        self.assign_dogs(&live, now);
        let working = self.dogs.iter().any(|dog| dog.doing == Doing::Work);
        if working && now >= self.ledger.raid && self.ledger.doom.is_none() {
            self.ledger.raid = next_raid(now);
            if options.disaster != crate::disaster::Often::Off {
                let level = 2 + u32::from(hash(&now.to_string()).is_multiple_of(3));
                self.disaster.start(level, now, &mut self.ledger.damage);
            }
        }
    }

    fn assign_dogs(&mut self, live: &[Live], now: i64) {
        let before = std::mem::take(&mut self.dogs);
        self.dogs = live
            .iter()
            .map(|l| dog(l, &self.ledger, self.started.max(now - 30_000)))
            .collect();
        self.go_on(&before, now);
        for (dog, session) in self.dogs.iter().zip(live) {
            if dog.doing == Doing::Wait && !before.iter().any(|old|
                old.id == dog.id && old.doing == Doing::Wait && old.since == dog.since)
            {
                self.monitor.lock().unwrap().event(session, "wait", dog.since, 0);
            }
        }
        send_home(&mut self.dogs, live);
        self.dogs.sort_by(|a, b| a.id.cmp(&b.id));
    }

    /// 앞서 읽은 닥스가 하던 일을 잇는다. 오래 일하다 쉬기 시작한 세션은 적어 둔다.
    fn go_on(&mut self, before: &[Dog], now: i64) {
        for dog in &mut self.dogs {
            let Some(old) = before.iter().find(|old| old.id == dog.id) else {
                continue;
            };
            if old.goes_on_as(dog) {
                dog.since = old.since;
            } else if old.busy() && dog.doing == Doing::Idle && now - old.since >= LONG {
                self.rested.push(Rest {
                    id: dog.id.clone(),
                    began: old.since,
                    at: now,
                });
            }
            // 조용했을 뿐 같은 턴을 이어 왔다. 다시 일하는 모습이 보이면 처음 시작한 때부터 잰다.
            if old.stalled
                && let Some(rest) = self.rested.iter_mut().find(|rest| rest.id == dog.id)
            {
                rest.at = now;
                if dog.busy() {
                    dog.since = rest.began;
                }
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
                Fact::Tool(_) | Fact::Spent(..) | Fact::Limits(_) => {}
            }
        }
    }

    pub fn view(&self, options: &Options, visible: bool, dot: u32) -> View {
        View {
            monitor: (options.board || options.theme == "archipelago")
                .then(|| self.monitor.lock().unwrap().revisions),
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
            pc: if options.pc || options.board {
                self.pc.levels()
            } else {
                None
            },
            options: options.clone(),
        }
    }

    pub fn report(&mut self, options: &Options) -> Report {
        if self.limits.is_none_or(|(at, _)| at.elapsed() >= SCAN) {
            let limits = self.folders.as_ref().and_then(Folders::claude_limits);
            self.limits = Some((Instant::now(), limits));
        }
        let ledger = &self.ledger;
        let turns = ledger.points - ledger.base;
        let theme = themes::find(&options.theme);
        Report {
            english: tongue::english(),
            today: clock::day(now()),
            days: ledger.days.clone(),
            past: ledger.past,
            civs: ledger.civs.clone(),
            now: Civ {
                began: ledger.began,
                ended: 0,
                turns,
                paths: ledger.paths.clone(),
            },
            era: theme
                .eras
                .get(theme.era_at(turns))
                .map_or(theme.name(), |era| era.name())
                .into(),
            claude: self.limits.and_then(|(_, limits)| limits),
            codex: ledger.codex,
        }
    }

    /// 승인을 기다리는 세션 수.
    pub fn waiting(&self) -> usize {
        let waits = |dog: &&Dog| dog.doing == Doing::Wait;
        self.dogs.iter().filter(waits).count()
    }

    /// 새로 알릴 것이 있으면 승인을 기다리는 세션 수. 한 세션은 승인할 때까지 한 번만 알린다.
    pub fn call(&mut self, now: i64) -> Option<usize> {
        let waits = |dog: &&Dog| dog.doing == Doing::Wait;
        let waiting: Vec<_> = self.dogs.iter().filter(waits).collect();
        let call = |dog: &Dog| (dog.id.clone(), dog.since);
        self.called
            .retain(|old| waiting.iter().any(|dog| call(dog) == *old));
        let late: Vec<_> = waiting
            .iter()
            .filter(|dog| now - dog.since >= PATIENCE)
            .map(|dog| call(dog))
            .filter(|new| !self.called.contains(new))
            .collect();
        let count = waiting.len();
        self.called.extend_from_slice(&late);
        (!late.is_empty()).then_some(count)
    }

    /// 오래 걸린 작업을 새로 끝낸 세션들. 쉬고 있다는 표시가 기록보다 먼저 올 수 있어, 일을 시작한
    /// 뒤에 끝낸 턴이 보일 때까지 기다린다. 중단했으면 끝내 보이지 않고, 다시 일하면 잊는다. 쉬기 시작한
    /// 뒤에 끝난 턴은 그사이에 새로 시킨 다른 일이다.
    pub fn finished(&mut self) -> Vec<Done> {
        let mut done = Vec::new();
        self.rested.retain(|rest| {
            let resting = |dog: &&Dog| dog.id == rest.id && dog.doing == Doing::Idle;
            let Some(dog) = self.dogs.iter().find(resting) else {
                return false;
            };
            if dog.ended < rest.began {
                return true;
            }
            if dog.ended <= rest.at + SLACK {
                self.told.push(rest.id.clone());
                done.push(Done {
                    id: rest.id.clone(),
                    codex: dog.codex,
                    minutes: (dog.ended - rest.began) / 60_000,
                });
            }
            false
        });
        done
    }

    /// 작업이 끝났다고 알렸는데 그 뒤로 다시 일하거나 닫힌 세션들.
    pub fn resumed(&mut self) -> Vec<String> {
        let dogs = &self.dogs;
        let rests = |id: &mut String| {
            dogs.iter()
                .any(|dog| dog.id == *id && dog.doing == Doing::Idle)
        };
        self.told.extract_if(.., |id| !rests(id)).collect()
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
        let theme = themes::find(&options.theme);
        let (era, end) = (theme.era_at(points), theme.end);
        let mut text = format!("DachsTown · {} {points}", theme.eras[era].name());
        // 영어는 길어서 다음 시대의 점수만 적는다.
        text += &match theme.eras.get(era + 1) {
            next if tongue::english() => format!("/{}", next.map_or(end, |next| next.at)),
            Some(next) => format!("점 (다음 {} {}점)", next.name(), next.at),
            None => format!("점 (종말 {end}점)"),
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
        #[cfg(windows)]
        {
            let hint = if options.show {
                t(
                    "클릭하면 숨기기 · 우클릭 메뉴",
                    "Click to hide · Right-click for menu",
                )
            } else {
                t(
                    "클릭하면 보이기 · 우클릭 메뉴",
                    "Click to show · Right-click for menu",
                )
            };
            if text.encode_utf16().count() + 1 + hint.encode_utf16().count() <= 127 {
                text.push('\n');
                text.push_str(hint);
            }
        }
        text
    }
}

/// 이미 센 토큰을 뺀다. 갈라내거나 폴더를 옮긴 세션은 앞 기록을 통째로 베껴 온다. 처음부터 읽은(`whole`)
/// 기록에 마지막으로 훑은 때보다 앞선 응답이 있으면, 원래 기록에서 이미 센 것이다. 그 뒤의 것은 응답 ID로
/// 가려낸다.
fn drop_copies(facts: &mut Facts, whole: bool, scanned: i64, billed: &mut HashSet<u64>) {
    facts.retain(|(at, fact)| match fact {
        Fact::Spent(_, _, id) => {
            !(whole && *at < scanned - LATE) && id.is_none_or(|id| billed.insert(id))
        }
        _ => true,
    });
}

/// 날짜별 기록이 없던 때의 일을 기록 파일에서 다시 세어 채운다. 장부가 이미 읽은 데까지만 읽으므로
/// 점수와 어긋나거나 두 번 세지 않는다. 토큰을 센 응답들을 돌려준다.
fn recount(ledger: &mut Ledger, folders: &Folders) -> HashSet<u64> {
    let mut fresh = Ledger::new(ledger.since);
    let mut billed = HashSet::new();
    for (program, path) in folders.records(ledger.since) {
        let Some(read) = ledger.files.get_mut(&files::key(&path)) else {
            continue;
        };
        let (mut reading, mut facts) = (Reading::default(), Facts::new());
        files::read_until(program, &path, read.offset, &mut reading, &mut facts);
        drop_copies(&mut facts, true, 0, &mut billed);
        fresh.count(&facts);
        (read.billed, read.total, read.copied) = (reading.billed, reading.total, reading.copied);
    }
    (ledger.days, ledger.codex) = (fresh.days, fresh.codex);
    ledger.pups.clear();
    billed
}

/// 서브에이전트가 쓴 토큰을 센다. 새로 센 것이 있으면 참이다. 앱이 며칠 꺼져 있었어도 빠뜨리지 않게, 지금이
/// 아니라 마지막으로 훑은 때부터 거슬러 본다.
fn count_pups(ledger: &mut Ledger, folders: &Folders, billed: &mut HashSet<u64>) -> bool {
    let since = ledger.since.max(ledger.scanned - PUPS);
    let mut counted = false;
    let mut old = std::mem::take(&mut ledger.pups);
    for path in folders.pups(since) {
        let key = files::key(&path);
        let pup = old.remove(&key).unwrap_or_default();
        let (mut reading, mut facts) = (Reading::default(), Facts::new());
        (reading.offset, reading.billed) = (pup.offset, pup.billed);
        // 잊었던 기록이 다시 늘면 처음부터 읽는다. 앞서 센 것은 베낀 것과 마찬가지로 빠진다.
        let whole = files::read(Program::Claude, &path, &mut reading, &mut facts);
        facts.retain(|(_, fact)| matches!(fact, Fact::Spent(..)));
        drop_copies(&mut facts, whole, ledger.scanned, billed);
        ledger.count(&facts);
        counted |= !facts.is_empty();
        let Reading { offset, billed, .. } = reading;
        ledger.pups.insert(key, Pup { offset, billed });
    }
    counted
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
        // 쉬는 세션은 기록이 멈춘 때부터 쉰 것이다.
        since: match live.status {
            Status::Waiting => live.asked,
            _ => live
                .touched
                .filter(|_| !busy)
                .and_then(|at| at.duration_since(UNIX_EPOCH).ok())
                .map(|at| at.as_millis() as i64),
        }
        .unwrap_or_else(now),
        pups: live.pups,
        away: false,
        notices: reading
            .notices
            .iter()
            .filter(|n| n.at >= since)
            .cloned()
            .collect(),
        name: live.name.clone(),
        project: live.project.clone(),
        link: live.link.clone(),
        ended: reading.ended,
        stalled: live.status == Status::Unknown && !busy && reading.open,
        asked: live.asked.filter(|_| live.status == Status::Waiting),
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
    fn ends_the_world_and_starts_over() {
        let root = std::env::temp_dir().join(format!("dachstown-doom-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let mut town = Town::new(&root, None);
        let theme = themes::find("europe");
        let end = theme.end;
        (town.ledger.points, town.ledger.built) = (end + 5, end + 5);
        town.turn_age(1_000, theme, || false);
        assert_eq!(town.ledger.doom, None);
        town.turn_age(1_000, theme, || true);
        assert_eq!(town.ledger.doom, Some(1_000));
        town.turn_age(1_000 + DOOM - 1, theme, || true);
        assert_eq!(town.ledger.past, 0);
        town.turn_age(1_000 + DOOM, theme, || true);
        let view = town.view(&Options::default(), true, 2);
        assert_eq!((view.points, view.built, view.past), (0, 0, 1));
        assert_eq!((view.doom, town.ledger.points), (None, end + 5));
        // Windows 트레이 설명의 한도.
        town.ledger.points += end - 1;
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
            name: Some("알림".into()),
            project: Some("town".into()),
            link: Some("claude://x".into()),
            asked: None,
        };
        let seen = |live: &Live| serde_json::to_value(dog(live, &Ledger::default(), 0)).unwrap();
        let shown = seen(&waiting);
        assert_eq!(
            (&shown["name"], &shown["opens"]),
            (&"알림".into(), &true.into())
        );
        assert!(!shown.to_string().contains("claude://"));
        // 무엇을 하고 있든 여는 방법이 있으면 연다.
        for status in [Status::Busy, Status::Idle, Status::Unknown] {
            let mut live = Live {
                status,
                ..waiting.clone()
            };
            assert_eq!(seen(&live)["opens"], true);
            live.link = None;
            assert_eq!(seen(&live)["opens"], false);
        }
        town.dogs = vec![dog(&waiting, &town.ledger, 0); 12];
        assert_eq!(town.waiting(), 12);
        assert!(!town.quiet());
        for (english, waits) in [(false, "승인 대기 12"), (true, "Waiting: 12")] {
            tongue::tests::SPOKEN.set(Some(english));
            let text = town.summary(&Options::default(), Some("0.2.0"));
            assert!(text.contains(&format!("\n{waits}\n0.2.0\n")), "{text}");
            for era in &theme.eras {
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
            name: None,
            project: None,
            link: None,
            asked: None,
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

    #[test]
    fn calls_once_for_each_session_left_waiting() {
        let root = std::env::temp_dir().join(format!("dachstown-call-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let mut town = Town::new(&root, None);
        let waiting = |id: &str, since| Dog {
            id: id.into(),
            codex: false,
            doing: Doing::Wait,
            spot: None,
            error: false,
            since,
            pups: 0,
            away: false,
            notices: Vec::new(),
            name: None,
            project: None,
            link: None,
            ended: 0,
            stalled: false,
            asked: Some(since),
        };
        town.dogs = vec![waiting("a", 0), waiting("b", 8_000)];
        // 금방 승인하면 알리지 않는다.
        assert_eq!(town.call(PATIENCE - 1), None);
        assert_eq!(town.call(PATIENCE), Some(2));
        assert_eq!(town.call(PATIENCE + 1), None);
        assert_eq!(town.call(PATIENCE + 8_000), Some(2));
        assert_eq!(town.call(PATIENCE + 9_000), None);
        // 승인한 뒤에 다시 기다리면 다시 알린다.
        town.dogs[0].doing = Doing::Work;
        assert_eq!(town.call(PATIENCE + 9_000), None);
        town.dogs[0] = waiting("a", 30_000);
        assert_eq!(town.call(30_000 + PATIENCE), Some(2));
        // 보지 않는 사이에 승인하고 곧바로 다시 기다려도 새로 기다리는 것으로 안다.
        let look = |town: &mut Town, since, now| {
            let before = std::mem::replace(&mut town.dogs, vec![waiting("a", since)]);
            town.go_on(&before, now);
            town.call(now)
        };
        assert_eq!(look(&mut town, 30_000, 60_000), None);
        assert_eq!(look(&mut town, 61_000, 62_000), None);
        assert_eq!(look(&mut town, 61_000, 61_000 + PATIENCE), Some(1));
        assert_eq!(look(&mut town, 61_000, 90_000), None);
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn tells_once_when_long_work_is_finished() {
        let root = std::env::temp_dir().join(format!("dachstown-done-{}", std::process::id()));
        fs::create_dir_all(&root).unwrap();
        let mut town = Town::new(&root, None);
        // 1분마다 한 번 본 모습. `ended`는 마지막으로 끝낸 턴의 시각(분)이다.
        let look = |town: &mut Town, minute: i64, doing, ended: i64, stalled| {
            let at = minute * 60_000;
            let before = std::mem::take(&mut town.dogs);
            town.dogs = vec![Dog {
                id: "a".into(),
                codex: false,
                doing,
                spot: None,
                error: false,
                since: at,
                pups: 0,
                away: false,
                notices: Vec::new(),
                name: None,
                project: None,
                link: None,
                ended: ended * 60_000,
                stalled,
                asked: None,
            }];
            town.go_on(&before, at);
            let done = town.finished().iter().map(|done| done.minutes).collect();
            (done, town.resumed().len())
        };
        let step = |town: &mut Town, minute, doing, ended| look(town, minute, doing, ended, false);
        use Doing::{Idle, Think, Wait, Work};
        let quiet = (vec![], 0);
        for (minute, doing, ended, told) in [
            // 짧은 작업.
            (0, Work, 0, quiet.clone()),
            (2, Idle, 2, quiet.clone()),
            // 긴 작업. 생각하는 것도 일하는 것이고, 끝난 기록은 늦게 올 수 있다.
            (10, Think, 2, quiet.clone()),
            (12, Work, 2, quiet.clone()),
            (14, Idle, 2, quiet.clone()),
            (15, Idle, 14, (vec![4], 0)),
            (16, Idle, 14, quiet.clone()),
            // 다시 일을 시키면 알림을 거둔다. 이번 일은 중단했다.
            (20, Work, 14, (vec![], 1)),
            (30, Idle, 14, quiet.clone()),
            // 보지 않는 사이에 시작하고 끝난 짧은 턴에 중단한 일의 시간을 붙이지 않는다.
            (35, Idle, 35, quiet.clone()),
            (36, Work, 35, quiet.clone()),
            (37, Idle, 37, quiet.clone()),
            // 승인한 때부터 다시 잰다.
            (40, Work, 37, quiet.clone()),
            (50, Wait, 37, quiet.clone()),
            (51, Work, 37, quiet.clone()),
            (52, Idle, 52, quiet.clone()),
        ] {
            assert_eq!(step(&mut town, minute, doing, ended), told, "{minute}분");
        }
        // 긴 작업을 끝내고 알린 뒤에 세션이 닫혔다.
        step(&mut town, 60, Work, 52);
        assert_eq!(step(&mut town, 70, Idle, 70), (vec![10], 0));
        town.dogs.clear();
        assert_eq!(town.resumed(), ["a"]);
        // 긴 명령을 돌리느라 조용해 쉬는 것으로 보였지만 같은 턴이다.
        for (minute, doing, ended, stalled, told) in [
            (100, Work, 0, false, quiet.clone()),
            (110, Idle, 0, true, quiet.clone()),
            (114, Idle, 0, true, quiet.clone()),
            (115, Work, 0, false, quiet.clone()),
            (116, Idle, 116, false, (vec![16], 0)),
            // 다시 일하는 모습을 보기 전에 끝날 수도 있다.
            (120, Work, 116, false, (vec![], 1)),
            (130, Idle, 116, true, quiet.clone()),
            (135, Idle, 135, false, (vec![15], 0)),
        ] {
            let seen = look(&mut town, minute, doing, ended, stalled);
            assert_eq!(seen, told, "{minute}분");
        }
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn fills_the_days_from_the_records_without_counting_twice() {
        let root = std::env::temp_dir().join(format!("dachstown-days-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        // 장부는 경로의 글자로 파일을 알아본다. Windows에서도 앱이 찾은 경로와 같게 하나씩 잇는다.
        let project = root.join("claude").join("projects").join("p");
        let pups = project.join("s-1/subagents");
        fs::create_dir_all(&pups).unwrap();
        let line = |id: &str, side: bool, reason: &str| {
            format!(
                "{{\"type\":\"assistant\",\"isSidechain\":{side},\"timestamp\":\"{}\",\"message\":{{\"id\":\"{id}\",\"stop_reason\":\"{reason}\",\"content\":[{{\"type\":\"tool_use\",\"name\":\"Edit\"}}],\"usage\":{{\"input_tokens\":10,\"output_tokens\":1}}}}}}\n",
                stamp(now())
            )
        };
        let (record, pup) = (project.join("s-1.jsonl"), pups.join("agent-1.jsonl"));
        fs::write(&record, line("m1", false, "end_turn")).unwrap();
        fs::write(&pup, line("p1", true, "tool_use")).unwrap();

        let mut folders = Folders::new(root.join("claude"), root.join("codex"));
        // 날짜별 기록이 없던 때의 장부. 앞의 턴은 이미 세었다.
        let mut ledger = Ledger::new(1);
        let mut reading = Reading::default();
        files::read(Program::Claude, &record, &mut reading, &mut Facts::new());
        reading.billed = 0;
        ledger.files.insert(files::key(&record), reading);
        (ledger.points, ledger.scanned) = (1, 0);

        // 장부가 아직 읽지 않은 줄은 채우지 않는다. 다음 읽기에서 센다.
        let mut text = line("m1", false, "end_turn");
        text += &line("m2", false, "end_turn");
        fs::write(&record, text).unwrap();
        let mut billed = recount(&mut ledger, &folders);
        let total = |ledger: &Ledger| {
            let days = ledger.days.values();
            days.fold((0, 0), |(turns, tokens), day| {
                (turns + day.turns, tokens + day.claude.input)
            })
        };
        assert_eq!(total(&ledger), (1, 10));

        assert!(count_pups(&mut ledger, &folders, &mut billed));
        assert!(!count_pups(&mut ledger, &folders, &mut billed));
        assert_eq!(total(&ledger), (1, 20));
        // 이미 센 응답의 나머지 줄은 다시 세지 않는다.
        let more = line("p1", true, "tool_use") + &line("p2", true, "tool_use");
        fs::write(&pup, line("p1", true, "tool_use") + &more).unwrap();
        count_pups(&mut ledger, &folders, &mut billed);
        assert_eq!(total(&ledger), (1, 30));
        // 오래된 기록은 읽은 자리를 잊고, 다시 읽어도 앞서 센 것은 빼놓는다.
        ledger.scanned = now() + PUPS + DAY;
        count_pups(&mut ledger, &folders, &mut billed);
        assert!(ledger.pups.is_empty());
        ledger.scanned = now() + 2 * LATE;
        count_pups(&mut ledger, &folders, &mut HashSet::new());
        assert_eq!((ledger.pups.len(), total(&ledger)), (1, (1, 30)));
        assert!(folders.live().is_empty());
        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn counts_tokens_once_whatever_happens_to_the_records() {
        let root = std::env::temp_dir().join(format!("dachstown-copies-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let projects = root.join("claude").join("projects");
        let pups = projects.join("p").join("a").join("subagents");
        fs::create_dir_all(&pups).unwrap();
        let line = |id: &str, days: i64| {
            format!(
                "{{\"type\":\"assistant\",\"timestamp\":\"{}\",\"message\":{{\"id\":\"{id}\",\"content\":[],\"usage\":{{\"input_tokens\":10}}}}}}\n",
                stamp(now() - days * DAY)
            )
        };
        // 저장한 장부로 앱을 다시 켠다.
        let open = |ledger: Ledger| {
            let folders = Folders::new(root.join("claude"), root.join("codex"));
            let mut town = Town::new(&root, Some(folders));
            town.ledger = ledger;
            town
        };
        let scan = |town: &mut Town| {
            town.scanned = None;
            town.read_sessions(&Options::default());
            let days = town.ledger.days.values();
            days.map(|day| day.claude.input).sum::<u64>()
        };

        // 날짜별 기록이 없던 때의 장부. 나흘이 넘은 서브에이전트의 토큰도 채운다.
        let mut ledger = Ledger::new(now() - 20 * DAY);
        ledger.scanned = 0;
        let mut town = open(ledger);
        let first = line("m1", 15);
        fs::write(projects.join("p/a.jsonl"), &first).unwrap();
        fs::write(pups.join("agent-1.jsonl"), line("p1", 15)).unwrap();
        assert_eq!(scan(&mut town), 20);
        assert!(town.ledger.scanned > 0);

        // 앱이 열흘 꺼져 있는 동안 세션을 이어 하고, 갈라내고, 서브에이전트를 불렀다.
        town.ledger.scanned = now() - 10 * DAY;
        let mut town = open(town.ledger.clone());
        let more = first + &line("m2", 8);
        fs::write(projects.join("p/a.jsonl"), &more).unwrap();
        let forked = more + &line("m3", 7);
        fs::write(projects.join("p/b.jsonl"), &forked).unwrap();
        fs::write(pups.join("agent-2.jsonl"), line("p2", 8)).unwrap();
        assert_eq!(scan(&mut town), 50);

        // 폴더의 이름을 바꾸면 모두 처음 보는 기록이 된다.
        let mut town = open(town.ledger.clone());
        fs::rename(projects.join("p"), projects.join("q")).unwrap();
        assert_eq!(scan(&mut town), 50);

        // 켜져 있는 동안 방금 끝난 응답까지 갈라냈다.
        fs::write(projects.join("q/c.jsonl"), line("m4", 0)).unwrap();
        assert_eq!(scan(&mut town), 60);
        fs::write(projects.join("q/d.jsonl"), forked + &line("m4", 0)).unwrap();
        assert_eq!(scan(&mut town), 60);
        // 새로 센 것이 없으면 저장할 것도 없다.
        let before = town.ledger.clone();
        assert_eq!(scan(&mut town), 60);
        assert_eq!(town.ledger, before);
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
