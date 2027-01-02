//! 트레이 메뉴. 띠는 열 수 있는 닥스 말고는 클릭이 통과하므로, 창을 옮기고 닫는 것 말고는 모두
//! 여기서 조작한다.

use crate::{
    Shared, dots, frame,
    monitors::{self, AUTO, Screen},
    options::Options,
    shortcut, startup,
    themes::{self, THEMES},
    tongue::{self, t},
    updates::{self, Updates},
};
use tauri::{
    App, AppHandle, Emitter, Manager, Wry,
    image::Image,
    menu::{CheckMenuItem, Menu, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu},
    tray::{TrayIcon, TrayIconBuilder},
};

type Choices = Vec<(String, String)>;

/// 고른 값에 따라 표시가 바뀌는 항목.
struct Marks {
    town: Submenu<Wry>,
    display: Submenu<Wry>,
    framing: Submenu<Wry>,
    scenery: Vec<(usize, Submenu<Wry>)>,
    tour: CheckMenuItem<Wry>,
    pc: CheckMenuItem<Wry>,
    choices: Vec<CheckMenuItem<Wry>>,
    show: MenuItem<Wry>,
    size: Submenu<Wry>,
    depth: Submenu<Wry>,
    behind: CheckMenuItem<Wry>,
    updates: Submenu<Wry>,
    version: MenuItem<Wry>,
    check: MenuItem<Wry>,
    install: MenuItem<Wry>,
    automatic: CheckMenuItem<Wry>,
    /// 모니터를 꽂거나 뺄 때마다 항목을 새로 채운다.
    monitors: Submenu<Wry>,
    /// 띠를 붙인 모니터에서 되는 크기만 채운다.
    zoom: Submenu<Wry>,
    /// 테마를 바꿀 때마다 그 테마의 시대로 새로 채운다.
    eras: Submenu<Wry>,
}

const SIZE: &str = "size";
const DEPTH: &str = "depth";
const ERA: &str = "era";
const TRAY_ICON: Image<'static> = tauri::include_image!("icons/tray.png");

fn visibility_action(shown: bool) -> &'static str {
    if shown {
        t("마을 숨기기", "Hide town")
    } else {
        t("마을 보이기", "Show town")
    }
}

fn toggle_town(app: &AppHandle) {
    crate::change(app, |options| options.show = !options.show);
}

fn list(items: &[(&str, &str)]) -> Choices {
    items
        .iter()
        .map(|(a, b)| (a.to_string(), b.to_string()))
        .collect()
}

fn ages(options: &Options) -> Choices {
    let mut eras = list(&[
        ("auto", t("내 성장", "My progress")),
        ("cycle", t("순환 (10분마다)", "Cycle (every 10 min)")),
    ]);
    let theme = themes::find(&options.theme);
    eras.extend(
        theme
            .eras
            .iter()
            .map(|era| (era.id.clone(), era.name().into())),
    );
    eras
}

fn groups(options: &Options) -> Vec<(&'static str, &'static str, Choices)> {
    let themes = THEMES
        .iter()
        .map(|theme| (theme.id.clone(), theme.name().into()))
        .collect();
    let mut groups = vec![
        (
            "mode",
            t("보기", "View"),
            list(&[
                ("bottom", t("아래 띠", "Bottom strip")),
                ("top", t("위 띠", "Top strip")),
                ("window", t("창", "Window")),
            ]),
        ),
        (
            SIZE,
            t("하늘 높이", "Sky height"),
            list(&[
                ("small", t("낮게", "Low")),
                ("medium", t("중간", "Medium")),
                ("large", t("높게", "High")),
            ]),
        ),
        (
            DEPTH,
            t("지형 깊이", "Terrain depth"),
            list(&[
                ("small", t("기본", "Standard")),
                ("medium", t("중간 (1.5배)", "Medium (1.5×)")),
                ("large", t("크게 (2배)", "Large (2×)")),
            ]),
        ),
        (
            "transparency",
            t("투명도", "Transparency"),
            list(&[
                ("off", t("없음 (기본)", "None (default)")),
                ("all15", t("전체 15%", "Uniform 15%")),
                ("all30", t("전체 30%", "Uniform 30%")),
                ("all50", t("전체 50%", "Uniform 50%")),
                ("top40", t("위로 갈수록 최대 40%", "Fade to 40% at top")),
                ("top70", t("위로 갈수록 최대 70%", "Fade to 70% at top")),
                ("top100", t("위로 갈수록 최대 100%", "Fade to 100% at top")),
            ]),
        ),
        ("theme", t("테마", "Theme"), themes),
        (ERA, t("시대", "Era"), ages(options)),
        (
            "time",
            t("시간", "Time"),
            list(&[
                ("auto", t("실제 시각", "Real time")),
                (
                    "cycle",
                    t("순환 (하루를 24분에)", "Cycle (a day in 24 min)"),
                ),
                ("dawn", t("새벽", "Dawn")),
                ("day", t("낮", "Day")),
                ("dusk", t("노을", "Sunset")),
                ("night", t("밤", "Night")),
            ]),
        ),
        (
            "weather",
            t("날씨", "Weather"),
            list(&[
                ("auto", t("무작위", "Random")),
                ("cycle", t("순환 (5분마다)", "Cycle (every 5 min)")),
                ("clear", t("맑음", "Clear")),
                ("cloud", t("구름", "Cloudy")),
                ("rain", t("비", "Rain")),
                ("snow", t("눈", "Snow")),
            ]),
        ),
        (
            "disaster",
            t("재난", "Disasters"),
            list(&[
                ("normal", t("기본", "Normal")),
                ("more", t("자주", "Often")),
                ("off", t("끄기", "Off")),
            ]),
        ),
    ];
    // 고를 것이 없는 메뉴는 보이지 않는다.
    groups.retain(|(.., choices)| choices.len() > 1);
    groups
}

