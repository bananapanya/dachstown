//! Codex: `~/.codex/sessions/Y/M/D/rollout-<시각>-<세션>.jsonl`.
//! 승인 대기를 알리는 기록은 없다.

use super::{Facts, Reading, Spot, parse_time, shell, valid_id};
use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
struct Line {
    #[serde(rename = "type")]
    kind: Option<String>,
    timestamp: Option<String>,
    payload: Option<Payload>,
}

#[derive(Deserialize)]
struct Payload {
    #[serde(rename = "type")]
    kind: Option<String>,
    name: Option<String>,
    turn_id: Option<String>,
    root_turn_id: Option<String>,
    call_id: Option<String>,
    arguments: Option<Value>,
    output: Option<Value>,
    exit_code: Option<i64>,
    item: Option<Item>,
    /// 어디서 시작했는지. 다른 세션이 부른 세션은 `{"subagent": …}`다.
    source: Option<Value>,
}

#[derive(Deserialize)]
struct Item {
    #[serde(rename = "type")]
    kind: Option<String>,
    status: Option<String>,
}

/// `rollout-<시각>-<UUID>.jsonl`에서 세션 ID.
pub fn session_of(name: &str) -> Option<&str> {
    let stem = name.strip_prefix("rollout-")?.strip_suffix(".jsonl")?;
    let id = stem.get(stem.len().checked_sub(36)?..)?;
    valid_id(id).then_some(id)
}

fn spot(tool: &str) -> Spot {
    match tool {
        "exec" | "exec_command" | "shell" | "shell_command" | "write_stdin" | "wait" => Spot::Run,
        "apply_patch" => Spot::Edit,
        "view_image" | "read_file" | "grep_files" | "list_dir" => Spot::Read,
        "web_search" | "js" => Spot::Web,
        "spawn_agent" | "send_input" | "wait_agent" => Spot::Play,
        _ => Spot::Plaza,
    }
}

pub fn line(bytes: &[u8], reading: &mut Reading, facts: &mut Facts) {
    let Ok(Line {
        kind: Some(kind),
        timestamp,
        payload: Some(payload),
    }) = serde_json::from_slice::<Line>(bytes)
    else {
        return;
    };
    let at = timestamp.as_deref().and_then(parse_time).unwrap_or(0);
    let inner = payload.kind.as_deref().unwrap_or_default();
    match (kind.as_str(), inner) {
        ("session_meta", _) => {
            reading.side = payload
                .source
                .is_some_and(|source| source.get("subagent").is_some());
        }
        ("event_msg", "task_started") => {
            reading.drop_turn();
            reading.open = true;
        }
        ("event_msg", "task_complete") => {
            let child = payload
                .root_turn_id
                .is_some_and(|root| Some(&root) != payload.turn_id.as_ref());
            if child {
                reading.drop_turn();
            } else {
                let id = payload.turn_id.unwrap_or_default();
                facts.extend(reading.finish(&id, at).map(|fact| (at, fact)));
            }
        }
        ("event_msg", "turn_aborted") => reading.drop_turn(),
        ("event_msg", "item_completed") => {
            let Some(item) = payload.item else { return };
            if item.kind.as_deref() == Some("FileChange") {
                facts.push((at, reading.use_tool(Spot::Edit)));
            }
            match item.status.as_deref() {
                Some("failed") => facts.push((at, reading.result(None, true))),
                Some("completed") => facts.push((at, reading.result(None, false))),
                _ => {}
            }
        }
        ("response_item", "function_call" | "custom_tool_call") => {
            let name = payload.name.as_deref().unwrap_or_default();
            let mut spot = spot(name);
            if matches!(name, "exec_command" | "shell" | "shell_command" | "exec") {
                let command = payload.arguments.as_ref().and_then(shell::command);
                let commands = shell::split(&command.unwrap_or_default());
                if shell::reads(&commands) {
                    spot = Spot::Read;
                }
                reading.watch(payload.call_id.as_deref(), &commands);
            }
            facts.push((at, reading.use_tool(spot)));
        }
        ("event_msg", "exec_command_end") => {
            let id = payload.call_id.as_deref();
            reading.resolve(id, payload.exit_code == Some(0), "", at);
        }
        ("response_item", "function_call_output") if !reading.pending.is_empty() => {
            if let Some(output) = payload.output {
                let text = output.as_str().unwrap_or_default();
                let parsed = serde_json::from_str::<Value>(text).ok();
                let code = parsed
                    .as_ref()
                    .unwrap_or(&output)
                    .pointer("/metadata/exit_code")
                    .and_then(Value::as_i64)
                    .or_else(|| {
                        text.lines()
                            .take_while(|line| *line != "Output:")
                            .take(6)
                            .find_map(|line| {
                                line.strip_prefix("Process exited with code ")?
                                    .trim()
                                    .parse()
                                    .ok()
                            })
                    });
                if let Some(code) = code {
                    reading.resolve(payload.call_id.as_deref(), code == 0, text, at);
                }
            }
        }
        ("response_item", "local_shell_call") => facts.push((at, reading.use_tool(Spot::Run))),
        ("response_item", "web_search_call") => facts.push((at, reading.use_tool(Spot::Web))),
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::super::{Fact, hash};
    use super::*;

    fn run(lines: &[&str]) -> (Reading, Vec<Fact>) {
        let (mut reading, mut facts) = (Reading::default(), Vec::new());
        for text in lines {
            line(text.as_bytes(), &mut reading, &mut facts);
        }
        (reading, facts.into_iter().map(|(_, fact)| fact).collect())
    }

    const START: &str = r#"{"type":"event_msg","payload":{"type":"task_started","turn_id":"t1"}}"#;
    const CALL: &str =
        r#"{"type":"response_item","payload":{"type":"custom_tool_call","name":"exec"}}"#;
    const FAIL: &str = r#"{"type":"event_msg","payload":{"type":"item_completed","item":{"type":"CommandExecution","status":"failed"}}}"#;
    const DONE: &str = r#"{"type":"event_msg","payload":{"type":"task_complete","turn_id":"t1","root_turn_id":"t1"}}"#;

    #[test]
    fn counts_a_completed_turn_and_failed_items() {
        let (reading, facts) = run(&[START, CALL, FAIL, FAIL, DONE]);
        assert_eq!(
            facts,
            [
                Fact::Tool(Spot::Run),
                Fact::Error(1),
                Fact::Error(2),
                Fact::Turn(hash("t1"))
            ]
        );
        assert!(!reading.open);
    }

    #[test]
    fn leaves_out_aborted_turns_and_called_sessions() {
        let abort = r#"{"type":"event_msg","payload":{"type":"turn_aborted","turn_id":"t1"}}"#;
        assert_eq!(run(&[START, CALL, abort]).1, [Fact::Tool(Spot::Run)]);
        let called = r#"{"type":"session_meta","payload":{"source":{"subagent":{"other":"x"}}}}"#;
        assert_eq!(run(&[called, START, CALL, DONE]).1, [Fact::Tool(Spot::Run)]);
        let own = r#"{"type":"session_meta","payload":{"source":"vscode"}}"#;
        assert!(!run(&[own]).0.side);
    }

    #[test]
    fn finds_the_session_in_a_file_name() {
        let id = "01999999-aaaa-7bbb-8ccc-0123456789ab";
        let name = format!("rollout-2026-12-26T10-00-00-{id}.jsonl");
        assert_eq!(session_of(&name), Some(id));
        assert_eq!(session_of("rollout-x.jsonl"), None);
    }
}
