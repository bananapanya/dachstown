//! 트레이에서 고르는 보기 옵션. 보이는 것만 바꾸고 점수에는 영향이 없다.

use crate::{disaster::Often, ledger, monitors, themes};
use serde::{Deserialize, Serialize};
use std::{fs, path::Path};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Options {
    /// `bottom`, `top`, `window`.
    pub mode: String,
    /// 띠를 붙일 모니터의 이름표. `auto`면 주 모니터를 따라간다.
    pub monitor: String,
    /// 창을 닫으면 돌아갈 띠. `bottom`이나 `top`.
    pub strip: String,
    /// 창을 다른 창들 뒤에 깔아 둔다.
    pub behind: bool,
    /// 마을 크기. `small`, `medium`, `large`. 모니터에 없는 크기면 그중 가장 큰 것으로 보여 준다.
    pub zoom: String,
    /// 하늘 높이. `small`, `medium`, `large`.
    pub size: String,
    /// 판타지에서 보이는 지형 깊이. 하늘과 도트 배율에 영향이 없다.
    pub depth: String,
    pub transparency: String,
    pub tour: bool,
    /// 바람빛 항구에서 주인공이 혼자 걸으며 풍경을 둘러본다.
    pub stroll: bool,
    /// `themes.json`에 있는 테마의 이름표.
    pub theme: String,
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
    /// 승인을 기다리는 세션을 운영체제의 알림으로 알린다.
    pub alert: bool,
    /// 오래 걸린 작업이 끝나면 알린다.
    pub done: bool,
    /// 단축키로 마을을 숨기고 다시 띄운다.
    pub hotkey: bool,
    /// 새 버전을 저절로 확인하고 설치한다.
    pub auto_update: bool,
}