pub fn build(app: &App, options: &Options) -> tauri::Result<TrayIcon> {
    let show = MenuItem::with_id(
        app,
        "show",
        visibility_action(options.show),
        true,
        None::<&str>,
    )?;
    let behind = CheckMenuItem::with_id(
        app,
        "behind",
        t("창을 항상 뒤에", "Keep window behind others"),
        true,
        options.behind,
        None::<&str>,
    )?;
    let pc = CheckMenuItem::with_id(
        app,
        "pc",
        t("PC 상태를 풍경으로", "Computer load in the scenery"),
        true,
        options.pc,
        None::<&str>,
    )?;
    let board = CheckMenuItem::with_id(
        app,
        "board",
        t("에이전트·PC 상태판", "Agent and computer board"),
        true,
        options.board,
        None::<&str>,
    )?;
    let records = MenuItem::with_id(
        app,
        "records",
        t("기록 보기", "Show records"),
        true,
        None::<&str>,
    )?;
    let photo = MenuItem::with_id(
        app,
        "photo",
        t("마을 사진 저장", "Save a picture of the town"),
        true,
        None::<&str>,
    )?;
    let alert = CheckMenuItem::with_id(
        app,
        "alert",
        t("승인 대기 알림", "Notify when approval is needed"),
        true,
        options.alert,
        None::<&str>,
    )?;
    let done = CheckMenuItem::with_id(
        app,
        "done",
        t("작업 완료 알림", "Notify when long work finishes"),
        true,
        options.done,
        None::<&str>,
    )?;
    let hotkey = CheckMenuItem::with_id(
        app,
        "hotkey",
        if tongue::english() {
            format!("Hide with {}", shortcut::NAME)
        } else {
            format!("{}로 숨기기", shortcut::NAME)
        },
        true,
        shortcut::set(app.handle(), options.hotkey),
        None::<&str>,
    )?;
    let tour = CheckMenuItem::with_id(
        app,
        "tour",
        t("전체 순환 · 시연", "Full tour · demo"),
        true,
        options.tour,
        None::<&str>,
    )?;
    let login = CheckMenuItem::with_id(
        app,
        "login",
        t("로그인할 때 열기", "Open at login"),
        true,
        startup::enabled(),
        None::<&str>,
    )?;
    let version = MenuItem::with_id(app, "version", "", false, None::<&str>)?;
    let check = MenuItem::with_id(
        app,
        "check",
        t("지금 확인", "Check now"),
        true,
        None::<&str>,
    )?;
    let install = MenuItem::with_id(
        app,
        "install",
        t("설치 후 재시작", "Install and restart"),
        false,
        None::<&str>,
    )?;
    let automatic = CheckMenuItem::with_id(
        app,
        "automatic",
        t("업데이트 자동 확인", "Check for updates automatically"),
        true,
        options.auto_update,
        None::<&str>,
    )?;
    let line = PredefinedMenuItem::separator(app)?;
    let news = Submenu::with_items(
        app,
        t("업데이트", "Updates"),
        true,
        &[&version, &check, &install, &line, &automatic],
    )?;
    let quit = MenuItem::with_id(app, "quit", t("종료", "Quit"), true, None::<&str>)?;
    let line = PredefinedMenuItem::separator(app)?;
    let town = Submenu::new(app, t("마을 꾸미기", "Customize town"), true)?;
    let display = Submenu::new(app, t("화면 설정", "Display settings"), true)?;
    let settings = Submenu::with_items(
        app,
        t("앱 설정", "App settings"),
        true,
        &[
            &alert,
            &done,
            &PredefinedMenuItem::separator(app)?,
            &hotkey,
            &login,
            &news,
        ],
    )?;
    let mut marks: Vec<CheckMenuItem<Wry>> = Vec::new();
    let mut scenery = Vec::new();
    let (mut size, mut depth, mut eras) = (None, None, None);
    let screens = Submenu::new(app, t("모니터", "Display"), true)?;
    let zoom = Submenu::new(app, t("마을 크기", "Town size"), true)?;
    let framing = Submenu::new(app, t("크기와 구도", "Size and framing"), true)?;
    framing.append(&zoom)?;
    for (group, title, choices) in groups(options) {
        let submenu = Submenu::new(app, title, true)?;
        for (value, name) in choices {
            let on = options.chosen(group) == value;
            let id = format!("{group}:{value}");
            let item = CheckMenuItem::with_id(app, id, name, true, on, None::<&str>)?;
            submenu.append(&item)?;
            if group != ERA {
                marks.push(item);
            }
        }
        match group {
            "mode" => display.append_items(&[&submenu, &screens, &framing])?,
            SIZE | DEPTH => framing.append(&submenu)?,
            "transparency" => display.append(&submenu)?,
            _ => {
                if matches!(group, ERA | "weather" | "disaster") {
                    scenery.push((town.items()?.len(), submenu.clone()));
                }
                town.append(&submenu)?;
            }
        }
        match group {
            SIZE => size = Some(submenu),
            DEPTH => depth = Some(submenu),
            ERA => eras = Some(submenu),
            _ => {}
        }
    }
    town.append_items(&[&tour, &PredefinedMenuItem::separator(app)?, &photo])?;
    display.append_items(&[&behind, &PredefinedMenuItem::separator(app)?, &board, &pc])?;
    let menu = Menu::with_items(
        app,
        &[
            &show,
            &records,
            &line,
            &town,
            &display,
            &settings,
            &PredefinedMenuItem::separator(app)?,
            &quit,
        ],
    )?;
    app.manage(Marks {
        town,
        display,
        framing,
        scenery,
        tour: tour.clone(),
        pc: pc.clone(),
        choices: marks,
        show,
        size: size.expect("크기 메뉴"),
        depth: depth.expect("지형 깊이 메뉴"),
        behind: behind.clone(),
        updates: news,
        version,
        check,
        install,
        automatic: automatic.clone(),
        monitors: screens,
        zoom,
        eras: eras.expect("시대 메뉴"),
    });
    mark(app.handle(), options);
    let tray = TrayIconBuilder::with_id("tray")
        .icon(TRAY_ICON)
        .tooltip("DachsTown")
        .menu(&menu);
    #[cfg(windows)]
    let tray = tray
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            use tauri::tray::{MouseButton, MouseButtonState, TrayIconEvent};
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                toggle_town(tray.app_handle());
            }
        });
    tray.on_menu_event(move |app, event| {
        let shared = app.state::<Shared>();
        let id = event.id.as_ref();
        match id {
            "show" => return toggle_town(app),
            "quit" => return updates::quit(app),
            "check" => {
                let fetch = shared.options.lock().unwrap().auto_update;
                return updates::check(app, fetch);
            }
            "install" => return updates::install(app),
            // 그림은 화면이 그려 `photo` 명령으로 돌려준다.
            "photo" => {
                let _ = app.emit("photo", ());
                return;
            }
            "records" => {
                let app = app.clone();
                std::thread::spawn(move || {
                    if let Err(error) = frame::open_records(&app) {
                        eprintln!("기록 창을 열지 못했습니다: {error}");
                    }
                    app.state::<Shared>().wake.notify_one();
                });
                return;
            }
            _ => {}
        }
        if id == "login" {
            if let Err(error) = startup::set(login.is_checked().unwrap_or(false)) {
                eprintln!("로그인할 때 열기를 바꾸지 못했습니다: {error}");
            }
            // 실제로 등록된 대로 표시한다.
            let _ = login.set_checked(startup::enabled());
            return;
        }
        let mut options = shared.options.lock().unwrap();
        match id.split_once(':') {
            Some((group, value)) => {
                options.choose(group, value);
                if group == "theme" {
                    let choices = ages(&options)
                        .into_iter()
                        .map(|(id, name)| (id, name, true));
                    refill(app, &app.state::<Marks>().eras, ERA, choices);
                }
                mark(app, &options);
            }
            None if id == "tour" => options.tour = tour.is_checked().unwrap_or(false),
            None if id == "behind" => options.behind = behind.is_checked().unwrap_or(false),
            None if id == "automatic" => {
                options.auto_update = automatic.is_checked().unwrap_or(true);
                if options.auto_update {
                    app.state::<Updates>().hurry();
                }
            }
            None if id == "alert" => options.alert = alert.is_checked().unwrap_or(true),
            None if id == "done" => options.done = done.is_checked().unwrap_or(true),
            // 다른 앱이 쓰는 키라 켜지 못했으면 꺼진 것으로 둔다.
            None if id == "hotkey" => {
                options.hotkey = shortcut::set(app, hotkey.is_checked().unwrap_or(true));
                let _ = hotkey.set_checked(options.hotkey);
            }
            None if id == "board" => options.board = board.is_checked().unwrap_or(true),
            None if id == "pc" => options.pc = pc.is_checked().unwrap_or(true),
            None => return,
        }
        options.save(&shared.data);
        drop(options);
        shared.wake.notify_one();
    })
    .build(app)
}

