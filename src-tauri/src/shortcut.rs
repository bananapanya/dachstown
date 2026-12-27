//! 어디서든 마을을 숨기고 다시 띄우는 단축키.

use crate::change;
use tauri::AppHandle;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const KEYS: &str = "Ctrl+Alt+D";
/// 메뉴와 첫 안내에 적는 이름.
pub const NAME: &str = if cfg!(target_os = "macos") {
    "⌃⌥D"
} else {
    KEYS
};

/// 단축키를 켜거나 끄고, 정말 켜져 있는지 답한다. 다른 앱이 먼저 쓰고 있으면 켜지 못할 수 있다.
pub fn set(app: &AppHandle, on: bool) -> bool {
    let keys = app.global_shortcut();
    if on != enabled(app) {
        let changed = if on {
            keys.on_shortcut(KEYS, |app, _, event| {
                if event.state == ShortcutState::Pressed {
                    change(app, |options| options.show = !options.show);
                }
            })
        } else {
            keys.unregister(KEYS)
        };
        if let Err(error) = changed {
            eprintln!("숨기기 단축키를 바꾸지 못했습니다: {error}");
        }
    }
    enabled(app)
}

pub fn enabled(app: &AppHandle) -> bool {
    app.global_shortcut().is_registered(KEYS)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};

    #[test]
    fn the_name_says_the_keys_that_are_registered() {
        let keys: Shortcut = KEYS.parse().unwrap();
        assert_eq!(keys.key, Code::KeyD);
        assert_eq!(keys.mods, Modifiers::CONTROL | Modifiers::ALT);
    }
}
