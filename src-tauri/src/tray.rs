//! 트레이 메뉴. 띠는 클릭이 통과하므로 조작은 모두 여기서 한다.

use crate::{Shared, options::Options, town::ERAS};
use tauri::{
    App, Manager, Wry,
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::{TrayIcon, TrayIconBuilder},
};

type Choices = Vec<(String, String)>;

fn groups() -> [(&'static str, &'static str, Choices); 5] {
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
            "size",
            "크기",
            list(&[
                ("auto", "자동"),
                ("small", "작게"),
                ("large", "크게"),
                ("huge", "아주 크게"),
            ]),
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
            "war",
            "침공",
            list(&[("normal", "기본"), ("more", "자주"), ("off", "끄기")]),
        ),
    ]
}

pub fn build(app: &App, options: &Options) -> tauri::Result<TrayIcon> {
    let show = CheckMenuItem::with_id(app, "show", "띠 보이기", true, options.show, None::<&str>)?;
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
        "지표 전광판 (CPU·GPU·메모리·네트워크)",
        true,
        options.board,
        None::<&str>,
    )?;
    let quit = MenuItem::with_id(app, "quit", "종료", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &PredefinedMenuItem::separator(app)?])?;
    let mut items: Vec<CheckMenuItem<Wry>> = Vec::new();
    for (group, title, choices) in groups() {
        let submenu = Submenu::new(app, title, true)?;
        for (value, name) in choices {
            let on = options.chosen(group) == value;
            let id = format!("{group}:{value}");
            let item = CheckMenuItem::with_id(app, id, name, true, on, None::<&str>)?;
            submenu.append(&item)?;
            items.push(item);
        }
        menu.append(&submenu)?;
    }
    menu.append_items(&[&pc, &board, &PredefinedMenuItem::separator(app)?, &quit])?;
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
                    for item in &items {
                        if let Some((g, v)) = item.id().as_ref().split_once(':')
                            && g == group
                        {
                            let _ = item.set_checked(v == value);
                        }
                    }
                }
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
