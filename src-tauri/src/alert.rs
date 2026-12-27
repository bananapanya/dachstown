//! 승인을 기다리거나 오래 걸린 작업을 끝낸 세션을 운영체제의 알림으로 알린다. 소리는 내지 않는다.

use crate::{
    tongue::{self, t},
    town::Done,
};

/// 승인 대기는 여럿이어도 알림 하나로 모은다.
const WAITING: &str = "waiting";

/// 앱이 앞에 있을 때도 알림이 보이게 한다. 다른 플랫폼은 언제나 보여 준다.
#[cfg(target_os = "macos")]
pub fn start() {
    os::start();
}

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

/// 거두지 않은 알림의 이름과 번호. macOS에 권한을 묻는 사이에 거두었거나 새것으로 바뀐 알림은, 뒤늦게
/// 허락을 받아도 띄우지 않는다.
#[cfg(any(target_os = "macos", test))]
struct Wanted {
    last: u64,
    names: std::collections::BTreeMap<String, u64>,
}

#[cfg(any(target_os = "macos", test))]
impl Wanted {
    const fn new() -> Self {
        Self {
            last: 0,
            names: std::collections::BTreeMap::new(),
        }
    }

    fn add(&mut self, name: &str) -> u64 {
        self.last += 1;
        self.names.insert(name.into(), self.last);
        self.last
    }

    fn remove(&mut self, name: &str) {
        self.names.remove(name);
    }

    fn still(&self, name: &str, number: u64) -> bool {
        self.names.get(name) == Some(&number)
    }
}

#[cfg(target_os = "macos")]
mod os {
    use super::Wanted;
    use block2::{DynBlock, RcBlock};
    use objc2::{
        AnyThread, define_class, msg_send,
        rc::Retained,
        runtime::{Bool, NSObject, NSObjectProtocol, ProtocolObject},
    };
    use objc2_foundation::{NSArray, NSBundle, NSError, NSString};
    use objc2_user_notifications::{
        UNAuthorizationOptions, UNMutableNotificationContent, UNNotification,
        UNNotificationPresentationOptions, UNNotificationRequest, UNUserNotificationCenter,
        UNUserNotificationCenterDelegate,
    };
    use std::sync::{Mutex, PoisonError};

    static WANTED: Mutex<Wanted> = Mutex::new(Wanted::new());

    define_class!(
        // SAFETY: `NSObject`를 이어받는 데는 조건이 없고, 이 자료형에는 `Drop`이 없다.
        #[unsafe(super(NSObject))]
        struct Presenter;

        unsafe impl NSObjectProtocol for Presenter {}

        unsafe impl UNUserNotificationCenterDelegate for Presenter {
            #[unsafe(method(userNotificationCenter:willPresentNotification:withCompletionHandler:))]
            fn will_present(
                &self,
                _: &UNUserNotificationCenter,
                _: &UNNotification,
                answer: &DynBlock<dyn Fn(UNNotificationPresentationOptions)>,
            ) {
                answer.call((UNNotificationPresentationOptions::Banner
                    | UNNotificationPresentationOptions::List,));
            }
        }
    );

    impl Presenter {
        fn new() -> Retained<Self> {
            let empty = Self::alloc().set_ivars(());
            // SAFETY: 방금 만든 빈 객체를 `NSObject`의 `init`으로 채운다.
            unsafe { msg_send![super(empty), init] }
        }
    }

    #[test]
    fn answers_when_a_notification_comes_while_in_front() {
        let asked =
            objc2::sel!(userNotificationCenter:willPresentNotification:withCompletionHandler:);
        assert!(Presenter::new().respondsToSelector(asked));
    }

    /// macOS는 앱이 앞에 있으면 이렇게 허락해야만 알림을 띄운다. 창을 만들기 전에 부른다.
    pub fn start() {
        let Some(center) = center() else { return };
        let presenter = Presenter::new();
        center.setDelegate(Some(ProtocolObject::from_ref(&*presenter)));
        // 알림 센터는 이것을 붙들지 않는다. 앱이 끝날 때까지 살려 둔다.
        std::mem::forget(presenter);
    }

    /// 번들이 아닌 개발용 실행 파일에서 알림 센터를 부르면 앱이 죽는다.
    fn center() -> Option<Retained<UNUserNotificationCenter>> {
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
        let name = name.to_owned();
        let number = wanted().add(&name);
        // 허락은 처음 한 번만 묻고, 그 뒤에는 고른 대로 바로 답이 온다.
        let answer = RcBlock::new(move |allowed: Bool, error: *mut NSError| {
            // SAFETY: 오류가 있으면 이 블록이 끝날 때까지 살아 있는 `NSError`다.
            if let Some(error) = unsafe { error.as_ref() } {
                eprintln!("알림을 보내지 못했습니다: {error}");
            }
            if allowed.as_bool() && wanted().still(&name, number) {
                UNUserNotificationCenter::currentNotificationCenter()
                    .addNotificationRequest_withCompletionHandler(&request, None);
            }
        });
        center.requestAuthorizationWithOptions_completionHandler(
            UNAuthorizationOptions::Alert,
            &answer,
        );
    }

    fn wanted() -> std::sync::MutexGuard<'static, Wanted> {
        WANTED.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn clear(name: &str) {
        wanted().remove(name);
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
    fn drops_what_was_cleared_while_asking_for_permission() {
        let mut wanted = Wanted::new();
        let (first, other) = (wanted.add("waiting"), wanted.add("a"));
        assert!(wanted.still("waiting", first));
        let second = wanted.add("waiting");
        assert!(!wanted.still("waiting", first) && wanted.still("waiting", second));
        wanted.remove("waiting");
        assert!(!wanted.still("waiting", second) && wanted.still("a", other));
    }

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
