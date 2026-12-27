//! 앱 업데이트. 다른 Dachs 앱처럼 하루 한 번 새 버전을 확인해 받아 두고, 자리를 비운 사이에 설치한다.
//! 엔진은 DachsTerm의 `updates.rs`와 같은 Tauri 업데이터이고, 서명이 맞는 파일만 설치한다.
//! 상태만 여기서 바꾸고 트레이는 `main.rs`의 `watch`가 1초마다 맞춘다.

use crate::{Shared, tongue::t, town::now};
use std::{fs, path::Path, sync::Mutex, thread, time::Duration};
use tauri::{AppHandle, Manager};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

const MINUTE: i64 = 60_000;
const DAY: i64 = 24 * 60 * MINUTE;
/// 켜자마자 확인하면 로그인 직후 네트워크가 없을 때가 많다.
const FIRST: i64 = 10_000;
/// 확인하지 못했으면 하루를 기다리지 않는다.
const RETRY: i64 = 60 * MINUTE;
const CHECK_TIMEOUT: Duration = Duration::from_secs(30);
const DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(15 * 60);
/// 이만큼 키보드와 마우스를 쓰지 않았으면 자리를 비운 것이다.
const AWAY: Duration = Duration::from_secs(300);

#[derive(Debug, Clone, Default, PartialEq, Eq)]
enum Phase {
    #[default]
    Idle,
    Checking,
    Latest,
    Available(String),
    /// 버전과 받은 비율(%).
    Downloading(String, Option<u64>),
    Ready(String),
    Installing(String),
    Failed(&'static str),
}

impl Phase {
    fn busy(&self) -> bool {
        matches!(
            self,
            Self::Checking | Self::Downloading(..) | Self::Installing(_)
        )
    }

    /// 알고 있는 새 버전의 표시. 없으면 `None`이다.
    fn badge(&self) -> Option<String> {
        Some(match self {
            Self::Available(version) => format!("{} {version}", t("새 버전", "New version")),
            Self::Downloading(_, percent) => {
                let percent = percent.map_or(String::new(), |percent| format!(" {percent}%"));
                format!("{}{percent}", t("다운로드 중", "Downloading"))
            }
            Self::Ready(version) => format!("{version} {}", t("설치 준비됨", "is ready")),
            Self::Installing(_) => t("설치 중", "Installing").into(),
            _ => return None,
        })
    }
}

struct State {
    phase: Phase,
    found: Option<Update>,
    /// 받아서 서명까지 확인한 파일.
    package: Option<Vec<u8>>,
    /// 다음에 저절로 확인할 시각.
    next: i64,
    /// 설치가 끝나면 다시 열지 않고 끝낸다.
    quit: bool,
}

pub struct Updates {
    state: Mutex<State>,
    version: String,
    /// 이 실행본이 스스로 업데이트할 수 없는 까닭.
    blocked: Option<&'static str>,
    /// 관리자 암호를 묻지 않고 바꿔 넣을 수 있다.
    silent: bool,
}

/// 트레이의 업데이트 메뉴에 보일 것.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Menu {
    pub badge: Option<String>,
    pub status: String,
    pub can_check: bool,
    pub can_install: bool,
    pub can_automate: bool,
}

#[derive(Debug, PartialEq, Eq)]
enum Job {
    Check,
    Install,
}

impl Updates {
    pub fn new(app: &AppHandle) -> Self {
        let exe = std::env::current_exe().unwrap_or_default();
        Self {
            state: Mutex::new(State {
                phase: Phase::Idle,
                found: None,
                package: None,
                next: now() + FIRST,
                quit: false,
            }),
            version: app.package_info().version.to_string(),
            blocked: blocked(!cfg!(debug_assertions), &exe),
            silent: os::replaceable(&exe),
        }
    }

    pub fn menu(&self) -> Menu {
        let state = self.state.lock().unwrap();
        let badge = state.phase.badge();
        let result = match &state.phase {
            _ if self.blocked.is_some() => self.blocked.map(String::from),
            Phase::Checking => Some(t("확인 중…", "checking…").into()),
            Phase::Latest => Some(t("최신 버전", "up to date").into()),
            Phase::Failed(reason) => Some((*reason).into()),
            _ => badge.clone(),
        };
        let mut status = format!("{} {}", t("현재 버전", "Version"), self.version);
        if let Some(result) = result {
            status += &format!(" · {result}");
        }
        let ready = matches!(state.phase, Phase::Ready(_));
        Menu {
            badge,
            status,
            can_check: self.blocked.is_none() && !state.phase.busy() && !ready,
            can_install: ready || matches!(state.phase, Phase::Available(_)),
            can_automate: self.blocked.is_none(),
        }
    }

