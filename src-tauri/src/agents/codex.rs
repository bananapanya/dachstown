//! Codex: `~/.codex/sessions/Y/M/D/rollout-<시각>-<세션>.jsonl`.
//! 승인 대기를 알리는 기록은 없다.

use super::{Facts, Reading, Spot, parse_time, shell, valid_id};
use serde::Deserialize;
use serde_json::{Value, json};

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
    /// `exec`는 도구를 부르는 자바스크립트를 여기에 적는다.
    input: Option<Value>,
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
    // 종류마다 모양이 다를 수 있어 펼치지 않고 둔다. 하나라도 어긋나면 줄 전체를 잃는다.
    id: Option<Value>,
    command: Option<Value>,
    exit_code: Option<Value>,
    aggregated_output: Option<Value>,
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

/// `exec`에 적힌 자바스크립트가 하는 일. `tools.<이름>(…)`으로 부르는 도구 가운데 읽기가 아닌 첫 일을 고른다.
fn script(source: &str) -> Spot {
    let commands = shell::literals(source, "cmd");
    let called = source.split("tools.").skip(1).map(|rest| {
        let end = rest.find(|c: char| !c.is_ascii_alphanumeric() && c != '_');
        &rest[..end.unwrap_or(rest.len())]
    });
    // 변수에 담긴 명령은 무엇인지 알 수 없어 읽기로 치지 않는다.
    let known = source.matches("tools.exec_command").count() == commands.len();
    let looks = known
        && commands
            .iter()
            .all(|text| shell::reads(&shell::split(text)));
    let mut found = None;
    for name in called {
        let spot = match name {
            "exec_command" if looks => Spot::Read,
            // 고친 파일은 `FileChange`가 따로 센다.
            "apply_patch" => continue,
            _ => spot(name),
        };
        if spot != Spot::Read {
            return spot;
        }
        found = Some(spot);
    }
    found.unwrap_or(Spot::Run)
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
            // `function_call`로 부른 명령은 그 결과에서 확인한다. `exec` 속의 명령은 여기에만 남는다.
            if item.kind.as_deref() == Some("CommandExecution") && reading.pending.is_empty() {
                let command = json!({ "command": item.command });
                let commands = shell::split(&shell::command(&command).unwrap_or_default());
                let text = |value: &Option<Value>| {
                    value.as_ref().and_then(Value::as_str).map(str::to_owned)
                };
                let id = text(&item.id);
                reading.watch(id.as_deref(), &commands);
                let ok = item.exit_code.and_then(|code| code.as_i64()) == Some(0);
                let output = text(&item.aggregated_output).unwrap_or_default();
                reading.resolve(id.as_deref(), ok, &output, at);
            }
        }
        ("response_item", "function_call" | "custom_tool_call") => {
            let name = payload.name.as_deref().unwrap_or_default();
            let mut spot = spot(name);
            let source = payload.input.as_ref().and_then(Value::as_str);
            if let ("exec", Some(source)) = (name, source) {
                spot = script(source);
            } else if matches!(name, "exec_command" | "shell" | "shell_command" | "exec") {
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
    use super::super::{Fact, Milestone, hash};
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
    fn tells_what_a_script_does() {
        for (source, expected) in [
            (
                r#"const r = await tools.exec_command({cmd:"cat a.rs"}); text(r.output)"#,
                Spot::Read,
            ),
            (
                "await tools.exec_command({ cmd: `cd x && rg -n 'a' src | head`, workdir: d })",
                Spot::Read,
            ),
            (
                "tools.exec_command({cmd:'ls'}); tools.view_image({path:'a.png'})",
                Spot::Read,
            ),
            (
                "tools.exec_command({cmd:'ls'}); tools.exec_command({cmd:'cargo test'})",
                Spot::Run,
            ),
            (
                "for (const cmd of list) await tools.exec_command({cmd})",
                Spot::Run,
            ),
            ("tools.view_image({path:'a.png'})", Spot::Read),
            ("tools.write_stdin({session_id: 1, chars: ''})", Spot::Run),
            ("tools.image_gen__imagegen({prompt:'x'})", Spot::Plaza),
            ("tools.apply_patch(patch)", Spot::Run),
            ("text(1)", Spot::Run),
        ] {
            let call = json!({"type":"response_item","payload":
                {"type":"custom_tool_call","call_id":"c","name":"exec","input":source}});
            assert_eq!(
                run(&[&call.to_string()]).1,
                [Fact::Tool(expected)],
                "{source}"
            );
        }
    }

    #[test]
    fn celebrates_git_run_inside_a_script() {
        let done = |id: &str, script: &str, code: i64, output: &str| {
            json!({"type":"event_msg","timestamp":"2026-12-27T00:00:00.000Z","payload":
                {"type":"item_completed","item":{"type":"CommandExecution","id":id,
                 "command":["/bin/zsh","-lc",script],"exit_code":code,
                 "status":if code == 0 {"completed"} else {"failed"},"aggregated_output":output}}})
            .to_string()
        };
        let commit = done("exec-1", "git add -A && git commit -qm secret", 0, "");
        let push = done("exec-2", "git push", 0, "");
        let failed = done("exec-3", "git push", 1, "error: failed to push some refs");
        let (reading, _) = run(&[
            START,
            &commit,
            &commit,
            &push,
            &failed,
            &done("exec-4", "ls", 0, ""),
        ]);
        let kinds: Vec<_> = reading.notices.iter().map(|n| n.kind).collect();
        assert_eq!(kinds, [Milestone::Commit, Milestone::Push]);
        assert!(reading.pending.is_empty());
    }

    #[test]
    fn finds_the_session_in_a_file_name() {
        let id = "01999999-aaaa-7bbb-8ccc-0123456789ab";
        let name = format!("rollout-2026-12-26T10-00-00-{id}.jsonl");
        assert_eq!(session_of(&name), Some(id));
        assert_eq!(session_of("rollout-x.jsonl"), None);
    }
}