/// 업데이트 메뉴를 지금 상태에 맞춘다. 새 버전이 있으면 메뉴 이름에도 적는다.
pub fn update(app: &AppHandle, menu: &updates::Menu) {
    let marks = app.state::<Marks>();
    let title = t("업데이트", "Updates");
    let title = match &menu.badge {
        Some(badge) => format!("{title} · {badge}"),
        None => title.into(),
    };
    let _ = marks.updates.set_text(title);
    let _ = marks.version.set_text(&menu.status);
    let _ = marks.check.set_enabled(menu.can_check);
    let _ = marks.install.set_enabled(menu.can_install);
    let _ = marks.automatic.set_enabled(menu.can_automate);
}

/// 띠가 숨어 있어도 알 수 있게 아이콘에 점을 찍는다. 오른쪽 위 주황은 승인을 기다리는 세션이
/// 있다는 뜻이고, 오른쪽 아래 파랑은 새 버전이 있다는 뜻이다.
pub fn call(app: &AppHandle, waiting: bool, news: bool) {
    if let Some(tray) = app.tray_by_id("tray") {
        let _ = tray.set_icon(Some(dotted(&TRAY_ICON, waiting, news)));
    }
}

/// 점을 얹은 아이콘. 닥스와 겹쳐도 구분되게 둘레를 비운다.
fn dotted(icon: &Image, waiting: bool, news: bool) -> Image<'static> {
    let (width, height) = (icon.width(), icon.height());
    let mut rgba = icon.rgba().to_vec();
    let radius = f64::from(width.min(height)) * 0.16;
    let x = f64::from(width) - radius;
    let dots = [
        (waiting, radius, [255, 140, 26, 255]),
        (news, f64::from(height) - radius, [43, 134, 255, 255]),
    ];
    for (_, y, color) in dots.into_iter().filter(|(on, ..)| *on) {
        for (i, pixel) in rgba.as_chunks_mut::<4>().0.iter_mut().enumerate() {
            let (at, row) = (i as u32 % width, i as u32 / width);
            let far = (f64::from(at) + 0.5 - x).hypot(f64::from(row) + 0.5 - y);
            if far <= radius {
                pixel.copy_from_slice(&color);
            } else if far <= radius * 1.3 {
                pixel.fill(0);
            }
        }
    }
    Image::new_owned(rgba, width, height)
}

