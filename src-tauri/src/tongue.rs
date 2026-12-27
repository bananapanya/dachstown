//! 화면에 쓰는 말. 운영체제가 영어보다 한국어를 앞세우면 한국어, 아니면 모두 영어로 쓴다.
//! macOS는 앱마다 고른 언어(시스템 설정 › 언어 및 지역)도 따른다. 고를 수 있는 말은 `Info.plist`에 있다.

use std::sync::LazyLock;

static ENGLISH: LazyLock<bool> = LazyLock::new(|| !os::korean());

pub fn english() -> bool {
    #[cfg(test)]
    if let Some(english) = tests::SPOKEN.get() {
        return english;
    }
    *ENGLISH
}

/// 두 말을 쓰는 자리에 나란히 적는다.
pub fn t<'a>(korean: &'a str, english: &'a str) -> &'a str {
    if self::english() { english } else { korean }
}

/// 테스트가 PC의 언어와 상관없이 두 말을 모두 확인하게 한다.
#[cfg(test)]
pub mod tests {
    use std::cell::Cell;

    thread_local! {
        pub static SPOKEN: Cell<Option<bool>> = const { Cell::new(None) };
    }
}

#[cfg(target_os = "macos")]
mod os {
    pub fn korean() -> bool {
        objc2_foundation::NSBundle::mainBundle()
            .preferredLocalizations()
            .firstObject()
            .is_some_and(|language| language.to_string().starts_with("ko"))
    }
}

#[cfg(windows)]
mod os {
    pub fn korean() -> bool {
        const LANG_KOREAN: u16 = 0x12;
        // SAFETY: 인자가 없고 언제나 값을 돌려준다. 아래 10비트가 언어다.
        unsafe {
            windows_sys::Win32::Globalization::GetUserDefaultUILanguage() & 0x3ff == LANG_KOREAN
        }
    }
}
