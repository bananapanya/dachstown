//! Claude Code: `~/.claude/sessions/<pid>.json`과 `~/.claude/projects/*/<세션>.jsonl`.

use super::{
    Fact, Facts, Limits, Reading, Spot, Tokens, Window, files::Program, hash, parse_time, project,
    shell, title, valid_id,
};
use serde::{
    Deserialize, Deserializer,
    de::{IgnoredAny, SeqAccess, Visitor},
};
use serde_json::{Value, value::RawValue};
use std::{fmt, path::PathBuf};

/// 실행 중인 프로세스마다 하나씩 있는 파일.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub pid: u32,
    pub session_id: String,
    pub started_at: Option<i64>,
    /// `busy`, `idle`, `waiting`. 옛 버전은 쓰지 않는다.
    pub status: Option<String>,
    // 아래는 없거나 모양이 달라져도 세션을 잃지 않게 읽는다.
    #[serde(default, deserialize_with = "text")]
    name: Option<String>,
    #[serde(default, deserialize_with = "text")]
    cwd: Option<String>,
    /// 세션이 도는 곳. `claude-desktop`, `claude-vscode`, `cli` 등.
    #[serde(default, deserialize_with = "text")]
    entrypoint: Option<String>,
    /// Claude 앱이 이 세션을 부르는 이름. `local_<UUID>`.
    #[serde(default, deserialize_with = "text")]
    host_session_id: Option<String>,
    /// `status`가 바뀐 시각.
    #[serde(default, deserialize_with = "time")]
    pub status_updated_at: Option<i64>,
}

fn text<'de, D: Deserializer<'de>>(d: D) -> Result<Option<String>, D::Error> {
    Ok(match Value::deserialize(d)? {
        Value::String(text) => Some(text),
        _ => None,
    })
}

fn time<'de, D: Deserializer<'de>>(d: D) -> Result<Option<i64>, D::Error> {
    Ok(Value::deserialize(d)?.as_i64())
}

/// 세션이 도는 편집기를 여는 주소의 앞부분. `programs`는 세션을 켠 프로그램들이고 가까운 것부터다.
/// Cursor에서 켠 세션에도 `claude-vscode`라고 적혀 있어, 무엇이 켰는지 봐야 안다.
pub fn editor(programs: &[PathBuf]) -> Option<&'static str> {
    programs.iter().find_map(|program| {
        // macOS는 앱의 이름을, Windows는 실행 파일의 이름을 본다.
        let names = program.to_str()?.split(['/', '\\']);
        names
            .filter_map(|name| name.strip_suffix(".app").or(name.strip_suffix(".exe")))
            .find_map(|name| match name {
                "Visual Studio Code" | "Code" => Some("vscode"),
                "Visual Studio Code - Insiders" | "Code - Insiders" => Some("vscode-insiders"),
                "Cursor" => Some("cursor"),
                _ => None,
            })
    })
}

impl Session {
    pub fn name(&self) -> Option<String> {
        title(self.name.as_deref()?)
    }

    pub fn project(&self) -> Option<String> {
        project(self.cwd.as_deref()?)
    }

    /// 이 세션을 여는 주소. 터미널에서 도는 세션은 여는 방법이 없다. `editor`는 세션이 도는 편집기를 알아본다.
    pub fn link(&self, editor: impl FnOnce() -> Option<&'static str>) -> Option<String> {
        match self.entrypoint.as_deref()? {
            // Claude 앱이 세션 목록에서 알려 주는 주소다. 문서에는 없어 바뀔 수 있다.
            "claude-desktop" => {
                let id = self.host_session_id.as_deref()?.strip_prefix("local_")?;
                valid_id(id).then(|| format!("claude://claude.ai/epitaxy/local_{id}"))
            }
            // https://code.claude.com/docs/en/vs-code-settings#launch-a-vs-code-tab-from-other-tools
            // 다른 편집기에서는 앞부분만 그 편집기의 것으로 바뀐다.
            "claude-vscode" => Some(format!(
                "{}://anthropic.claude-code/open?session={}",
                editor()?,
                self.session_id
            )),
            _ => None,
        }
    }
}