/// 켜진 모니터로 메뉴를 새로 채운다. 고른 모니터가 빠져 있으면 그것도 알려 준다.
pub fn monitors(app: &AppHandle, screens: &[Screen], options: &Options) {
    let mut named = screens.to_vec();
    monitors::name(app, &mut named);
    let mut choices = vec![(
        AUTO,
        t("주 모니터 따라가기", "Follow the main display").to_string(),
        true,
    )];
    for (i, screen) in named.iter().enumerate() {
        choices.push((&screen.key, monitors::label(&named, i), true));
    }
    let wanted = options.monitor.as_str();
    if choices.iter().all(|(key, ..)| *key != wanted) {
        choices.push((
            wanted,
            t("고른 모니터 (연결 안 됨)", "Chosen display (not connected)").to_string(),
            false,
        ));
    }
    let marks = app.state::<Marks>();
    refill(app, &marks.monitors, "monitor", choices);
    let sizes = [
        ("small", t("작게", "Small")),
        ("medium", t("중간", "Medium")),
        ("large", t("크게", "Large")),
    ];
    let count = monitors::pick(screens, wanted).map_or(1, |screen| dots(screen).len());
    let choices = sizes
        .into_iter()
        .take(count)
        .map(|(value, name)| (value, name.to_string(), true));
    refill(app, &marks.zoom, "zoom", choices);
    mark(app, options);
}

