//! 셸 명령 한 덩어리를 낱낱의 명령으로 나눈다. 무슨 일인지 가리는 동안만 쓰고 어디에도 남기지 않는다.

use serde_json::Value;

/// `&&`, `|`, `;`, 줄바꿈으로 이어진 명령 하나.
#[derive(Debug, Default)]
pub struct Command {
    words: Vec<String>,
    /// 출력을 파일에 쓴다.
    writes: bool,
}

/// 도구 입력에서 명령을 꺼낸다. 글이거나, 낱말 목록이거나, JSON을 담은 글이다.
pub fn command(input: &Value) -> Option<String> {
    let parsed;
    let input = match input.as_str() {
        Some(text) => {
            parsed = serde_json::from_str::<Value>(text).ok()?;
            &parsed
        }
        None => input,
    };
    let command = input.get("cmd").or_else(|| input.get("command"))?;
    let Some(parts) = command.as_array() else {
        return command.as_str().map(str::to_owned);
    };
    let words: Vec<&str> = parts.iter().map(Value::as_str).collect::<Option<_>>()?;
    match words[..] {
        // `["bash", "-lc", "…"]`
        [_, flag, script] if flag.starts_with('-') && flag.ends_with('c') => Some(script.into()),
        _ => Some(words.join(" ")),
    }
}

/// 자바스크립트에서 `key: "…"`로 적힌 글들. 변수나 계산한 값은 담지 않는다.
pub fn literals(source: &str, key: &str) -> Vec<String> {
    let mut found = Vec::new();
    for (at, _) in source.match_indices(key) {
        let before = source[..at].chars().next_back();
        if before.is_some_and(|c| c.is_alphanumeric() || matches!(c, '_' | '$' | '.')) {
            continue;
        }
        let rest = source[at + key.len()..].trim_start_matches(['"', '\'']);
        let Some(value) = rest.trim_start().strip_prefix(':') else {
            continue;
        };
        let mut chars = value.trim_start().chars();
        let Some(open @ ('"' | '\'' | '`')) = chars.next() else {
            continue;
        };
        let mut text = String::new();
        while let Some(c) = chars.next() {
            match c {
                '\\' => match chars.next() {
                    Some('n') => text.push('\n'),
                    Some('t') => text.push('\t'),
                    Some('\n') | None => {}
                    Some(c) => text.push(c),
                },
                c if c == open => {
                    found.push(text);
                    break;
                }
                c => text.push(c),
            }
        }
    }
    found
}

/// 히어독이 끝나는 낱말들. `<<<`와 숫자 시프트는 히어독이 아니다.
fn delimiters(line: &str) -> Vec<&str> {
    let mut found = Vec::new();
    let mut rest = line;
    while let Some(at) = rest.find("<<") {
        rest = &rest[at + 2..];
        if let Some(after) = rest.strip_prefix('<') {
            rest = after;
            continue;
        }
        let word = rest
            .trim_start_matches('-')
            .trim_start()
            .trim_start_matches(['\'', '"', '\\']);
        let end = word
            .find(|c: char| !c.is_ascii_alphanumeric() && c != '_')
            .unwrap_or(word.len());
        if end > 0 && !word.starts_with(|c: char| c.is_ascii_digit()) {
            found.push(&word[..end]);
        }
    }
    found
}

/// 커밋 메시지나 스크립트 속 글을 명령으로 읽지 않게 히어독 본문을 뺀다.
fn without_heredocs(text: &str) -> String {
    let lines: Vec<&str> = text.lines().collect();
    let mut kept = String::with_capacity(text.len());
    let mut at = 0;
    while let Some(line) = lines.get(at) {
        kept.push_str(line);
        kept.push('\n');
        at += 1;
        for end in delimiters(line) {
            let body = lines[at..]
                .iter()
                .position(|line| line.trim_start_matches('\t') == end);
            at += body.map_or(0, |length| length + 1);
        }
    }
    kept
}

#[derive(Default)]
struct Splitter {
    done: Vec<Command>,
    now: Command,
    word: String,
    /// 다음 낱말은 읽거나 쓸 파일이다. 쓰는 쪽이면 `true`.
    file: Option<bool>,
}

