//! 트레이에서 고르는 보기 옵션. 보이는 것만 바꾸고 점수에는 영향이 없다.

use crate::{disaster::Often, ledger};
use serde::{Deserialize, Serialize};
use std::{fs, path::Path};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Options {
    /// `small`, `medium`, `large`.
    pub size: String,
    pub tour: bool,
    /// `auto`, `cycle` 또는 고른 값의 이름.
    pub era: String,
    pub time: String,
    pub weather: String,
    #[serde(alias = "war")]
    pub disaster: Often,
    pub pc: bool,
    /// 항구 전광판에 PC 지표를 숫자로 적는다.
    pub board: bool,
    pub show: bool,
}

impl Default for Options {
    fn default() -> Self {
        let auto = || String::from("auto");
        Self {
            size: "small".into(),
            tour: false,
            era: auto(),
            time: auto(),
            weather: auto(),
            disaster: Often::Normal,
            pc: true,
            board: true,
            show: true,
        }
    }
}

const FILE: &str = "options.json";

impl Options {
    pub fn load(folder: &Path) -> Self {
        let mut options: Self = fs::read(folder.join(FILE))
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default();
        match options.size.as_str() {
            "huge" => options.size = "large".into(),
            "auto" => options.size = "small".into(),
            _ => {}
        }
        options
    }

    pub fn save(&self, folder: &Path) {
        if let Ok(bytes) = serde_json::to_vec(self) {
            let _ = ledger::write(&folder.join(FILE), &bytes);
        }
    }

    /// 메뉴 항목 `<묶음>:<값>`을 반영한다.
    pub fn choose(&mut self, group: &str, value: &str) {
        match group {
            "size" => self.size = value.into(),
            "era" => self.era = value.into(),
            "time" => self.time = value.into(),
            "weather" => self.weather = value.into(),
            "disaster" => {
                self.disaster = match value {
                    "more" => Often::More,
                    "off" => Often::Off,
                    _ => Often::Normal,
                }
            }
            _ => {}
        }
    }

    pub fn sky_rows(&self) -> u32 {
        match self.size.as_str() {
            "medium" => 44,
            "large" => 88,
            _ => 0,
        }
    }

    pub fn chosen(&self, group: &str) -> &str {
        match group {
            "size" => &self.size,
            "era" => &self.era,
            "time" => &self.time,
            "weather" => &self.weather,
            _ => match self.disaster {
                Often::Normal => "normal",
                Often::More => "more",
                Often::Off => "off",
            },
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn sky_height_changes_without_changing_agent_preferences() {
        let mut options = Options::default();
        assert_eq!(options.sky_rows(), 0);
        for (size, expected) in [("small", 0), ("medium", 44), ("large", 88)] {
            options.choose("size", size);
            assert_eq!(options.sky_rows(), expected);
        }
        let old: Options = serde_json::from_str(r#"{"board":false,"war":"off"}"#).unwrap();
        assert!(!old.tour && !old.board);
        assert_eq!(old.disaster, Often::Off);
    }
}