    /// 저절로 할 일. `quiet`은 지금 다시 시작해도 방해가 되지 않는지 묻는다.
    fn due(&self, now: i64, quiet: impl FnOnce() -> bool) -> Option<Job> {
        if self.blocked.is_some() {
            return None;
        }
        let state = self.state.lock().unwrap();
        match state.phase {
            Phase::Ready(_) => (self.silent && quiet()).then_some(Job::Install),
            _ if state.phase.busy() => None,
            // 시계를 되돌려 너무 먼 앞날이 됐으면 바로 확인한다.
            _ => (now >= state.next || state.next - now > DAY).then_some(Job::Check),
        }
    }

    /// 자동 확인을 켜면 하루를 기다리지 않고 확인한다.
    pub fn hurry(&self) {
        self.state.lock().unwrap().next = 0;
    }

    fn start_check(&self) -> bool {
        let mut state = self.state.lock().unwrap();
        // 받아 둔 새 버전을 버리지 않는다.
        if self.blocked.is_some() || state.phase.busy() || matches!(state.phase, Phase::Ready(_)) {
            return false;
        }
        (state.phase, state.found) = (Phase::Checking, None);
        true
    }

    fn set(&self, phase: Phase) {
        self.state.lock().unwrap().phase = phase;
    }

    fn fail(&self, error: &Error, wait: i64) {
        eprintln!("업데이트하지 못했습니다: {error}");
        let mut state = self.state.lock().unwrap();
        state.phase = Phase::Failed(describe(error));
        (state.found, state.package) = (None, None);
        state.next = now() + wait;
    }
}

/// 자동 확인을 켠 동안 `watch`가 1초마다 부른다.
pub fn tick(app: &AppHandle, quiet: impl FnOnce() -> bool) {
    let quiet = || quiet() && os::untouched() >= AWAY;
    match app.state::<Updates>().due(now(), quiet) {
        Some(Job::Check) => check(app, true),
        Some(Job::Install) => install(app),
        None => {}
    }
}

/// 새 버전을 확인한다. `fetch`면 찾은 것을 받아 두기까지 한다.
pub fn check(app: &AppHandle, fetch: bool) {
    if !app.state::<Updates>().start_check() {
        return;
    }
    work(app, move |app, updates| {
        let found = tauri::async_runtime::block_on(async {
            app.updater_builder()
                .timeout(CHECK_TIMEOUT)
                .build()?
                .check()
                .await
        });
        let mut update = match found {
            Ok(Some(update)) => update,
            Ok(None) => {
                let mut state = updates.state.lock().unwrap();
                (state.phase, state.next) = (Phase::Latest, now() + DAY);
                return;
            }
            Err(error) => return updates.fail(&error, RETRY),
        };
        // 확인과 내려받기가 같은 제한 시간을 물려받는다.
        update.timeout = Some(DOWNLOAD_TIMEOUT);
        {
            let mut state = updates.state.lock().unwrap();
            (state.phase, state.next) = (Phase::Available(update.version.clone()), now() + DAY);
            state.found = Some(update);
        }
        if fetch {
            download(app, updates);
        }
    });
}

/// 새 버전으로 바꾸고 다시 연다. 아직 받지 않았으면 받는 것부터 한다.
pub fn install(app: &AppHandle) {
    let updates = app.state::<Updates>();
    if !updates.menu().can_install {
        return;
    }
    work(app, |app, updates| {
        if updates.state.lock().unwrap().package.is_none() && !download(app, updates) {
            return;
        }
        replace(app, updates);
    });
}

/// 받아 둔 새 버전이 있으면 설치하고 끝낸다. 바꿔 넣는 중이면 끝날 때까지 기다린다.
pub fn quit(app: &AppHandle) {
    let updates = app.state::<Updates>();
    let mut state = updates.state.lock().unwrap();
    let ready = matches!(state.phase, Phase::Ready(_)) && updates.silent;
    if !ready && !matches!(state.phase, Phase::Installing(_)) {
        drop(state);
        return app.exit(0);
    }
    state.quit = true;
    drop(state);
    if ready {
        work(app, |app, updates| {
            if !replace(app, updates) {
                app.exit(0);
            }
        });
    }
}

/// 메뉴를 멈추지 않게 따로 돌리고, 달라진 상태를 트레이에 바로 보인다.
fn work(app: &AppHandle, job: impl FnOnce(&AppHandle, &Updates) + Send + 'static) {
    app.state::<Shared>().wake.notify_one();
    let app = app.clone();
    thread::spawn(move || {
        job(&app, &app.state::<Updates>());
        app.state::<Shared>().wake.notify_one();
    });
}

