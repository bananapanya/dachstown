//! Claude Code: `~/.claude/sessions/<pid>.json`과 `~/.claude/projects/*/<세션>.jsonl`.

use super::{Facts, Reading, Spot, parse_time, shell, valid_id};
use serde::{
    Deserialize, Deserializer,
    de::{IgnoredAny, SeqAccess, Visitor},
};
use serde_json::{Value, value::RawValue};
use std::fmt;

/// 실행 중인 프로세스마다 하나씩 있는 파일.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub pid: u32,
    pub session_id: String,
    pub started_at: Option<i64>,
    /// `busy`, `idle`, `waiting`. 옛 버전은 쓰지 않는다.
    pub status: Option<String>,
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
    let Some(message) = line.message.filter(|_| !line.is_sidechain) else {
        return;
    };
    let at = line.timestamp.as_deref().and_then(parse_time).unwrap_or(0);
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

#[cfg(test)]
mod tests {
    use super::super::Fact;
    use super::*;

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
}
