//! 테마와 그 시대들. 그림은 화면 쪽 `src/themes/`에 있고, 이름과 점수는 이 목록을 함께 쓴다.

use crate::tongue::t;
use serde::Deserialize;
use std::sync::LazyLock;

/// 문명 하나. 점수는 테마끼리 나눠 쓰므로 바꿔도 줄거나 늘지 않는다.
#[derive(Deserialize)]
pub struct Theme {
    pub id: String,
    name: String,
    en: String,
    /// 마지막 시대도 다 자라면 이 점수에서 세상이 끝난다.
    pub end: u32,
    pub eras: Vec<Era>,
}

#[derive(Deserialize)]
pub struct Era {
    pub id: String,
    name: String,
    en: String,
    pub at: u32,
    /// 저장 장부의 갈림길 번호. 첫 시대는 0이고, 시대 순서가 바뀌어도 그대로 둔다.
    pub key: usize,
}

impl Theme {
    pub fn name(&self) -> &str {
        t(&self.name, &self.en)
    }

    /// 이 점수의 시대가 몇 번째인지.
    pub fn era_at(&self, points: u32) -> usize {
        self.eras
            .iter()
            .rposition(|era| era.at <= points)
            .unwrap_or(0)
    }
}

impl Era {
    pub fn name(&self) -> &str {
        t(&self.name, &self.en)
    }
}

/// 고를 수 있는 테마. 맨 앞이 기본이다.
pub static THEMES: LazyLock<Vec<Theme>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/themes.json")).expect("테마 목록")
});

/// 모르는 이름이면 기본 테마다.
pub fn find(id: &str) -> &'static Theme {
    THEMES
        .iter()
        .find(|theme| theme.id == id)
        .unwrap_or(&THEMES[0])
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::BTreeSet;

    #[test]
    fn eras_come_in_order_in_every_theme() {
        let unique = |ids: Vec<&String>| ids.iter().collect::<BTreeSet<_>>().len() == ids.len();
        assert!(unique(THEMES.iter().map(|theme| &theme.id).collect()));
        for theme in THEMES.iter() {
            let eras = &theme.eras;
            if theme.id == "windport" {
                assert!(eras.is_empty());
                continue;
            }
            assert!(unique(eras.iter().map(|era| &era.id).collect()));
            assert_eq!((eras[0].at, eras[0].key), (0, 0));
            assert!(eras.windows(2).all(|pair| pair[0].at < pair[1].at));
            assert!(eras.last().unwrap().at < theme.end);
            assert_eq!(theme.era_at(theme.end), eras.len() - 1);
        }
    }

    #[test]
    fn keeps_the_numbers_already_saved_for_europe() {
        let europe = find("없는 테마");
        assert_eq!((europe.id.as_str(), europe.end), ("europe", 2100));
        assert_eq!([0, 29, 30].map(|p| europe.era_at(p)), [0, 0, 1]);
        assert_eq!(
            [839, 840, 1199, 1200, 1600].map(|p| europe.eras[europe.era_at(p)].key),
            [3, 6, 6, 4, 5]
        );
    }
}
