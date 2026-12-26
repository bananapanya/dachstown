//! 오류가 이어지면 적이 쳐들어온다. 언제 오고, 얼마나 부수고, 언제 물러나는지만 정한다.

use serde::{Deserialize, Serialize};

/// 상징 건물까지 모두 부서졌을 때 남는 복구량. 집 3채가 하나씩, 상징 건물이 셋이다.
pub const MAX_DAMAGE: u32 = 6;
/// 너무 빨리 이겨도 이만큼은 보여 준다.
const MIN_FIGHT: i64 = 15_000;
/// 아무 소식이 없으면 적이 지쳐 돌아간다.
const GIVE_UP: i64 = 90_000;
/// 불꽃놀이나 후퇴를 보여 주는 시간.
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
    Fight,
    Won,
    Left,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Battle {
    /// 시작한 시각. 화면이 새 전투인지 아는 데도 쓴다.
    pub id: i64,
    pub level: u32,
    pub phase: Phase,
    #[serde(skip)]
    before: u32,
    #[serde(skip)]
    news: i64,
    #[serde(skip)]
    beaten: bool,
    #[serde(skip)]
    ended: i64,
}

#[derive(Default)]
pub struct War {
    pub battle: Option<Battle>,
}

fn destroyed(level: u32) -> u32 {
    match level {
        0..=2 => 0,
        3 => 1,
        4 => 3,
        _ => MAX_DAMAGE,
    }
}

impl War {
    /// 도구가 `streak`번 이어서 실패했다. 부서진 양은 `damage`에 반영한다.
    pub fn error(&mut self, streak: u32, often: Often, now: i64, damage: &mut u32) {
        let level = match often {
            Often::Off => return,
            Often::Normal => streak,
            Often::More => streak + 1,
        };
        if level >= 2 {
            self.attack(level, now, damage);
        }
    }

    pub fn attack(&mut self, level: u32, now: i64, damage: &mut u32) {
        let battle = match &mut self.battle {
            Some(battle) if battle.phase == Phase::Fight => battle,
            battle => battle.insert(Battle {
                id: now,
                level: 0,
                phase: Phase::Fight,
                before: *damage,
                news: now,
                beaten: false,
                ended: 0,
            }),
        };
        battle.news = now;
        battle.beaten = false;
        battle.level = battle.level.max(level);
        // 단계끼리 더하지 않고 가장 높이 간 단계로 정한다.
        *damage = (battle.before + destroyed(battle.level))
            .min(MAX_DAMAGE)
            .max(*damage);
    }

    /// 도구가 성공하거나 턴이 끝났다.
    pub fn success(&mut self, now: i64) {
        if let Some(battle) = &mut self.battle {
            battle.news = now;
            battle.beaten = true;
        }
    }

    /// 시간이 흐른다. 큰 전투를 막 이겼으면 `true`.
    pub fn tick(&mut self, now: i64) -> bool {
        let Some(battle) = &mut self.battle else {
            return false;
        };
        if battle.phase != Phase::Fight {
            if now - battle.ended >= AFTER {
                self.battle = None;
            }
            return false;
        }
        let won = battle.beaten && now - battle.id >= MIN_FIGHT;
        if won || now - battle.news >= GIVE_UP {
            battle.phase = if won { Phase::Won } else { Phase::Left };
            battle.ended = now;
        }
        won && battle.level >= 4
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn breaks_more_the_longer_errors_go_on() {
        let (mut war, mut damage) = (War::default(), 0);
        war.error(1, Often::Normal, 0, &mut damage);
        assert!(war.battle.is_none());
        for (streak, expected) in [(2, 0), (3, 1), (4, 3), (5, 6), (9, 6)] {
            war.error(streak, Often::Normal, 0, &mut damage);
            assert_eq!(damage, expected);
        }
    }

    #[test]
    fn shows_a_won_battle_for_a_while() {
        let (mut war, mut damage) = (War::default(), 0);
        war.error(4, Often::Normal, 1_000, &mut damage);
        war.success(2_000);
        assert!(!war.tick(3_000));
        assert_eq!(war.battle.as_ref().unwrap().phase, Phase::Fight);
        assert!(war.tick(16_000));
        assert_eq!(war.battle.as_ref().unwrap().phase, Phase::Won);
        assert!(!war.tick(16_500));
        war.tick(16_000 + AFTER);
        assert!(war.battle.is_none());
    }

    #[test]
    fn enemies_leave_when_nothing_happens() {
        let (mut war, mut damage) = (War::default(), 0);
        war.error(2, Often::Normal, 0, &mut damage);
        war.tick(GIVE_UP);
        assert_eq!(war.battle.as_ref().unwrap().phase, Phase::Left);
    }

    #[test]
    fn can_be_turned_off_or_up() {
        let (mut war, mut damage) = (War::default(), 0);
        war.error(9, Often::Off, 0, &mut damage);
        assert!(war.battle.is_none());
        war.error(1, Often::More, 0, &mut damage);
        assert!(war.battle.is_some());
    }
}