pub fn session(bytes: &[u8]) -> Option<Session> {
    let session: Session = serde_json::from_slice(bytes).ok()?;
    valid_id(&session.session_id).then_some(session)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Line<'a> {
    #[serde(rename = "type")]
    kind: Option<String>,
    timestamp: Option<String>,
    #[serde(default)]
    is_sidechain: bool,
    #[serde(default)]
    is_meta: bool,
    #[serde(default)]
    is_compact_summary: bool,
    #[serde(borrow)]
    message: Option<Message<'a>>,
}

#[derive(Deserialize)]
struct Message<'a> {
    id: Option<String>,
    stop_reason: Option<String>,
    #[serde(borrow, default)]
    content: Content<'a>,
    // 모양이 달라져도 줄 전체를 잃지 않게 펼치지 않고 둔다.
    #[serde(borrow)]
    usage: Option<&'a RawValue>,
}

#[derive(Default, Deserialize)]
#[serde(default)]
struct Usage {
    input_tokens: u64,
    output_tokens: u64,
    cache_creation_input_tokens: u64,
    cache_read_input_tokens: u64,
}

/// 글은 사용자가 쓴 것인지만 남기고 버린다.
#[derive(Default)]
struct Content<'a> {
    asked: bool,
    blocks: Vec<Block<'a>>,
}

#[derive(Deserialize)]
struct Block<'a> {
    #[serde(rename = "type")]
    kind: Option<String>,
    name: Option<String>,
    is_error: Option<bool>,
    id: Option<String>,
    tool_use_id: Option<String>,
    /// 입력과 결과는 클 수 있어 펼치지 않고 두었다가 필요한 것만 본다.
    #[serde(borrow)]
    input: Option<&'a RawValue>,
    #[serde(borrow)]
    content: Option<&'a RawValue>,
    text: Option<Asked>,
}

/// 명령과 훅 출력은 `<태그>`로 시작하므로 사용자가 쓴 글이 아니다.
struct Asked(bool);

fn asked(text: &str) -> bool {
    let text = text.trim_start();
    !text.is_empty() && !text.starts_with('<')
}

impl<'de> Deserialize<'de> for Asked {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct Seen;
        impl Visitor<'_> for Seen {
            type Value = Asked;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("text")
            }
            fn visit_str<E>(self, text: &str) -> Result<Asked, E> {
                Ok(Asked(asked(text)))
            }
        }
        d.deserialize_str(Seen)
    }
}

impl<'de: 'a, 'a> Deserialize<'de> for Content<'a> {
    fn deserialize<D: Deserializer<'de>>(d: D) -> Result<Self, D::Error> {
        struct Seen;
        impl<'de> Visitor<'de> for Seen {
            type Value = Content<'de>;
            fn expecting(&self, f: &mut fmt::Formatter) -> fmt::Result {
                f.write_str("text or blocks")
            }
            fn visit_str<E>(self, text: &str) -> Result<Content<'de>, E> {
                Ok(Content {
                    asked: asked(text),
                    blocks: Vec::new(),
                })
            }
            fn visit_unit<E>(self) -> Result<Content<'de>, E> {
                Ok(Content::default())
            }
            fn visit_seq<A: SeqAccess<'de>>(self, mut seq: A) -> Result<Content<'de>, A::Error> {
                let mut blocks = Vec::new();
                while let Some(block) = seq.next_element::<Block>()? {
                    blocks.push(block);
                }
                Ok(Content {
                    asked: false,
                    blocks,
                })
            }
            fn visit_map<A: serde::de::MapAccess<'de>>(
                self,
                mut map: A,
            ) -> Result<Content<'de>, A::Error> {
                while map.next_entry::<IgnoredAny, IgnoredAny>()?.is_some() {}
                Ok(Content::default())
            }
        }
        d.deserialize_any(Seen)
    }
}

