use super::{Reading, hash, shell::Command};
use serde::Serialize;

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
fn git(command: &Command) -> Option<Milestone> {
    let (action, args) = command.git()?;
    let kind = match action {
        "commit" => Milestone::Commit,
        "push" => Milestone::Push,
        _ => return None,
    };
    let only_shows = args.iter().any(|arg| {
        matches!(arg.as_str(), "--dry-run" | "--help" | "-h")
            || (kind == Milestone::Push && arg == "-n")
    });
    (!only_shows).then_some(kind)
}

/// `[main 1a2b3c4] 메시지`처럼 git이 커밋을 알리는 줄.
fn announces_commit(line: &str) -> bool {
    line.strip_prefix('[')
        .and_then(|rest| rest.split_once("] "))
        .and_then(|(inside, _)| inside.rsplit_once(' '))
        .is_some_and(|(_, id)| id.len() >= 7 && id.bytes().all(|b| b.is_ascii_hexdigit()))
}

/// 여러 명령을 이으면 종료 코드가 git의 것이 아닐 수 있어 출력도 본다.
fn succeeded(kind: Milestone, ok: bool, output: &str) -> bool {
    if kind == Milestone::Commit && output.lines().any(announces_commit) {
        return true;
    }
    let undone: &[&str] = match kind {
        Milestone::Commit => &[
            "nothing to commit",
            "nothing added to commit",
            "no changes added to commit",
        ],
        _ => &["[rejected]", "[remote rejected]", "Everything up-to-date"],
    };
    ok && !undone.iter().any(|text| output.contains(text))
        && !output
            .lines()
            .any(|line| line.starts_with("fatal: ") || line.starts_with("error: "))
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

    pub(super) fn watch(&mut self, id: Option<&str>, commands: &[Command]) {
        let mut kinds: Vec<Milestone> = commands.iter().filter_map(git).collect();
        kinds.dedup();
        if let Some(id) = id
            && !kinds.is_empty()
        {
            self.pending.insert(hash(id), kinds);
        }
    }

    /// 이 도구의 결과에서 커밋이나 푸시를 확인해야 하는지.
    pub(super) fn awaits(&self, id: Option<&str>) -> bool {
        id.is_some_and(|id| self.pending.contains_key(&hash(id)))
    }

    pub(super) fn resolve(&mut self, id: Option<&str>, ok: bool, output: &str, at: i64) {
        let Some(id) = id else { return };
        for kind in self.pending.remove(&hash(id)).unwrap_or_default() {
            if succeeded(kind, ok, output) {
                self.notice(at, kind, id);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::shell::split;
    use serde_json::Value;

    fn found(text: &str) -> Vec<Milestone> {
        split(text).iter().filter_map(git).collect()
    }

    #[test]
    fn finds_git_in_joined_commands() {
        use Milestone::{Commit, Push};
        for (text, expected) in [
            ("git -C repo commit -m 'patch'", vec![Commit]),
            ("git push origin main", vec![Push]),
            (
                "cd a && git add -A && git commit -qm x && git push 2>&1 | tail -3",
                vec![Commit, Push],
            ),
            (
                "git commit -m \"$(cat <<'EOF'\nFix; git push\nEOF\n)\"",
                vec![Commit],
            ),
            ("git push || true", vec![Push]),
            ("echo git push", vec![]),
            ("echo 'a; git push'", vec![]),
            ("git push --dry-run", vec![]),
            ("git push -n", vec![]),
            ("git commit --help", vec![]),
            ("git status", vec![]),
        ] {
            assert_eq!(found(text), expected, "{text}");
        }
    }

    #[test]
    fn output_tells_what_the_exit_code_hides() {
        use Milestone::{Commit, Push};
        assert!(succeeded(Commit, true, ""));
        assert!(!succeeded(Commit, false, ""));
        assert!(!succeeded(
            Commit,
            true,
            "nothing to commit, working tree clean"
        ));
        assert!(!succeeded(
            Push,
            true,
            " ! [rejected] main -> main (fetch first)"
        ));
        assert!(!succeeded(Push, true, "Everything up-to-date"));
        assert!(!succeeded(Push, true, "fatal: not a git repository"));
        // 커밋은 됐는데 푸시가 막혔다.
        let both = "[main 1a2b3c4] Fix\n ! [rejected] main -> main\nerror: failed to push";
        assert!(succeeded(Commit, false, both) && !succeeded(Push, false, both));
        assert!(!announces_commit("[1/4] step") && !announces_commit("[main] x"));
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