impl Splitter {
    fn end_word(&mut self) {
        if self.word.is_empty() {
            return;
        }
        let word = std::mem::take(&mut self.word);
        match self.file.take() {
            Some(true) => {
                let nowhere =
                    word == "/dev/null" || word.bytes().all(|b| b.is_ascii_digit() || b == b'-');
                self.now.writes |= !nowhere;
            }
            Some(false) => {}
            None => self.now.words.push(word),
        }
    }

    fn end_command(&mut self) {
        self.end_word();
        self.file = None;
        let command = std::mem::take(&mut self.now);
        if !command.words.is_empty() {
            self.done.push(command);
        }
    }

    fn redirect(&mut self, writes: bool) {
        // `2>`의 2는 인자가 아니다.
        if self.word.bytes().all(|b| b.is_ascii_digit()) {
            self.word.clear();
        }
        self.end_word();
        self.file = Some(writes);
    }
}

pub fn split(text: &str) -> Vec<Command> {
    let text = without_heredocs(text);
    let mut out = Splitter::default();
    let mut quote = None;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if let Some(open) = quote {
            if c == open {
                quote = None;
            } else if c == '\\' && open == '"' {
                out.word.extend(chars.next());
            } else {
                out.word.push(c);
            }
            continue;
        }
        match c {
            '\'' | '"' => quote = Some(c),
            '\\' => out.word.extend(chars.next().filter(|c| *c != '\n')),
            '#' if out.word.is_empty() => while chars.next_if(|c| *c != '\n').is_some() {},
            '>' => {
                while chars.next_if(|c| matches!(c, '>' | '&' | '|')).is_some() {}
                out.redirect(true);
            }
            '<' => out.redirect(false),
            '&' if chars.peek() == Some(&'>') => {}
            '\n' | ';' | '&' | '|' | '(' | ')' | '`' => out.end_command(),
            c if c.is_whitespace() => out.end_word(),
            c => out.word.push(c),
        }
    }
    out.end_command();
    out.done
}

fn assignment(word: &str) -> bool {
    word.split_once('=').is_some_and(|(name, _)| {
        !name.is_empty() && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
    })
}

impl Command {
    /// 앞에 붙은 환경 변수와 예약어를 뺀 프로그램과 인자.
    fn program(&self) -> &[String] {
        let before = |word: &&String| {
            assignment(word) || matches!(word.as_str(), "then" | "do" | "else" | "{" | "!" | "time")
        };
        &self.words[self.words.iter().take_while(before).count()..]
    }

    /// `git`이면 하위 명령과 그 인자.
    pub fn git(&self) -> Option<(&str, &[String])> {
        let (name, mut args) = self.program().split_first()?;
        if !matches!(name.as_str(), "git" | "git.exe") {
            return None;
        }
        loop {
            let (word, rest) = args.split_first()?;
            args = match word.as_str() {
                "-C" | "-c" | "--git-dir" | "--work-tree" => rest.get(1..)?,
                option if option.starts_with('-') => rest,
                action => return Some((action, rest)),
            };
        }
    }

    /// 보기만 하면 `Some(true)`, 다른 일을 하면 `Some(false)`, `cd`처럼 어느 쪽도 아니면 `None`.
    fn looks(&self) -> Option<bool> {
        if self.writes {
            return Some(false);
        }
        if let Some((action, _)) = self.git() {
            return Some(matches!(
                action,
                "status" | "log" | "diff" | "show" | "blame" | "grep" | "ls-files" | "rev-parse"
            ));
        }
        let (name, args) = self.program().split_first()?;
        let has = |options: &[&str]| {
            args.iter()
                .any(|arg| options.iter().any(|option| arg.starts_with(option)))
        };
        match name.rsplit('/').next().unwrap_or(name) {
            "cd" | "echo" | "printf" | "true" | "pwd" => None,
            "find" => Some(!has(&["-delete", "-exec", "-ok", "-fprint"])),
            "sed" => Some(!has(&["-i", "--in-place"])),
            "cat" | "bat" | "head" | "tail" | "less" | "nl" | "grep" | "egrep" | "fgrep" | "rg"
            | "ls" | "tree" | "fd" | "wc" | "sort" | "uniq" | "cut" | "tr" | "column" | "awk"
            | "jq" | "diff" | "cmp" | "stat" | "file" | "du" | "which" | "basename" | "dirname"
            | "realpath" | "readlink" | "strings" | "xxd" | "dir" | "type" | "Get-Content"
            | "Get-ChildItem" | "Select-String" | "Select-Object" => Some(true),
            _ => Some(false),
        }
    }
}

