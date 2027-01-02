//! Recent samples and session events live in memory. The webview reads them when a detail panel is open.
use crate::agents::{
    Fact,
    files::{Live, Program},
    hash,
};
use serde::Serialize;
use std::{
    collections::VecDeque,
    sync::{Arc, Mutex},
};

pub type Monitor = Arc<Mutex<History>>;
pub type Sample = (i64, u32, u32, Option<u32>, u32, u32);
pub const TEN_MINUTES: i64 = 600_000;
const EVENTS: usize = 200;

#[derive(Clone, Serialize)]
pub struct Activity {
    session: String,
    name: String,
    at: i64,
    kind: &'static str,
    #[serde(skip)]
    key: u64,
}

#[derive(Default)]
pub struct History {
    pub revisions: (u64, u64),
    samples: VecDeque<Sample>,
    activity: VecDeque<Activity>,
}

impl History {
    pub fn sample(&mut self, sample: Sample) {
        self.samples
            .retain(|s| s.0 > sample.0 - TEN_MINUTES && s.0 < sample.0);
        self.samples.push_back(sample);
        self.revisions.0 += 1;
    }

    pub fn event(&mut self, session: &Live, kind: &'static str, at: i64, key: u64) {
        let id = format!("{:08x}", hash(&session.id) as u32);
        if self
            .activity
            .iter()
            .any(|e| e.session == id && e.kind == kind && e.at == at && e.key == key)
        {
            return;
        }
        let name = session
            .name
            .as_ref()
            .or(session.project.as_ref())
            .cloned()
            .unwrap_or_else(|| {
                if session.program == Program::Codex {
                    "Codex".into()
                } else {
                    "Claude Code".into()
                }
            });
        self.activity.push_back(Activity {
            session: id,
            name,
            kind,
            at,
            key,
        });
        if self.activity.len() > EVENTS {
            self.activity.pop_front();
        }
        self.revisions.1 += 1;
    }

    pub fn record(&mut self, session: &Live, facts: &[(i64, Fact)], started: i64, ended: i64) {
        let mut last_turn = 0;
        for &(at, fact) in facts {
            if at < started {
                continue;
            }
            match fact {
                Fact::Error(streak) => self.event(session, "error", at, u64::from(streak)),
                Fact::Turn(key) => {
                    self.event(session, "done", at, key);
                    last_turn = last_turn.max(at);
                }
                _ => {}
            }
        }
        if ended >= started && ended > last_turn {
            self.event(session, "done", ended, 0);
        }
    }
}

#[tauri::command]
pub fn pc_samples(history: tauri::State<Monitor>) -> Vec<Sample> {
    let from = crate::town::now() - TEN_MINUTES;
    history
        .lock()
        .unwrap()
        .samples
        .iter()
        .filter(|s| s.0 >= from)
        .copied()
        .collect()
}

#[tauri::command]
pub fn session_activity(history: tauri::State<Monitor>) -> Vec<Activity> {
    let mut events: Vec<_> = history
        .lock()
        .unwrap()
        .activity
        .iter()
        .rev()
        .cloned()
        .collect();
    events.sort_by_key(|event| std::cmp::Reverse(event.at));
    events
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::agents::files::Status;

    #[test]
    fn keeps_equal_readings_and_expires_old_samples() {
        let mut h = History::default();
        for at in [0, 5_000, 600_001] {
            h.sample((at, 30, 40, None, 0, 0));
        }
        assert_eq!(
            h.samples.iter().map(|s| s.0).collect::<Vec<_>>(),
            [5_000, 600_001]
        );
        assert_eq!(h.revisions.0, 3);
    }

    #[test]
    fn captures_transient_errors_and_deduplicates_replayed_events() {
        let mut h = History::default();
        let s = Live {
            program: Program::Claude,
            id: "a".into(),
            status: Status::Idle,
            record: None,
            touched: None,
            pups: 0,
            name: None,
            project: None,
            link: None,
            asked: None,
        };
        let facts = [
            (8, Fact::Turn(1)),
            (20, Fact::Error(1)),
            (21, Fact::Ok),
            (22, Fact::Turn(2)),
        ];
        for _ in 0..2 {
            h.event(&s, "wait", 12, 0);
            h.record(&s, &facts, 10, 22);
        }
        assert_eq!(
            h.activity.iter().map(|e| e.kind).collect::<Vec<_>>(),
            ["wait", "error", "done"]
        );
        h.record(&s, &[], 10, 25);
        assert_eq!(h.revisions.1, 4);
    }
}
