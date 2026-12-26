use super::{Reading, hash};
use serde::Serialize;
use serde_json::Value;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Milestone {
    Done,
    Commit,
    Push,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct Notice {
    pub kind: Milestone,
    pub at: i64,
    pub key: String,
}

// 기록을 읽을 때만 명령을 분류한다. 명령, 인자, 출력은 상태에 남기지 않는다.
fn git(command: &str) -> Option<Milestone> {
    if command.contains(['\n', '\r', ';', '&', '|', '\x60']) {
        return None;
    }
    let mut args = command.split_whitespace();
    if !matches!(args.next()?, "git" | "git.exe") {
        return None;
    }
    loop {
        match args.next()? {
            "-C" | "-c" | "--git-dir" | "--work-tree" => {
                args.next()?;
            }
            "--no-pager" => continue,
            action @ ("commit" | "push") => {
                if args.any(|arg| {
                    matches!(arg, "--dry-run" | "--help" | "-h")
                        || (action == "push" && arg == "-n")
                }) {
                    return None;
                }
                return Some(if action == "commit" {
                    Milestone::Commit
                } else {
                    Milestone::Push
                });
            }
            _ => return None,
        }
    }
}

impl Reading {
    pub(super) fn notice(&mut self, at: i64, kind: Milestone, id: &str) {
        if self.side || at <= 0 || id.is_empty() {
            return;
        }
        let key = format!("{:016x}", hash(id));
        if self.notices.iter().any(|n| n.key == key && n.kind == kind) {
            return;
        }
        if self.notices.len() >= 8 {
            self.notices.remove(0);
        }
        self.notices.push(Notice { kind, at, key });
    }

    pub(super) fn watch(&mut self, id: Option<&str>, input: Option<&Value>) {
        let (Some(id), Some(input)) = (id, input) else {
            return;
        };
        let parsed;
        let obj = if let Some(text) = input.as_str() {
            let Ok(value) = serde_json::from_str::<Value>(text) else {
                return;
            };
            parsed = value;
            &parsed
        } else {
            input
        };
        let Some(cmd) = obj.get("cmd").or_else(|| obj.get("command")) else {
            return;
        };
        let joined;
        let command = if let Some(parts) = cmd.as_array() {
            let Some(words) = parts.iter().map(Value::as_str).collect::<Option<Vec<_>>>() else {
                return;
            };
            joined = words.join(" ");
            joined.as_str()
        } else {
            cmd.as_str().unwrap_or_default()
        };
        if let Some(kind) = git(command) {
            self.pending.insert(hash(id), kind);
        }
    }

    pub(super) fn resolve(&mut self, id: Option<&str>, success: bool, at: i64) {
        let Some(id) = id else { return };
        if let Some(kind) = self.pending.remove(&hash(id)) {
            if success {
                self.notice(at, kind, id);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn direct_git_only() {
        assert_eq!(
            git("git -C repo commit -m 'patch'"),
            Some(Milestone::Commit)
        );
        assert_eq!(git("git push origin main"), Some(Milestone::Push));
        for text in [
            "echo git push",
            "git push --dry-run",
            "git push -n",
            "git commit --help",
            "git push || true",
            "git status",
        ] {
            assert_eq!(git(text), None);
        }
    }

    fn parse(
        parser: fn(&[u8], &mut Reading, &mut crate::agents::Facts),
        lines: &[Value],
    ) -> Reading {
        let mut reading = Reading::default();
        let mut facts = Vec::new();
        for line in lines {
            let mut value = line.clone();
            value["timestamp"] = "2026-01-05T12:00:00.123Z".into();
            parser(
                &serde_json::to_vec(&value).unwrap(),
                &mut reading,
                &mut facts,
            );
        }
        reading
    }

    #[test]
    fn claude_parallel_tools_are_matched_by_id() {
        use serde_json::json;
        let reading = parse(
            crate::agents::claude::line,
            &[
                json!({"type":"assistant","message":{"content":[
                    {"type":"tool_use","id":"a","name":"Bash","input":{"command":"git commit -m private"}},
                    {"type":"tool_use","id":"b","name":"PowerShell","input":{"command":"git push"}}
                ]}}),
                json!({"type":"user","message":{"content":[
                    {"type":"tool_result","tool_use_id":"b","is_error":true},
                    {"type":"tool_result","tool_use_id":"a","is_error":false},
                    {"type":"tool_result","tool_use_id":"a","is_error":false}
                ]}}),
                json!({"type":"assistant","message":{"id":"t1","stop_reason":"end_turn"}}),
            ],
        );
        assert_eq!(
            reading.notices.iter().map(|n| n.kind).collect::<Vec<_>>(),
            [Milestone::Commit, Milestone::Done]
        );
        let saved = serde_json::to_string(&reading).unwrap();
        for key in ["pending", "notices", "private", "git commit"] {
            assert!(!saved.contains(key));
        }
    }

    #[test]
    fn codex_requires_success_and_ignores_duplicate_output() {
        use serde_json::json;
        let reading = parse(
            crate::agents::codex::line,
            &[
                json!({"type":"response_item","payload":{"type":"function_call","call_id":"a","name":"exec_command","arguments":"{\"cmd\":\"git push\"}"}}),
                json!({"type":"response_item","payload":{"type":"function_call_output","call_id":"a","output":"Process exited with code 0\nOutput:\n"}}),
                json!({"type":"event_msg","payload":{"type":"exec_command_end","call_id":"a","exit_code":0}}),
                json!({"type":"response_item","payload":{"type":"function_call","call_id":"b","name":"exec_command","arguments":"{\"cmd\":\"git commit -m test\"}"}}),
                json!({"type":"event_msg","payload":{"type":"exec_command_end","call_id":"b","exit_code":1}}),
                json!({"type":"event_msg","payload":{"type":"turn_aborted"}}),
            ],
        );
        assert_eq!(
            reading.notices.iter().map(|n| n.kind).collect::<Vec<_>>(),
            [Milestone::Push]
        );
        assert!(reading.pending.is_empty());
    }
}