fn spot(tool: &str) -> Spot {
    match tool {
        "Read" | "Grep" | "Glob" | "LS" | "LSP" | "NotebookRead" | "ToolSearch" => Spot::Read,
        "Edit" | "Write" | "MultiEdit" | "NotebookEdit" => Spot::Edit,
        "Bash" | "PowerShell" | "BashOutput" | "KillShell" | "Monitor" => Spot::Run,
        "WebFetch" | "WebSearch" => Spot::Web,
        "Agent" | "Task" | "Workflow" | "SendMessage" => Spot::Play,
        _ if tool.starts_with("mcp__") => {
            let tool = tool.to_ascii_lowercase();
            if ["browser", "chrome", "web", "fetch"]
                .iter()
                .any(|word| tool.contains(word))
            {
                Spot::Web
            } else {
                Spot::Plaza
            }
        }
        _ => Spot::Plaza,
    }
}

/// 도구 결과의 글. 글이거나 글 조각의 목록이다.
fn output(content: Option<&RawValue>) -> String {
    match content.map(|raw| serde_json::from_str(raw.get())) {
        Some(Ok(Value::String(text))) => text,
        Some(Ok(Value::Array(blocks))) => blocks
            .iter()
            .filter_map(|block| block.get("text")?.as_str())
            .collect::<Vec<_>>()
            .join("\n"),
        _ => String::new(),
    }
}

/// 사용자나 권한 규칙이 도구를 막았다. 일하다 틀린 것이 아니다.
fn refused(output: &str) -> bool {
    [
        "The user doesn't want to ",
        "Permission to use ",
        "Permission for this ",
        "Claude requested permissions ",
    ]
    .iter()
    .any(|start| output.starts_with(start))
}

/// 기록 한 줄을 읽는다. 모르는 줄과 깨진 줄은 건너뛴다.
pub fn line(bytes: &[u8], reading: &mut Reading, facts: &mut Facts) {
    let Ok(line) = serde_json::from_slice::<Line>(bytes) else {
        return;
    };
    let Some(message) = line.message else { return };
    let at = line.timestamp.as_deref().and_then(parse_time).unwrap_or(0);
    let usage = message
        .usage
        .and_then(|raw| serde_json::from_str::<Usage>(raw.get()).ok());
    if let (Some(id), Some(usage)) = (message.id.as_deref().map(hash), usage)
        && id != reading.billed
    {
        reading.billed = id;
        let tokens = Tokens {
            input: usage.input_tokens + usage.cache_creation_input_tokens,
            output: usage.output_tokens,
            cached: usage.cache_read_input_tokens,
        };
        facts.push((at, Fact::Spent(Program::Claude, tokens, Some(id))));
    }
    // 서브에이전트의 기록은 토큰만 센다.
    if line.is_sidechain {
        return;
    }
    match line.kind.as_deref() {
        Some("assistant") => {
            reading.open = true;
            for block in &message.content.blocks {
                if block.kind.as_deref() == Some("tool_use") {
                    let name = block.name.as_deref().unwrap_or_default();
                    let mut spot = spot(name);
                    if matches!(name, "Bash" | "PowerShell") {
                        let input = block
                            .input
                            .and_then(|raw| serde_json::from_str::<Value>(raw.get()).ok());
                        // 뒤에서 도는 명령은 결과가 아직 없다.
                        let later = input
                            .as_ref()
                            .is_some_and(|input| input["run_in_background"] == true);
                        let command = input.as_ref().and_then(shell::command);
                        let commands = shell::split(&command.unwrap_or_default());
                        if shell::reads(&commands) {
                            spot = Spot::Read;
                        }
                        if !later {
                            reading.watch(block.id.as_deref(), &commands);
                        }
                    }
                    facts.push((at, reading.use_tool(spot)));
                    reading.call(block.id.as_deref(), message.id.as_deref());
                }
            }
            if message.stop_reason.as_deref() == Some("end_turn") {
                // 응답 하나가 여러 줄로 나뉘어 `end_turn`이 되풀이되지만, 첫 줄에서 턴이 닫힌다.
                let id = message.id.as_deref().unwrap_or_default();
                facts.extend(reading.finish(id, at).map(|fact| (at, fact)));
            }
        }
        Some("user") => {
            let mut prompt = message.content.asked;
            for block in &message.content.blocks {
                match block.kind.as_deref() {
                    Some("tool_result") => {
                        let id = block.tool_use_id.as_deref();
                        let failed = block.is_error.unwrap_or(false);
                        let output = if failed || reading.awaits(id) {
                            output(block.content)
                        } else {
                            String::new()
                        };
                        reading.resolve(id, !failed, &output, at);
                        if !(failed && refused(&output)) {
                            facts.push((at, reading.result(id, failed)));
                        }
                    }
                    Some("text") => prompt |= block.text.as_ref().is_some_and(|text| text.0),
                    _ => {}
                }
            }
            if prompt && !line.is_meta && !line.is_compact_summary {
                // 중단된 턴은 `end_turn` 없이 끝나므로, 새 요청이 오면 앞의 것을 버린다.
                reading.drop_turn();
                reading.open = true;
            }
        }
        _ => {}
    }
}