/// 파일과 저장소를 보기만 하는 명령인지. 하나라도 다른 일을 하면 아니다.
pub fn reads(commands: &[Command]) -> bool {
    let mut any = false;
    for looks in commands.iter().filter_map(Command::looks) {
        if !looks {
            return false;
        }
        any = true;
    }
    any
}

#[cfg(test)]
mod tests {
    use super::*;

    fn words(text: &str) -> Vec<String> {
        split(text).iter().map(|c| c.words.join(" ")).collect()
    }

    #[test]
    fn splits_joined_commands_but_not_quoted_text() {
        assert_eq!(
            words("cd a && git push 2>&1 | tail -3; echo 'x && y' # git push"),
            ["cd a", "git push", "tail -3", "echo x && y"]
        );
        assert_eq!(words("V=$(git log) \\\n  next"), ["V=$", "git log", "next"]);
        assert_eq!(words("a &> /dev/null & b > out.txt"), ["a", "b"]);
        assert!(words("").is_empty());
    }

    #[test]
    fn leaves_out_heredoc_bodies() {
        let text = "git commit -m \"$(cat <<'EOF'\ndon't\ngit push\nEOF\n)\" && git status";
        let split = split(text);
        let actions: Vec<_> = split.iter().filter_map(|c| Some(c.git()?.0)).collect();
        assert_eq!(actions, ["commit", "status"]);
        // 끝나는 낱말이 없으면 히어독이 아니다.
        assert_eq!(words("f \"1 <<x\"\ngit push"), ["f 1 <<x", "git push"]);
        assert_eq!(words("cat <<< EOF\nls"), ["cat", "ls"]);
    }

    #[test]
    fn tells_reading_from_doing() {
        for text in [
            "cat a.rs",
            "cd /x && grep -rn 'a|b' src | head -20",
            "FOO=1 ls -la 2>/dev/null; echo ---; git -C repo log --oneline",
            "sed -n '1,20p' a.ts",
            "find . -name '*.rs' 2>&1 | wc -l",
        ] {
            assert!(reads(&split(text)), "{text}");
        }
        for text in [
            "cd /x",
            "",
            "cargo test 2>&1 | tail -5",
            "cat a > b",
            "echo x >> notes",
            "sed -i '' s/a/b/ f",
            "find . -name x -delete",
            "git commit -m x",
            "python3 - <<'EOF'\nprint(1)\nEOF",
        ] {
            assert!(!reads(&split(text)), "{text}");
        }
    }

    #[test]
    fn finds_text_written_in_a_script() {
        let source = r#"f({cmd: "a \"b\"\n c", "cmd" : `git log
${x}`}); g({cmd, xcmd: "no", o.cmd: "no", cmd: list[0]}); h({cmd:'it\'s'}); cmd: "끝이 없는"#;
        assert_eq!(
            literals(source, "cmd"),
            ["a \"b\"\n c", "git log\n${x}", "it's"]
        );
    }

    #[test]
    fn finds_the_command_in_tool_input() {
        use serde_json::json;
        for (input, expected) in [
            (json!({"command": "git push"}), Some("git push")),
            (json!("{\"cmd\":\"git push\"}"), Some("git push")),
            (
                json!({"command": ["bash", "-lc", "git push"]}),
                Some("git push"),
            ),
            (json!({"command": ["git", "push"]}), Some("git push")),
            (json!({"other": 1}), None),
            (json!("not json"), None),
        ] {
            assert_eq!(command(&input).as_deref(), expected);
        }
    }
}