fn download(app: &AppHandle, updates: &Updates) -> bool {
    let update = {
        let mut state = updates.state.lock().unwrap();
        let Some(update) = state.found.clone().filter(|_| !state.phase.busy()) else {
            return false;
        };
        state.phase = Phase::Downloading(update.version.clone(), None);
        update
    };
    app.state::<Shared>().wake.notify_one();
    let version = update.version.clone();
    let mut received = 0;
    let bytes = tauri::async_runtime::block_on(update.download(
        |chunk, total| {
            received += chunk as u64;
            let percent = total.map(|total| (received * 100 / total.max(1)).min(100));
            updates.set(Phase::Downloading(version.clone(), percent));
        },
        || {},
    ));
    match bytes {
        Ok(bytes) => {
            let mut state = updates.state.lock().unwrap();
            state.phase = Phase::Ready(version);
            state.package = Some(bytes);
            true
        }
        Err(error) => {
            updates.fail(&error, RETRY);
            false
        }
    }
}

/// Windows에서는 설치 프로그램이 앱을 끝내고 이어받으므로 성공하면 돌아오지 않는다.
fn replace(app: &AppHandle, updates: &Updates) -> bool {
    let (update, bytes, quit) = {
        let mut state = updates.state.lock().unwrap();
        if state.phase.busy() {
            return false;
        }
        let (Some(update), Some(bytes)) = (state.found.take(), state.package.take()) else {
            return false;
        };
        state.phase = Phase::Installing(update.version.clone());
        (update, bytes, state.quit)
    };
    app.state::<Shared>().wake.notify_one();
    if let Err(error) = update.restart_after_install(!quit).install(bytes) {
        updates.fail(&error, DAY);
        if updates.state.lock().unwrap().quit {
            app.exit(0);
        }
        return false;
    }
    if updates.state.lock().unwrap().quit {
        app.exit(0);
    } else {
        // 새로 켜진 앱이 잠금을 쥘 수 있어야 한다.
        let _ = app.state::<fs::File>().unlock();
        app.request_restart();
    }
    true
}

fn blocked(release: bool, exe: &Path) -> Option<&'static str> {
    if !release {
        return Some(t(
            "개발 빌드는 업데이트하지 않습니다",
            "development builds do not update",
        ));
    }
    if cfg!(target_os = "macos") {
        let path = exe.to_string_lossy();
        // DMG에서 바로 열었거나 macOS가 읽기 전용 자리로 옮겨 실행했다.
        if !path.contains(".app/Contents/MacOS/")
            || path.starts_with("/Volumes/DachsTown")
            || path.contains("/AppTranslocation/")
        {
            return Some(t(
                "응용 프로그램 폴더로 옮겨야 업데이트할 수 있습니다",
                "move it to the Applications folder to get updates",
            ));
        }
    }
    None
}

/// 플러그인의 문구는 영어이고 속사정을 적어 둔 것이라 그대로 보이지 않는다.
fn describe(error: &Error) -> &'static str {
    match error {
        Error::Reqwest(_) | Error::Network(_) | Error::ReleaseNotFound => t(
            "서버에 연결하지 못했습니다",
            "could not connect to the server",
        ),
        Error::TargetNotFound(_) | Error::TargetsNotFound(_) => {
            t("이 PC에 맞는 파일이 없습니다", "no file for this computer")
        }
        Error::Minisign(_)
        | Error::Base64(_)
        | Error::SignatureUtf8(_)
        | Error::SignedVersionMismatch { .. }
        | Error::MissingSignedVersion => t(
            "받은 파일의 서명이 맞지 않아 설치하지 않았습니다",
            "not installed: the signature does not match",
        ),
        _ => t(
            "설치하지 못했습니다. 쓰던 버전은 그대로입니다",
            "could not install; this version stays",
        ),
    }
}

#[cfg(target_os = "macos")]
mod os {
    use super::{Duration, Path};
    use std::{ffi::CString, os::unix::ffi::OsStrExt};

    #[link(name = "CoreGraphics", kind = "framework")]
    unsafe extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(state: i32, kind: u32) -> f64;
    }

    /// 마지막으로 키보드나 마우스를 쓴 뒤 지난 시간.
    pub fn untouched() -> Duration {
        const SESSION: i32 = 0;
        const ANY: u32 = u32::MAX;
        // SAFETY: 값만 주고받는 함수다.
        let seconds = unsafe { CGEventSourceSecondsSinceLastEventType(SESSION, ANY) };
        Duration::try_from_secs_f64(seconds).unwrap_or_default()
    }

    /// 앱 번들과 그것이 놓인 폴더에 쓸 수 있는지. 아니면 설치할 때 관리자 암호를 묻는다.
    pub fn replaceable(exe: &Path) -> bool {
        let writable = |path: &Path| {
            CString::new(path.as_os_str().as_bytes()).is_ok_and(|path| {
                // SAFETY: 끝에 0이 붙은 살아 있는 문자열을 넘긴다.
                unsafe { libc::access(path.as_ptr(), libc::W_OK) == 0 }
            })
        };
        exe.ancestors()
            .nth(3)
            .is_some_and(|bundle| writable(bundle) && bundle.parent().is_some_and(writable))
    }
}

