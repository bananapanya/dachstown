//! 승인을 기다리거나 오래 걸린 작업을 끝낸 세션을 운영체제의 알림으로 알린다. 소리는 내지 않는다.

use crate::{
    tongue::{self, t},
    town::Done,
};

/// 승인 대기는 여럿이어도 알림 하나로 모은다.
const WAITING: &str = "waiting";

/// 세션 `count`개가 승인을 기다린다고 알린다.
pub fn waiting(count: usize) {
    let text = match (count, tongue::english()) {
        (1, false) => "Claude Code 세션이 승인을 기다립니다.".into(),
        (1, true) => "A Claude Code session needs your approval.".into(),
        (_, false) => format!("Claude Code 세션 {count}개가 승인을 기다립니다."),
        (_, true) => format!("{count} Claude Code sessions need your approval."),
    };
    os::show(WAITING, t("승인 대기", "Waiting for approval"), &text);
}

/// 기다리는 세션이 없으면 알림 센터에 남은 알림도 거둔다.
pub fn clear() {
    os::clear(WAITING);
}

/// 세션 하나가 오래 걸린 작업을 끝냈다고 알린다. 알림은 세션마다 하나씩 둔다.
pub fn done(done: &Done) {
    os::show(&done.id, t("작업 완료", "Work finished"), &told(done));
}

/// 다시 일을 시작했거나 닫힌 세션의 알림은 거둔다.
pub fn forget(id: &str) {
    os::clear(id);
}

fn told(done: &Done) -> String {
    let program = if done.codex { "Codex" } else { "Claude Code" };
    let (hours, minutes) = (done.minutes / 60, done.minutes % 60);
    if tongue::english() {
        let took = match (hours, minutes) {
            (0, m) => format!("{m} min"),
            (h, 0) => format!("{h} h"),
            (h, m) => format!("{h} h {m} min"),
        };
        return format!("{program} is done. It took {took}.");
    }
    let took = match (hours, minutes) {
        (0, m) => format!("{m}분"),
        (h, 0) => format!("{h}시간"),
        (h, m) => format!("{h}시간 {m}분"),
    };
    format!("{program} 작업이 끝났습니다. {took} 걸렸습니다.")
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

    /// 번들이 아닌 개발용 실행 파일에서 알림 센터를 부르면 앱이 죽는다.
    fn center() -> Option<objc2::rc::Retained<UNUserNotificationCenter>> {
        NSBundle::mainBundle()
            .bundleIdentifier()
            .map(|_| UNUserNotificationCenter::currentNotificationCenter())
    }

    /// `name`이 같은 알림은 쌓이지 않고 새것으로 바뀐다.
    pub fn show(name: &str, title: &str, text: &str) {
        let Some(center) = center() else { return };
        let content = UNMutableNotificationContent::new();
        content.setTitle(&NSString::from_str(title));
        content.setBody(&NSString::from_str(text));
        let request = UNNotificationRequest::requestWithIdentifier_content_trigger(
            &NSString::from_str(name),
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

    pub fn clear(name: &str) {
        if let Some(center) = center() {
            let names = NSArray::from_retained_slice(&[NSString::from_str(name)]);
            center.removeDeliveredNotificationsWithIdentifiers(&names);
        }
    }
}

#[cfg(windows)]
mod os {
    use tauri_winrt_notification::Toast;

    /// 설치 프로그램이 시작 메뉴 바로 가기에 적어 둔 앱 이름표. `tauri.conf.json`의 `identifier`와 같다.
    const APP: &str = "com.bananapanya.dachstown";

    pub fn show(_: &str, title: &str, text: &str) {
        if let Err(error) = Toast::new(APP).title(title).text1(text).sound(None).show() {
            eprintln!("알림을 보내지 못했습니다: {error}");
        }
    }

    pub fn clear(_: &str) {}
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn says_who_finished_and_how_long_it_took() {
        let said = |codex, minutes, english| {
            tongue::tests::SPOKEN.set(Some(english));
            let id = String::from("a");
            told(&Done { id, codex, minutes })
        };
        assert_eq!(
            said(false, 12, false),
            "Claude Code 작업이 끝났습니다. 12분 걸렸습니다."
        );
        assert_eq!(
            said(true, 125, false),
            "Codex 작업이 끝났습니다. 2시간 5분 걸렸습니다."
        );
        assert_eq!(said(true, 60, true), "Codex is done. It took 1 h.");
    }
}
