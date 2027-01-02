//! 세션과 기록 파일 찾기, 늘어난 부분만 읽기.

use super::{Facts, Limits, Reading, claude, codex, hash, process, valid_id};
use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    fs,
    io::{BufRead, BufReader, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum Program {
    Claude,
    Codex,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Busy,
    Idle,
    Waiting,
    /// 프로세스가 알려 주지 않는다. 기록에서 턴이 열려 있는지로 정한다.
    Unknown,
}

/// 지금 켜진 세션.
#[derive(Debug, Clone)]
pub struct Live {
    pub program: Program,
    pub id: String,
    pub status: Status,
    pub record: Option<PathBuf>,
    /// 기록이나 상태가 마지막으로 바뀐 시각.
    pub touched: Option<SystemTime>,
    /// 방금까지 기록이 늘어난 서브에이전트 수.
    pub pups: u32,
    /// 프로그램에 보이는 세션 이름.
    pub name: Option<String>,
    pub project: Option<String>,
    /// 이 세션을 여는 주소.
    pub link: Option<String>,
    /// 승인을 기다리기 시작한 시각. 세션이 적어 두지 않으면 모른다.
    pub asked: Option<i64>,
}

/// 서브에이전트에는 살아 있다는 표시가 없어 최근에 기록이 늘었는지로 본다.
const PUP_AGE: Duration = Duration::from_secs(60);
/// 이보다 긴 줄은 버린다.
const LONGEST: u64 = 8 << 20;

pub struct Folders {
    pub claude: PathBuf,
    pub codex: PathBuf,
    /// Claude Code의 설정. 사용 한도를 여기에 적어 둔다.
    settings: PathBuf,
    /// 세션 ID로 찾은 기록 파일. 세션의 기록은 한자리에 머문다.
    found: HashMap<String, PathBuf>,
    /// Codex 세션의 이름과 그것을 적은 파일이 바뀐 시각.
    names: (Option<SystemTime>, HashMap<String, String>),
    /// Codex 세션의 프로젝트. 기록 첫 줄에 있어 한 번만 읽는다.
    projects: HashMap<String, String>,
    codex_app: Option<(std::time::Instant, bool)>,
    /// 편집기의 확장에서 켠 세션(프로세스와 시작한 시각)이 도는 편집기의 주소. 한 번만 알아본다.
    editors: HashMap<(u32, Option<i64>), Option<&'static str>>,
}

impl Folders {
    /// Claude Code와 Codex가 스스로 따르는 환경 변수를 똑같이 따른다.
    pub fn from_env() -> Option<Self> {
        let home = std::env::home_dir();
        let folder = |variable: &str, name: &str| {
            std::env::var_os(variable)
                .map(PathBuf::from)
                .or_else(|| Some(home.as_ref()?.join(name)))
        };
        let mut folders = Self::new(
            folder("CLAUDE_CONFIG_DIR", ".claude")?,
            folder("CODEX_HOME", ".codex")?,
        );
        // 폴더를 따로 정하지 않았으면 설정은 `.claude` 안이 아니라 옆에 있다.
        if let (None, Some(home)) = (std::env::var_os("CLAUDE_CONFIG_DIR"), &home) {
            folders.settings = home.join(".claude.json");
        }
        Some(folders)
    }

    pub fn new(claude: PathBuf, codex: PathBuf) -> Self {
        Self {
            settings: claude.join(".claude.json"),
            claude,
            codex,
            found: HashMap::new(),
            names: (None, HashMap::new()),
            projects: HashMap::new(),
            codex_app: None,
            editors: HashMap::new(),
        }
    }

    pub fn live(&mut self) -> Vec<Live> {
        let mut live = self.live_claude();
        live.extend(self.live_codex());
        live
    }

    fn live_claude(&mut self) -> Vec<Live> {
        let mut live: Vec<Live> = Vec::new();
        for path in entries(&self.claude.join("sessions")) {
            // 옆에 있는 `<pid>.<hex>.key` 파일은 열지 않는다.
            let stem = path.file_stem().and_then(|s| s.to_str()).unwrap_or("");
            if path.extension().is_none_or(|e| e != "json")
                || !stem.bytes().all(|b| b.is_ascii_digit())
            {
                continue;
            }
            let Some(session) = fs::read(&path).ok().and_then(|b| claude::session(&b)) else {
                continue;
            };
            if !process::alive(session.pid, session.started_at)
                || live.iter().any(|l| l.id == session.session_id)
            {
                continue;
            }
            let record = self.claude_record(&session.session_id);
            // 아직 아무것도 묻지 않은 세션은 기록이 없어 세션 파일로 본다.
            let touched = changed(record.as_deref().unwrap_or(&path));
            let process = (session.pid, session.started_at);
            let link = session.link(|| {
                let editor = || claude::editor(&process::programs(session.pid));
                *self.editors.entry(process).or_insert_with(editor)
            });
            live.push(Live {
                program: Program::Claude,
                status: match session.status.as_deref() {
                    Some("busy") => Status::Busy,
                    Some("idle") => Status::Idle,
                    Some("waiting") => Status::Waiting,
                    _ => Status::Unknown,
                },
                pups: record.as_deref().map_or(0, pups),
                record,
                touched,
                name: session.name(),
                project: session.project(),
                link,
                asked: session.status_updated_at,
                id: session.session_id,
            });
        }
        live
    }

    fn claude_record(&mut self, id: &str) -> Option<PathBuf> {
        if let Some(path) = self.found.get(id).filter(|p| p.is_file()) {
            return Some(path.clone());
        }
        let name = format!("{id}.jsonl");
        // 폴더를 옮긴 세션은 같은 이름이 둘일 수 있다. 최근 것이 지금 쓰는 것이다.
        let path = entries(&self.claude.join("projects"))
            .into_iter()
            .map(|project| project.join(&name))
            .filter_map(|path| Some((changed(&path)?, path)))
            .max()?
            .1;
        self.found.insert(id.to_owned(), path.clone());
        Some(path)
    }

    /// 쓰기 잠금이 잡혀 있는 세션이 실행 중이다. 기록이 없으면 아직 아무것도 묻지 않은 세션이다.
    fn live_codex(&mut self) -> Vec<Live> {
        let held: Vec<String> = entries(&self.codex.join("thread-writer-locks"))
            .into_iter()
            .filter_map(|path| {
                let id = path.file_name()?.to_str()?.strip_suffix(".lock")?;
                (id.len() == 36 && valid_id(id) && held(&path)).then(|| id.to_owned())
            })
            .collect();
        if held.iter().any(|id| !self.found.contains_key(id)) {
            for path in self.codex_records() {
                let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                if let Some(id) = codex::session_of(name) {
                    self.found.insert(id.to_owned(), path.clone());
                }
            }
        }
        if !held.is_empty() {
            self.read_names();
            if self
                .codex_app
                .is_none_or(|(at, _)| at.elapsed() >= Duration::from_secs(300))
            {
                self.codex_app = Some((std::time::Instant::now(), codex::app_available()));
            }
        }
        held.into_iter()
            .filter_map(|id| {
                let record = self.found.get(&id)?.clone();
                if !self.projects.contains_key(&id)
                    && let Some(project) = first_line(&record).and_then(|l| codex::project_of(&l))
                {
                    self.projects.insert(id.clone(), project);
                }
                Some(Live {
                    program: Program::Codex,
                    status: Status::Unknown,
                    touched: changed(&record),
                    record: Some(record),
                    pups: 0,
                    name: self.names.1.get(&id).cloned(),
                    project: self.projects.get(&id).cloned(),
                    link: codex::thread_link(
                        &id,
                        self.codex_app.is_some_and(|(_, available)| available),
                    ),
                    asked: None,
                    id,
                })
            })
            .collect()
    }

    fn read_names(&mut self) {
        let path = self.codex.join("session_index.jsonl");
        let at = changed(&path);
        if at != self.names.0 {
            let index = fs::read_to_string(&path).unwrap_or_default();
            self.names = (at, codex::names(&index));
        }
    }

    fn codex_records(&self) -> Vec<PathBuf> {
        let mut folders = vec![self.codex.join("sessions")];
        for _ in 0..3 {
            folders = folders.iter().flat_map(|f| entries(f)).collect();
        }
        folders.iter().flat_map(|f| entries(f)).collect()
    }

    pub fn claude_limits(&self) -> Option<Limits> {
        claude::limits(&fs::read(&self.settings).ok()?)
    }

    /// `since` 뒤에 쓰인 서브에이전트의 기록.
    pub fn pups(&self, since: i64) -> Vec<PathBuf> {
        entries(&self.claude.join("projects"))
            .iter()
            .flat_map(|project| entries(project))
            .filter(|path| path.extension().is_none())
            .flat_map(|session| pup_records(&session))
            .filter(|path| modified(path).is_some_and(|at| at >= since))
            .collect()
    }

    /// `since` 뒤에 쓰인 모든 기록 파일. 앱이 꺼져 있던 동안 끝난 세션도 들어 있다.
    pub fn records(&self, since: i64) -> Vec<(Program, PathBuf)> {
        let claude = entries(&self.claude.join("projects"))
            .into_iter()
            .flat_map(|project| entries(&project))
            .filter(|path| path.extension().is_some_and(|e| e == "jsonl"))
            .map(|path| (Program::Claude, path));
        let codex = self
            .codex_records()
            .into_iter()
            .filter(|path| {
                let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
                codex::session_of(name).is_some()
            })
            .map(|path| (Program::Codex, path));
        claude
            .chain(codex)
            .filter(|(_, path)| modified(path).is_some_and(|at| at >= since))
            .collect()
    }
}

/// 저장 파일에 폴더 이름이 남지 않게 경로 대신 쓰는 이름.
pub fn key(path: &Path) -> String {
    format!("{:016x}", hash(&path.to_string_lossy()))
}

fn entries(folder: &Path) -> Vec<PathBuf> {
    fs::read_dir(folder)
        .map(|entries| entries.flatten().map(|e| e.path()).collect())
        .unwrap_or_default()
}

fn changed(path: &Path) -> Option<SystemTime> {
    fs::metadata(path).ok()?.modified().ok()
}

fn modified(path: &Path) -> Option<i64> {
    let at = changed(path)?.duration_since(UNIX_EPOCH).ok()?;
    Some(at.as_millis() as i64)
}

fn first_line(path: &Path) -> Option<String> {
    let file = fs::File::open(path).ok()?;
    let mut line = String::new();
    BufReader::new(file.take(LONGEST))
        .read_line(&mut line)
        .ok()?;
    Some(line)
}

/// 직접 부른 서브에이전트는 `subagents/`에, 워크플로가 부른 것은 `subagents/workflows/<실행>/`에 있다.
fn pup_records(session: &Path) -> Vec<PathBuf> {
    let folder = session.join("subagents");
    let mut folders = entries(&folder.join("workflows"));
    folders.push(folder);
    folders
        .iter()
        .flat_map(|folder| entries(folder))
        .filter(|path| {
            // 워크플로 폴더에는 진행을 적는 `journal.jsonl`도 있다.
            let name = path.file_name().and_then(|n| n.to_str()).unwrap_or("");
            name.starts_with("agent-") && name.ends_with(".jsonl")
        })
        .collect()
}

fn pups(record: &Path) -> u32 {
    let now = SystemTime::now();
    pup_records(&record.with_extension(""))
        .iter()
        .filter_map(|path| changed(path))
        .filter(|at| now.duration_since(*at).is_ok_and(|age| age < PUP_AGE))
        .count() as u32
}

/// Codex는 `File::try_lock`으로 잠근다. 같은 방법으로 공유 잠금을 청하면 잡혀 있을 때 실패한다.
/// 여기서 잡은 잠금은 파일을 닫으며 바로 놓는다.
fn held(path: &Path) -> bool {
    fs::File::open(path)
        .is_ok_and(|file| matches!(file.try_lock_shared(), Err(fs::TryLockError::WouldBlock)))
}

/// 늘어난 부분을 한 줄씩 읽는다. 기록은 수십 MB까지 커져 통째로 올리지 않는다. 쓰다 만 줄은 다음에
/// 처음부터 다시 읽으므로, 어디서 멈춰도 `reading`은 언제나 줄이 끝난 자리를 가리킨다. 처음 보는 기록이거나
/// 새로 쓰인 기록이라 첫 줄부터 읽었으면 참이다.
pub fn read(program: Program, path: &Path, reading: &mut Reading, facts: &mut Facts) -> bool {
    read_until(program, path, u64::MAX, reading, facts)
}

/// `end`까지만 읽는다.
pub fn read_until(
    program: Program,
    path: &Path,
    end: u64,
    reading: &mut Reading,
    facts: &mut Facts,
) -> bool {
    let Ok(file) = fs::File::open(path) else {
        return false;
    };
    let size = file.metadata().map_or(0, |m| m.len());
    if size < reading.offset {
        // 처음부터 다시 쓰인 파일. 이미 센 턴은 장부가 걸러 낸다.
        *reading = Reading::default();
    }
    let whole = reading.offset == 0;
    let mut file = BufReader::new(file);
    if size == reading.offset || file.seek(SeekFrom::Start(reading.offset)).is_err() {
        return whole;
    }
    let mut line = Vec::new();
    while reading.offset < end {
        line.clear();
        let Ok(length) = file.by_ref().take(LONGEST).read_until(b'\n', &mut line) else {
            return whole;
        };
        if let Some(line) = line.strip_suffix(b"\n") {
            match program {
                Program::Claude => claude::line(line, reading, facts),
                Program::Codex => codex::line(line, reading, facts),
            }
        } else if (length as u64) < LONGEST {
            return whole;
        }
        // 너무 긴 줄은 건너뛴다. 남은 꼬리는 JSON이 아니어서 저절로 버려진다.
        reading.offset += length as u64;
    }
    whole
}

#[cfg(test)]
mod tests {
    use super::super::Fact;
    use super::*;
    use std::io::Write;

    struct Temp(PathBuf);
    impl Temp {
        fn new(name: &str) -> Self {
            let path =
                std::env::temp_dir().join(format!("dachstown-{name}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            Self(path)
        }
        fn put(&self, name: &str, text: &str) -> PathBuf {
            let path = self.0.join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(&path, text).unwrap();
            path
        }
    }
    impl Drop for Temp {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    const BAD: &str =
        r#"{"type":"user","message":{"content":[{"type":"tool_result","is_error":true}]}}"#;

    #[test]
    fn waits_for_a_line_to_end() {
        let temp = Temp::new("lines");
        let path = temp.put("a.jsonl", &format!("{BAD}\n{}", &BAD[..30]));
        let (mut reading, mut facts) = (Reading::default(), Vec::new());
        read(Program::Claude, &path, &mut reading, &mut facts);
        assert_eq!(facts.len(), 1);
        assert_eq!(reading.offset, BAD.len() as u64 + 1);
        let mut file = fs::OpenOptions::new().append(true).open(&path).unwrap();
        writeln!(file, "{}", &BAD[30..]).unwrap();
        read(Program::Claude, &path, &mut reading, &mut facts);
        assert_eq!(facts.last().unwrap().1, Fact::Error(2));
    }

    #[test]
    fn passes_over_a_line_longer_than_a_read() {
        let temp = Temp::new("long");
        let path = temp.put(
            "a.jsonl",
            &format!("{}\n{BAD}\n", "x".repeat(LONGEST as usize + 9)),
        );
        let (mut reading, mut facts) = (Reading::default(), Vec::new());
        read(Program::Claude, &path, &mut reading, &mut facts);
        assert_eq!(facts.len(), 1);
    }

    #[test]
    fn reads_a_rewritten_file_again() {
        let temp = Temp::new("rewritten");
        let path = temp.put("a.jsonl", &format!("{BAD}\n"));
        let mut reading = Reading {
            offset: 9_999,
            streak: 5,
            ..Reading::default()
        };
        let mut facts = Vec::new();
        read(Program::Claude, &path, &mut reading, &mut facts);
        assert_eq!(facts[0].1, Fact::Error(1));
    }

    #[test]
    fn finds_running_sessions_and_their_records() {
        let temp = Temp::new("live");
        let me = std::process::id();
        temp.put(
            "claude/sessions/1.json",
            &format!(r#"{{"pid":{me},"sessionId":"live-1","status":"busy","name":"할 일"}}"#),
        );
        temp.put(
            "claude/sessions/2.json",
            r#"{"pid":0,"sessionId":"dead-1"}"#,
        );
        temp.put("claude/sessions/3.json", "broken");
        temp.put("claude/projects/p/live-1.jsonl", "{}\n");
        temp.put("claude/projects/p/live-1/subagents/agent-x.jsonl", "{}\n");
        temp.put("claude/projects/p/live-1/subagents/agent-x.meta.json", "{}");
        let run = "claude/projects/p/live-1/subagents/workflows/wf_1";
        temp.put(&format!("{run}/agent-y.jsonl"), "{}\n");
        temp.put(&format!("{run}/agent-z.jsonl"), "{}\n");
        temp.put(&format!("{run}/journal.jsonl"), "{}\n");
        let id = "01999999-aaaa-7bbb-8ccc-0123456789ab";
        let lock = temp.put(&format!("codex/thread-writer-locks/{id}.lock"), "");
        temp.put(
            &format!("codex/sessions/2026/12/26/rollout-2026-12-26T10-00-00-{id}.jsonl"),
            r#"{"type":"session_meta","payload":{"cwd":"/w/town"}}"#,
        );
        let named = |name: &str| format!(r#"{{"id":"{id}","thread_name":"{name}"}}"#);
        temp.put(
            "codex/session_index.jsonl",
            &format!("{}\nbroken\n{}\n", named("처음"), named("나중")),
        );
        let mut folders = Folders::new(temp.0.join("claude"), temp.0.join("codex"));
        let live = folders.live();
        assert_eq!(live.len(), 1);
        assert_eq!((live[0].status, live[0].pups), (Status::Busy, 3));
        assert!(live[0].record.is_some());
        assert_eq!(live[0].name.as_deref(), Some("할 일"));

        let writer = fs::File::open(&lock).unwrap();
        writer.lock().unwrap();
        let codex = &folders.live()[1];
        assert_eq!(codex.program, Program::Codex);
        assert_eq!(codex.name.as_deref(), Some("나중"));
        assert_eq!(codex.project.as_deref(), Some("town"));
        assert_eq!(folders.records(0).len(), 2);
        assert!(folders.records(i64::MAX).is_empty());
    }
}
