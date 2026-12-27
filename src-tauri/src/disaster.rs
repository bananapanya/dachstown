//! 오류가 이어지면 재난이 발생한다. 언제 오고, 얼마나 부수고, 언제 물러나는지만 정한다.

use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

/// 상징 건물까지 모두 부서졌을 때 남는 복구량. 집 3채가 하나씩, 상징 건물이 셋이다.
pub const MAX_DAMAGE: u32 = 6;
/// 너무 빨리 수습해도 이만큼은 보여 준다.
const MIN_DURATION: i64 = 15_000;
/// 아무 소식이 없으면 재난이 잦아든다.
const TIMEOUT: i64 = 90_000;
/// 재난 직후의 여유 시간.
const AFTER: i64 = 12_000;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Often {
    #[default]
    Normal,
    More,
    Off,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Active,
    Resolved,
    Expired,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Fire,
    Hurricane,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Disaster {
    pub kind: Kind,
    /// 시작한 시각. 화면이 새 재난인지 아는 데도 쓴다.
    pub id: i64,
    pub level: u32,
    pub phase: Phase,
    #[serde(skip)]
    before: u32,
    #[serde(skip)]
    news: i64,
    /// 오류를 이어 간 세션들. 저마다 성공해야 수습된다. 때가 되어 온 재난에는 없다.
    #[serde(skip)]
    troubled: BTreeSet<u64>,
    #[serde(skip)]
    contained: bool,
    #[serde(skip)]
    ended: i64,
}

#[derive(Default)]
pub struct Hazards {
    pub event: Option<Disaster>,
}

fn destroyed(level: u32) -> u32 {
    match level {
        0..=2 => 0,
        3 => 1,
        4 => 3,
        _ => MAX_DAMAGE,
    }
}

impl Hazards {
    /// `session`에서 도구가 `streak`번 이어서 실패했다. 부서진 양은 `damage`에 반영한다.
    pub fn error(&mut self, session: u64, streak: u32, often: Often, now: i64, damage: &mut u32) {
        let level = match often {
            Often::Off => return,
            Often::Normal => streak,
            Often::More => streak + 1,
        };
        if level >= 2 {
            self.start(level, now, damage);
            if let Some(event) = &mut self.event {
                event.troubled.insert(session);
            }
        }
    }

    pub fn start(&mut self, level: u32, now: i64, damage: &mut u32) {
        let event = match &mut self.event {
            Some(event) if event.phase == Phase::Active => event,
            event => event.insert(Disaster {
                id: now,
                kind: if (now / 1000) % 2 == 0 {
                    Kind::Fire
                } else {
                    Kind::Hurricane
                },
                level: 0,
                phase: Phase::Active,
                before: *damage,
                news: now,
                troubled: BTreeSet::new(),
                contained: false,
                ended: 0,
            }),
        };
        event.news = now;
        event.contained = false;
        event.level = event.level.max(level);
        // 단계끼리 더하지 않고 가장 높이 간 단계로 정한다.
        *damage = (event.before + destroyed(event.level))
            .min(MAX_DAMAGE)
            .max(*damage);
    }

    /// `session`에서 도구가 성공하거나 턴이 끝났다. 재난과 상관없는 세션의 성공은 불을 끄지 못한다.
    pub fn success(&mut self, session: u64, now: i64) {
        let Some(event) = &mut self.event else {
            return;
        };
        if event.troubled.remove(&session) || event.troubled.is_empty() {
            event.news = now;
            event.contained = event.troubled.is_empty();
        }
    }

    /// 시간이 흐른다. 큰 재난을 막 수습했으면 `true`.
    pub fn tick(&mut self, now: i64) -> bool {
        let Some(event) = &mut self.event else {
            return false;
        };
        if event.phase != Phase::Active {
            if now - event.ended >= AFTER {
                self.event = None;
            }
            return false;
        }
        let resolved = event.contained && now - event.id >= MIN_DURATION;
        if resolved || now - event.news >= TIMEOUT {
            event.phase = if resolved {
                Phase::Resolved
            } else {
                Phase::Expired
            };
            event.ended = now;
        }
        resolved && event.level >= 4
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escalation_preserves_kind() {
        let mut hazards = Hazards::default();
        let mut damage = 0;
        hazards.start(2, 100, &mut damage);
        hazards.start(5, 1001, &mut damage);
        assert_eq!(hazards.event.as_ref().unwrap().kind, Kind::Fire);
        assert_eq!(damage, MAX_DAMAGE);
        let mut hazards = Hazards::default();
        hazards.start(3, 1100, &mut damage);
        assert_eq!(hazards.event.unwrap().kind, Kind::Hurricane);
    }

    #[test]
    fn breaks_more_the_longer_errors_go_on() {
        let (mut disaster, mut damage) = (Hazards::default(), 0);
        disaster.error(1, 1, Often::Normal, 0, &mut damage);
        assert!(disaster.event.is_none());
        for (streak, expected) in [(2, 0), (3, 1), (4, 3), (5, 6), (9, 6)] {
            disaster.error(1, streak, Often::Normal, 0, &mut damage);
            assert_eq!(damage, expected);
        }
    }

    #[test]
    fn shows_a_resolved_event_for_a_while() {
        let (mut disaster, mut damage) = (Hazards::default(), 0);
        disaster.error(1, 4, Often::Normal, 1_000, &mut damage);
        disaster.success(1, 2_000);
        assert!(!disaster.tick(3_000));
        assert_eq!(disaster.event.as_ref().unwrap().phase, Phase::Active);
        assert!(disaster.tick(16_000));
        assert_eq!(disaster.event.as_ref().unwrap().phase, Phase::Resolved);
        assert!(!disaster.tick(16_500));
        disaster.tick(16_000 + AFTER);
        assert!(disaster.event.is_none());
    }

    #[test]
    fn only_troubled_sessions_put_it_out() {
        let (mut disaster, mut damage) = (Hazards::default(), 0);
        let phase = |disaster: &Hazards| disaster.event.as_ref().unwrap().phase;
        disaster.error(1, 3, Often::Normal, 0, &mut damage);
        disaster.error(2, 2, Often::Normal, 1_000, &mut damage);
        disaster.success(3, 2_000);
        disaster.success(1, 3_000);
        disaster.tick(MIN_DURATION);
        assert_eq!(phase(&disaster), Phase::Active);
        disaster.success(2, 20_000);
        disaster.tick(20_000);
        assert_eq!(phase(&disaster), Phase::Resolved);
        // 상관없는 세션이 계속 일해도, 틀린 채 멈춘 세션의 재난은 때가 되면 잦아든다.
        let mut disaster = Hazards::default();
        disaster.error(1, 2, Often::Normal, 0, &mut damage);
        disaster.success(3, TIMEOUT - 1);
        disaster.tick(TIMEOUT);
        assert_eq!(phase(&disaster), Phase::Expired);
        // 때가 되어 온 재난은 누가 성공해도 수습된다.
        let mut disaster = Hazards::default();
        disaster.start(2, 0, &mut damage);
        disaster.success(3, 1_000);
        disaster.tick(MIN_DURATION);
        assert_eq!(phase(&disaster), Phase::Resolved);
    }

    #[test]
    fn disaster_expires_without_updates() {
        let (mut disaster, mut damage) = (Hazards::default(), 0);
        disaster.error(1, 2, Often::Normal, 0, &mut damage);
        disaster.tick(TIMEOUT);
        assert_eq!(disaster.event.as_ref().unwrap().phase, Phase::Expired);
    }

    #[test]
    fn can_be_turned_off_or_up() {
        let (mut disaster, mut damage) = (Hazards::default(), 0);
        disaster.error(1, 9, Often::Off, 0, &mut damage);
        assert!(disaster.event.is_none());
        disaster.error(1, 1, Often::More, 0, &mut damage);
        assert!(disaster.event.is_some());
    }
}