impl Default for Options {
    fn default() -> Self {
        let auto = || String::from("auto");
        Self {
            mode: "bottom".into(),
            monitor: monitors::AUTO.into(),
            strip: "bottom".into(),
            behind: false,
            zoom: "small".into(),
            size: "small".into(),
            depth: "small".into(),
            transparency: "off".into(),
            tour: false,
            stroll: false,
            theme: themes::THEMES[0].id.clone(),
            era: auto(),
            time: auto(),
            weather: auto(),
            disaster: Often::Normal,
            pc: true,
            board: true,
            show: true,
            alert: true,
            done: true,
            hotkey: true,
            auto_update: true,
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
        // 없어진 테마를 골라 두었으면 기본 테마로 돌아간다.
        let theme = options.theme.clone();
        options.wear(&theme);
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
            "mode" => {
                self.mode = value.into();
                if !self.windowed() {
                    self.strip = value.into();
                }
            }
            "monitor" => self.monitor = value.into(),
            "zoom" => self.zoom = value.into(),
            "size" => self.size = value.into(),
            "depth" => self.depth = value.into(),
            "transparency" => self.transparency = value.into(),
            "theme" => self.wear(value),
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

    /// 테마를 갈아입는다. 고른 시대가 새 테마에 없으면 자란 만큼 보여 준다.
    fn wear(&mut self, id: &str) {
        let theme = themes::find(id);
        self.theme = theme.id.clone();
        let any = ["auto", "cycle"].contains(&self.era.as_str());
        if !any && theme.eras.iter().all(|era| era.id != self.era) {
            self.era = "auto".into();
        }
    }

    pub fn harbor(&self) -> bool {
        self.theme == "windport"
    }

    pub fn windowed(&self) -> bool {
        self.mode == "window"
    }

    /// 창을 닫으면 앱을 끝내지 않고 전에 쓰던 띠로 돌아간다.
    pub fn close_window(&mut self) {
        self.mode = self.strip.clone();
    }

    /// 모니터에 맞는 가장 작은 마을에서 몇 단계 키웠는지.
    pub fn zoom_step(&self) -> usize {
        match self.zoom.as_str() {
            "medium" => 1,
            "large" => 2,
            _ => 0,
        }
    }

    /// 띠에서 하늘만 있는 위쪽의 비율.
    pub fn sky_share(&self) -> f64 {
        // 항구는 하늘까지 그림으로 채운다.
        if self.harbor() {
            return 0.0;
        }
        let ground = Self {
            size: "small".into(),
            ..self.clone()
        }
        .extra_rows();
        let extra = self.extra_rows();
        f64::from(extra - ground) / f64::from(crate::STRIP_DOTS + extra)
    }

    pub fn extra_rows(&self) -> u32 {
        let steps = |value: &str| match value {
            "medium" => 1,
            "large" => 2,
            _ => 0,
        };
        if self.harbor() {
            return crate::STRIP_DOTS / 4 * steps(&self.size);
        }
        let sky = 44 * steps(&self.size);
        sky + crate::STRIP_DOTS / 2 * steps(&self.depth)
    }

    pub fn chosen(&self, group: &str) -> &str {
        match group {
            "mode" => &self.mode,
            "monitor" => &self.monitor,
            "zoom" => &self.zoom,
            "size" => &self.size,
            "depth" => &self.depth,
            "transparency" => &self.transparency,
            "theme" => &self.theme,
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
    fn transparency_defaults_to_opaque_and_round_trips() {
        let mut options: Options = serde_json::from_str("{}").unwrap();
        assert_eq!(options.chosen("transparency"), "off");
        for mode in ["all15", "all30", "all50", "top40", "top70", "top100", "off"] {
            options.choose("transparency", mode);
            let saved = serde_json::to_string(&options).unwrap();
            let loaded: Options = serde_json::from_str(&saved).unwrap();
            assert_eq!(loaded.chosen("transparency"), mode);
        }
    }

    #[test]
    fn closing_the_window_returns_to_the_last_strip() {
        let mut options = Options::default();
        for strip in ["top", "bottom"] {
            options.choose("mode", strip);
            options.choose("mode", "window");
            assert!(options.windowed());
            options.close_window();
            assert_eq!(options.chosen("mode"), strip);
        }
    }

    #[test]
    fn sky_height_changes_without_changing_agent_preferences() {
        let mut options = Options::default();
        assert_eq!((options.extra_rows(), options.zoom_step()), (0, 0));
        for (size, expected) in [("small", 0), ("medium", 44), ("large", 88)] {
            options.choose("size", size);
            assert_eq!((options.extra_rows(), options.zoom_step()), (expected, 0));
        }
        for (zoom, step) in [("small", 0), ("medium", 1), ("large", 2)] {
            options.choose("zoom", zoom);
            assert_eq!((options.extra_rows(), options.zoom_step()), (88, step));
        }
        options.choose("theme", "fantasy");
        for (size, sky) in [("small", 0), ("medium", 44), ("large", 88)] {
            options.choose("size", size);
            for (depth, ground) in [("small", 0), ("medium", 42), ("large", 84)] {
                options.choose("depth", depth);
                assert_eq!(options.extra_rows(), sky + ground);
                let rows = f64::from(84 + sky + ground);
                assert_eq!(options.sky_share(), f64::from(sky) / rows);
            }
        }
        options.choose("theme", "europe");
        assert_eq!(options.extra_rows(), 172);
        options.choose("depth", "small");
        assert_eq!(options.extra_rows(), 88);
        let old: Options = serde_json::from_str(r#"{"board":false,"war":"off"}"#).unwrap();
        assert_eq!(old.depth, "small");
        assert!(!old.tour && !old.stroll && !old.board);
        assert_eq!(old.chosen("monitor"), monitors::AUTO);
        assert_eq!(old.zoom_step(), 0);
        assert_eq!(old.disaster, Often::Off);
        assert!(old.auto_update && old.done && old.hotkey);
        assert_eq!(old.chosen("theme"), "europe");
    }

    #[test]
    fn a_theme_keeps_only_the_eras_it_has() {
        let mut options = Options::default();
        for (theme, era, kept) in [
            ("europe", "medieval", "medieval"),
            ("없는 테마", "cycle", "cycle"),
            ("없는 테마", "없는 시대", "auto"),
        ] {
            options.choose("era", era);
            options.choose("theme", theme);
            assert_eq!(
                (options.chosen("theme"), options.chosen("era")),
                ("europe", kept)
            );
        }
    }
}
