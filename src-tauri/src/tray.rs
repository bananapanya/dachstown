//! 트레이 메뉴. 띠는 클릭이 통과하므로 창을 옮기고 닫는 것 말고는 모두 여기서 조작한다.

use crate::{Shared, options::Options, town::ERAS};
use tauri::{
    App, AppHandle, Manager, Wry,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::{TrayIcon, TrayIconBuilder},
};

type Choices = Vec<(String, String)>;

/// 고른 값에 따라 표시가 바뀌는 항목.
struct Marks {
    choices: Vec<CheckMenuItem<Wry>>,
    size: Submenu<Wry>,
    behind: CheckMenuItem<Wry>,
}

const SIZE: &str = "size";

fn groups() -> [(&'static str, &'static str, Choices); 6] {
    let list = |items: &[(&str, &str)]| -> Choices {
        items
            .iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect()
    };
    let mut eras = list(&[("auto", "내 성장"), ("cycle", "순환 (10분마다)")]);
    eras.extend(ERAS.iter().map(|era| (era.id.clone(), era.name.clone())));
    [
        (
            "mode",
            "보기",
            list(&[("bottom", "아래 띠"), ("top", "위 띠"), ("window", "창")]),
        ),
        (
            SIZE,
            "크기",
            list(&[("small", "작게"), ("medium", "중간"), ("large", "크게")]),
        ),
        ("era", "시대", eras),
        (
            "time",
            "시간",
            list(&[
                ("auto", "실제 시각"),
                ("cycle", "순환 (하루를 24분에)"),
                ("dawn", "새벽"),
                ("day", "낮"),
                ("dusk", "노을"),
                ("night", "밤"),
            ]),
        ),
        (
            "weather",
            "날씨",
            list(&[
                ("auto", "무작위"),
                ("cycle", "순환 (5분마다)"),
                ("clear", "맑음"),
                ("cloud", "구름"),
                ("rain", "비"),
                ("snow", "눈"),
            ]),
        ),
        (
            "disaster",
            "재난",
            list(&[("normal", "기본"), ("more", "자주"), ("off", "끄기")]),
        ),
    ]
}

pub fn build(app: &App, options: &Options) -> tauri::Result<TrayIcon> {
    let show =
        CheckMenuItem::with_id(app, "show", "마을 보이기", true, options.show, None::<&str>)?;
    let behind = CheckMenuItem::with_id(
        app,
        "behind",
        "창을 항상 뒤에",
        true,
        options.behind,
        None::<&str>,
    )?;
    let pc = CheckMenuItem::with_id(
        app,
        "pc",
        "PC 상태를 풍경으로",
        true,
        options.pc,
        None::<&str>,
    )?;
    let board = CheckMenuItem::with_id(
        app,
        "board",
        "에이전트·PC 상태판",
        true,
        options.board,
        None::<&str>,
    )?;
    let tour = CheckMenuItem::with_id(
        app,
        "tour",
        "전체 순환 · 시연",
        true,
        options.tour,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &tour, &PredefinedMenuItem::separator(app)?])?;
    let mut marks: Vec<CheckMenuItem<Wry>> = Vec::new();
    let mut size = None;
    for (group, title, choices) in groups() {
        let submenu = Submenu::new(app, title, true)?;
        for (value, name) in choices {
            let on = options.chosen(group) == value;
            let id = format!("{group}:{value}");
            let item = CheckMenuItem::with_id(app, id, name, true, on, None::<&str>)?;
            submenu.append(&item)?;
            marks.push(item);
        }
        menu.append(&submenu)?;
        if group == "mode" {
            menu.append(&behind)?;
        }
        if group == SIZE {
            size = Some(submenu);
        }
    }
    menu.append_items(&[&pc, &board, &PredefinedMenuItem::separator(app)?, &quit])?;
    app.manage(Marks {
        choices: marks,
        size: size.expect("크기 메뉴"),
        behind: behind.clone(),
    });
    mark(app.handle(), options);
    TrayIconBuilder::with_id("tray")
        .icon(app.default_window_icon().expect("앱 아이콘").clone())
        .tooltip("DachsTown")
        .menu(&menu)
        .on_menu_event(move |app, event| {
            let shared = app.state::<Shared>();
            let id = event.id.as_ref();
            if id == "quit" {
                app.exit(0);
                return;
            }
            let mut options = shared.options.lock().unwrap();
            match id.split_once(':') {
                Some((group, value)) => {
                    options.choose(group, value);
                    mark(app, &options);
                }
                None if id == "tour" => options.tour = tour.is_checked().unwrap_or(false),
                None if id == "behind" => options.behind = behind.is_checked().unwrap_or(false),
                None if id == "show" => options.show = show.is_checked().unwrap_or(true),
                None if id == "board" => options.board = board.is_checked().unwrap_or(true),
                None => options.pc = pc.is_checked().unwrap_or(true),
            }
            options.save(&shared.data);
            drop(options);
            shared.wake.notify_one();
        })
        .build(app)
}

/// 메뉴의 표시를 지금 옵션에 맞춘다.
pub fn mark(app: &AppHandle, options: &Options) {
    let marks = app.state::<Marks>();
    for item in &marks.choices {
        if let Some((group, value)) = item.id().as_ref().split_once(':') {
            let _ = item.set_checked(options.chosen(group) == value);
        }
    }
    // 창의 크기는 끌어서 바꾼다.
    let _ = marks.size.set_enabled(!options.windowed());
    let _ = marks.behind.set_enabled(options.windowed());
}