/// 메뉴의 항목을 모두 갈아 끼운다. `choices`는 값, 이름, 고를 수 있는지다.
fn refill<T: std::fmt::Display>(
    app: &AppHandle,
    menu: &Submenu<Wry>,
    group: &str,
    choices: impl IntoIterator<Item = (T, String, bool)>,
) {
    for item in menu.items().unwrap_or_default() {
        let _ = menu.remove(&item);
    }
    for (value, label, on) in choices {
        let id = format!("{group}:{value}");
        if let Ok(item) = CheckMenuItem::with_id(app, id, label, on, false, None::<&str>) {
            let _ = menu.append(&item);
        }
    }
}

/// 메뉴의 표시를 지금 옵션에 맞춘다.
pub fn mark(app: &AppHandle, options: &Options) {
    let marks = app.state::<Marks>();
    let islands = options.theme == "archipelago";
    if islands == marks.town.get(marks.tour.id()).is_some() {
        if islands {
            let _ = marks.town.remove(&marks.tour);
            for (_, sub) in &marks.scenery {
                let _ = marks.town.remove(sub);
            }
            let _ = marks.display.remove(&marks.framing);
            let _ = marks.framing.remove(&marks.zoom);
            let _ = marks.display.insert(&marks.zoom, 2);
            let _ = marks.display.remove(&marks.pc);
        } else {
            for (index, sub) in &marks.scenery {
                let _ = marks.town.insert(sub, *index);
            }
            let _ = marks.town.insert(&marks.tour, 5);
            let _ = marks.display.remove(&marks.zoom);
            let _ = marks.framing.insert(&marks.zoom, 0);
            let _ = marks.display.insert(&marks.framing, 2);
            let _ = marks.display.append(&marks.pc);
        }
    }
    for item in &marks.choices {
        if let Some((group, value)) = item.id().as_ref().split_once(':') {
            let _ = item.set_checked(options.chosen(group) == value);
        }
    }
    let refilled = [&marks.monitors, &marks.eras].map(|menu| menu.items().unwrap_or_default());
    for item in refilled.into_iter().flatten() {
        if let MenuItemKind::Check(item) = item
            && let Some((group, value)) = item.id().as_ref().split_once(':')
        {
            let _ = item.set_checked(options.chosen(group) == value);
        }
    }
    let zooms = marks.zoom.items().unwrap_or_default();
    let chosen = options.zoom_step().min(zooms.len().saturating_sub(1));
    for (i, item) in zooms.iter().enumerate() {
        if let MenuItemKind::Check(item) = item {
            let _ = item.set_checked(i == chosen);
        }
    }
    let _ = marks.show.set_text(visibility_action(options.show));
    // 창의 자리와 크기는 끌어서 바꾼다.
    let _ = marks.monitors.set_enabled(!options.windowed());
    let _ = marks
        .zoom
        .set_enabled(!options.windowed() && zooms.len() > 1);
    let _ = marks.size.set_enabled(!options.windowed());
    let _ = marks.depth.set_enabled(!options.windowed());
    let _ = marks.behind.set_enabled(options.windowed());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn icon_has_a_dot_in_the_corner_for_each_piece_of_news() {
        let plain = Image::new_owned(vec![9; 32 * 32 * 4], 32, 32);
        assert_eq!(dotted(&plain, false, false).rgba(), plain.rgba());
        let icon = dotted(&plain, true, false);
        let at = |x: usize, y: usize| &icon.rgba()[(y * 32 + x) * 4..][..4];
        assert_eq!((icon.width(), icon.height()), (32, 32));
        assert_eq!(at(27, 5), [255, 140, 26, 255]);
        assert_eq!(at(21, 5), [0; 4]);
        assert_eq!(at(5, 25), [9; 4]);
        assert_eq!(at(25, 25), [9; 4]);
        let icon = dotted(&plain, true, true);
        let at = |x: usize, y: usize| &icon.rgba()[(y * 32 + x) * 4..][..4];
        assert_eq!(at(25, 7), [255, 140, 26, 255]);
        assert_eq!(at(25, 25), [43, 134, 255, 255]);
    }
}
