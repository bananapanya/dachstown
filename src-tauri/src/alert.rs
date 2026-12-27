//! 승인을 기다리는 세션을 운영체제의 알림으로 알린다. 소리는 내지 않는다.

use crate::tongue::{self, t};

/// 세션 `count`개가 승인을 기다린다고 알린다.
pub fn waiting(count: usize) {
    let text = match (count, tongue::english()) {
        (1, false) => "Claude Code 세션이 승인을 기다립니다.".into(),
        (1, true) => "A Claude Code session needs your approval.".into(),
        (_, false) => format!("Claude Code 세션 {count}개가 승인을 기다립니다."),
        (_, true) => format!("{count} Claude Code sessions need your approval."),
    };
    os::show(t("승인 대기", "Waiting for approval"), &text);
}

/// 기다리는 세션이 없으면 알림 센터에 남은 알림도 거둔다.
pub fn clear() {
    os::clear();
}

#[cfg(target_os = "macos")]
mod os {
    use block2::RcBlock;
    use objc2::runtime::Bool;
    use objc2_foundation::{NSArray, NSBundle, NSError, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotificationRequest,
        UNUserNotificationCenter,
    };

    /// 이름이 같은 알림은 쌓이지 않고 새것으로 바뀐다.
    const NAME: &str = "waiting";

    /// 번들이 아닌 개발용 실행 파일에서 알림 센터를 부르면 앱이 죽는다.
    fn center() -> Option<objc2::rc::Retained<UNUserNotificationCenter>> {
        NSBundle::mainBundle()
            .bundleIdentifier()
            .map(|_| UNUserNotificationCenter::currentNotificationCenter())
    }

    pub fn show(title: &str, text: &str) {
        let Some(center) = center() else { return };
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(text));
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
            &NSString::from_str(NAME),
            &content,
            None,
        );
        // 허락은 처음 한 번만 묻고, 그 뒤에는 고른 대로 바로 답이 온다.
        let answer = RcBlock::new(move |allowed: Bool, error: *mut NSError| {
            // SAFETY: 오류가 있으면 이 블록이 끝날 때까지 살아 있는 `NSError`다.
            if let Some(error) = unsafe { error.as_ref() } {
                eprintln!("알림을 보내지 못했습니다: {error}");
            }
            if allowed.as_bool() {
                UNUserNotificationCenter::currentNotificationCenter()
                    .addNotificationRequest_withCompletionHandler(&request, None);
            }
        });
        center.requestAuthorizationWithOptions_completionHandler(
            UNAuthorizationOptions::Alert,
            &answer,
        );
    }

    pub fn clear() {
        if let Some(center) = center() {
            let names = NSArray::from_retained_slice(&[NSString::from_str(NAME)]);
            center.removeDeliveredNotificationsWithIdentifiers(&names);
        }
    }
}

#[cfg(windows)]
mod os {
    use tauri_winrt_notification::Toast;

    /// 설치 프로그램이 시작 메뉴 바로 가기에 적어 둔 앱 이름표. `tauri.conf.json`의 `identifier`와 같다.
    const APP: &str = "com.bananapanya.dachstown";

    pub fn show(title: &str, text: &str) {
        if let Err(error) = Toast::new(APP).title(title).text1(text).sound(None).show() {
            eprintln!("알림을 보내지 못했습니다: {error}");
        }
    }

    pub fn clear() {}
}