/// Claude Code가 마지막으로 확인해 `.claude.json`에 적어 둔 사용 한도. 같은 파일에 있는 계정 정보는 읽지 않는다.
pub fn limits(bytes: &[u8]) -> Option<Limits> {
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Config {
        cached_usage_utilization: Cache,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct Cache {
        fetched_at_ms: i64,
        utilization: Windows,
    }
    #[derive(Deserialize)]
    struct Windows {
        five_hour: Option<Used>,
        seven_day: Option<Used>,
    }
    #[derive(Deserialize)]
    struct Used {
        utilization: Option<f64>,
        resets_at: Option<String>,
    }
    let cache = serde_json::from_slice::<Config>(bytes)
        .ok()?
        .cached_usage_utilization;
    let window = |minutes, used: Option<Used>| {
        let used = used?;
        let resets = used.resets_at?.replace("+00:00", "Z");
        Some(Window {
            minutes,
            used: used.utilization?.round() as u32,
            resets: parse_time(&resets)?,
        })
    };
    let windows = [
        window(300, cache.utilization.five_hour),
        window(10_080, cache.utilization.seven_day),
    ];
    windows.iter().any(Option::is_some).then_some(Limits {
        at: cache.fetched_at_ms,
        windows,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_the_tokens_of_a_response_once() {
        let part = |side: bool| {
            format!(
                r#"{{"type":"assistant","isSidechain":{side},"message":{{"id":"m9","content":[],"usage":{{"input_tokens":3,"cache_creation_input_tokens":40,"cache_read_input_tokens":900,"output_tokens":5}}}}}}"#
            )
        };
        let spent = Fact::Spent(
            Program::Claude,
            Tokens {
                input: 43,
                output: 5,
                cached: 900,
            },
            Some(hash("m9")),
        );
        for side in [false, true] {
            let mut reading = Reading::default();
            assert_eq!(run(&mut reading, &[&part(side), &part(side)]), [spent]);
            assert_eq!(reading.open, !side);
        }
    }

    #[test]
    fn reads_only_the_limits_from_the_settings() {
        let text = br#"{"oauthAccount":{"x":1},"cachedUsageUtilization":{"fetchedAtMs":7,"utilization":{
            "five_hour":null,"seven_day":{"utilization":41.6,"resets_at":"2026-12-31T05:00:00.123456+00:00"}}}}"#;
        let limits = limits(text).unwrap();
        assert_eq!((limits.at, limits.windows[0]), (7, None));
        let week = limits.windows[1].unwrap();
        assert_eq!((week.minutes, week.used), (10_080, 42));
        assert_eq!(Some(week.resets), parse_time("2026-12-31T05:00:00.123Z"));
        assert!(super::limits(b"{}").is_none());
    }

    fn run(reading: &mut Reading, lines: &[&str]) -> Vec<Fact> {
        let mut facts = Vec::new();
        for text in lines {
            line(text.as_bytes(), reading, &mut facts);
        }
        facts.into_iter().map(|(_, fact)| fact).collect()
    }

    const ASK: &str = r#"{"type":"user","message":{"content":"고쳐 줘"}}"#;
    const TOOL: &str = r#"{"type":"assistant","message":{"id":"m1","stop_reason":"tool_use","content":[{"type":"tool_use","name":"Bash","input":{"command":"secret"}}]}}"#;
    const GOOD: &str = r#"{"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"t","content":[{"type":"text","text":"x"}]}]}}"#;
    const BAD: &str = r#"{"type":"user","message":{"content":[{"type":"tool_result","is_error":true,"content":"x"}]}}"#;
    const END: &str = r#"{"type":"assistant","message":{"id":"m2","stop_reason":"end_turn","content":[{"type":"text","text":"done"}]}}"#;

    #[test]
    fn counts_a_turn_with_tools_once() {
        let mut reading = Reading::default();
        assert_eq!(
            run(&mut reading, &[ASK, TOOL, GOOD, END, END]),
            [
                Fact::Tool(Spot::Run),
                Fact::Ok,
                Fact::Turn(super::super::hash("m2"))
            ]
        );
        assert!(!reading.open);
    }

    #[test]
    fn leaves_out_turns_without_tools_and_interrupted_turns() {
        let mut reading = Reading::default();
        assert!(run(&mut reading, &[ASK, END]).is_empty());
        let stop = r#"{"type":"user","message":{"content":[{"type":"text","text":"[Request interrupted by user]"}]}}"#;
        assert_eq!(
            run(&mut reading, &[ASK, TOOL, stop, ASK, END]),
            [Fact::Tool(Spot::Run)]
        );
    }

    #[test]
    fn counts_errors_in_a_row() {
        let mut reading = Reading::default();
        assert_eq!(
            run(&mut reading, &[BAD, BAD, GOOD, BAD]),
            [Fact::Error(1), Fact::Error(2), Fact::Ok, Fact::Error(1)]
        );
    }

    #[test]
    fn counts_tools_called_together_as_one_mistake() {
        let call = |id: &str, message: &str| {
            format!(
                r#"{{"type":"assistant","message":{{"id":"{message}","content":[{{"type":"tool_use","id":"{id}","name":"Read"}}]}}}}"#
            )
        };
        let result = |id: &str, failed: bool, text: &str| {
            format!(
                r#"{{"type":"user","message":{{"content":[{{"type":"tool_result","tool_use_id":"{id}","is_error":{failed},"content":"{text}"}}]}}}}"#
            )
        };
        let lines = [
            call("a", "m1"),
            call("b", "m1"),
            call("c", "m1"),
            result("a", true, "x"),
            result("b", true, "x"),
            result("c", true, "x"),
            call("d", "m2"),
            // 사용자가 막은 도구는 오류도 성공도 아니다.
            result(
                "d",
                true,
                "The user doesn't want to proceed with this tool use.",
            ),
            call("e", "m3"),
            result("e", true, "x"),
        ];
        let lines: Vec<&str> = lines.iter().map(String::as_str).collect();
        let errors: Vec<Fact> = run(&mut Reading::default(), &lines)
            .into_iter()
            .filter(|fact| !matches!(fact, Fact::Tool(_)))
            .collect();
        let expected = [1, 1, 1, 2].map(Fact::Error);
        assert_eq!(errors, expected);
    }

    #[test]
    fn looking_through_the_shell_is_reading() {
        let bash = |command: &str| {
            let line = format!(
                r#"{{"type":"assistant","message":{{"id":"m","content":[{{"type":"tool_use","name":"Bash","input":{{"command":"{command}"}}}}]}}}}"#
            );
            run(&mut Reading::default(), &[&line])
        };
        assert_eq!(bash("cd a && grep -n x b | head"), [Fact::Tool(Spot::Read)]);
        assert_eq!(bash("cargo test"), [Fact::Tool(Spot::Run)]);
    }

    #[test]
    fn passes_over_side_chains_and_broken_lines() {
        let mut reading = Reading::default();
        let side = r#"{"type":"assistant","isSidechain":true,"message":{"content":[{"type":"tool_use","name":"Read"}]}}"#;
        let odd = r#"{"type":"assistant","message":{"content":{"new":"shape"}}}"#;
        assert!(run(&mut reading, &[side, odd, "{", "[]", r#"{"type":7}"#]).is_empty());
    }

    #[test]
    fn reads_session_files() {
        let now = br#"{"pid":7,"sessionId":"fb0e2867","cwd":"e:\\Work","startedAt":1,"status":"waiting"}"#;
        assert_eq!(session(now).unwrap().status.as_deref(), Some("waiting"));
        assert!(session(br#"{"pid":1,"sessionId":"../x"}"#).is_none());
    }

    #[test]
    fn names_a_session_and_finds_its_door() {
        let read = |more: &str| {
            session(format!(r#"{{"pid":1,"sessionId":"s-1",{more}}}"#).as_bytes()).unwrap()
        };
        let app = read(
            r#""name":"알림 기능","cwd":"/w/town","entrypoint":"claude-desktop","hostSessionId":"local_a-1""#,
        );
        assert_eq!(app.name().as_deref(), Some("알림 기능"));
        assert_eq!(app.project().as_deref(), Some("town"));
        let door = "claude://claude.ai/epitaxy/local_a-1";
        assert_eq!(app.link(|| None).as_deref(), Some(door));
        let code = read(r#""entrypoint":"claude-vscode""#);
        let door = "cursor://anthropic.claude-code/open?session=s-1";
        assert_eq!(code.link(|| Some("cursor")).as_deref(), Some(door));
        assert_eq!(code.link(|| None), None);
        // 터미널, 옛 버전, 주소를 벗어나는 ID, 모양이 달라진 값.
        for more in [
            r#""entrypoint":"cli""#,
            r#""status":"idle""#,
            r#""entrypoint":"claude-desktop","hostSessionId":"local_a/../b?c""#,
            r#""entrypoint":"claude-desktop","hostSessionId":7,"name":{"a":1},"cwd":[]"#,
        ] {
            let session = read(more);
            let link = session.link(|| Some("vscode"));
            assert_eq!((link, session.name()), (None, None), "{more}");
        }
        assert_eq!(read(r#""statusUpdatedAt":7"#).status_updated_at, Some(7));
        assert_eq!(read(r#""statusUpdatedAt":"7""#).status_updated_at, None);
    }

    #[test]
    fn tells_editors_apart() {
        let inside = |paths: &[&str]| {
            let paths: Vec<PathBuf> = paths.iter().map(PathBuf::from).collect();
            editor(&paths)
        };
        let helper =
            "Contents/Frameworks/Code Helper (Plugin).app/Contents/MacOS/Code Helper (Plugin)";
        let app = |name: &str| format!("/Applications/{name}.app/{helper}");
        let program = "/Users/me/.vscode/extensions/anthropic.claude-code/claude";
        let code = app("Visual Studio Code");
        assert_eq!(inside(&[program, &code]), Some("vscode"));
        let insiders = app("Visual Studio Code - Insiders");
        assert_eq!(inside(&[program, &insiders]), Some("vscode-insiders"));
        // 터미널에서 켠 편집기라도 세션에 가까운 것이 맞다.
        assert_eq!(inside(&[&app("Cursor"), &code]), Some("cursor"));
        let windows = r"C:\Users\me\AppData\Local\Programs\cursor\Cursor.exe";
        assert_eq!(inside(&[windows]), Some("cursor"));
        assert_eq!(inside(&[r"C:\Code\Other.exe", "/bin/zsh"]), None);
    }
}