#[cfg(windows)]
mod os {
    use super::{Duration, Path};
    use windows_sys::Win32::{
        System::SystemInformation::GetTickCount,
        UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
    };

    /// 마지막으로 키보드나 마우스를 쓴 뒤 지난 시간.
    pub fn untouched() -> Duration {
        let mut last = LASTINPUTINFO {
            cbSize: size_of::<LASTINPUTINFO>() as u32,
            dwTime: 0,
        };
        // SAFETY: 크기를 적은 살아 있는 구조체를 넘긴다.
        let since = unsafe {
            if GetLastInputInfo(&mut last) == 0 {
                return Duration::ZERO;
            }
            GetTickCount().wrapping_sub(last.dwTime)
        };
        Duration::from_millis(since.into())
    }

    /// 사용자마다 설치하므로 관리자 권한이 필요 없다.
    pub fn replaceable(_: &Path) -> bool {
        true
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn updates(phase: Phase) -> Updates {
        Updates {
            state: Mutex::new(State {
                phase,
                found: None,
                package: None,
                next: DAY,
                quit: false,
            }),
            version: "0.1.0".into(),
            blocked: None,
            silent: true,
        }
    }

    #[test]
    fn checks_once_a_day_and_when_the_clock_goes_back() {
        for phase in [Phase::Idle, Phase::Latest, Phase::Failed("")] {
            let updates = updates(phase);
            assert_eq!(updates.due(DAY - 1, || true), None);
            assert_eq!(updates.due(DAY, || false), Some(Job::Check));
            assert_eq!(updates.due(-1, || true), Some(Job::Check));
            updates.hurry();
            assert_eq!(updates.due(1, || false), Some(Job::Check));
        }
        for phase in [Phase::Checking, Phase::Downloading("1.0.0".into(), None)] {
            assert_eq!(updates(phase).due(DAY, || true), None);
        }
    }

    #[test]
    fn installs_on_its_own_only_when_nobody_minds() {
        let mut ready = updates(Phase::Ready("1.0.0".into()));
        assert_eq!(ready.due(0, || false), None);
        assert_eq!(ready.due(DAY, || true), Some(Job::Install));
        ready.silent = false;
        assert_eq!(ready.due(DAY, || true), None);
        assert!(ready.menu().can_install);
    }

    #[test]
    fn menu_offers_only_what_works() {
        let can = |phase| {
            let menu = updates(phase).menu();
            (menu.can_check, menu.can_install, menu.badge.is_some())
        };
        let new = || String::from("1.0.0");
        assert_eq!(can(Phase::Latest), (true, false, false));
        assert_eq!(can(Phase::Available(new())), (true, true, true));
        assert_eq!(
            can(Phase::Downloading(new(), Some(40))),
            (false, false, true)
        );
        assert_eq!(can(Phase::Ready(new())), (false, true, true));
        assert_eq!(can(Phase::Installing(new())), (false, false, true));
        let mut here = updates(Phase::Idle);
        here.blocked = Some("까닭");
        let menu = here.menu();
        assert!(!menu.can_check && !menu.can_automate && menu.status.ends_with("까닭"));
        assert_eq!(here.due(DAY, || true), None);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn mac_updates_only_an_app_it_can_replace() {
        let ok = |path: &str| blocked(true, Path::new(path)).is_none();
        assert!(ok("/Applications/DachsTown.app/Contents/MacOS/dachstown"));
        assert!(!ok("/Users/me/dev/target/release/dachstown"));
        assert!(!ok(
            "/Volumes/DachsTown/DachsTown.app/Contents/MacOS/dachstown"
        ));
        assert!(!ok(
            "/private/var/folders/x/T/AppTranslocation/1/d/DachsTown.app/Contents/MacOS/dachstown"
        ));
        assert!(!os::replaceable(Path::new(
            "/System/Applications/Notes.app/Contents/MacOS/Notes"
        )));
    }

    #[test]
    fn reads_how_long_the_computer_was_left_alone() {
        assert!(os::untouched() < Duration::from_secs(3600 * 24 * 365));
    }
}
