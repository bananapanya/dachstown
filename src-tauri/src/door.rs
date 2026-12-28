//! 닥스를 누르면 그 세션이 도는 프로그램을 연다. 승인은 거기서 사람이 한다.

use crate::{Shared, frame};
use std::{io, process::Command, sync::atomic::Ordering};
use tauri::{AppHandle, Manager, State};

/// 열 수 있는 닥스에 마우스가 올라왔거나 벗어났다. 뒤에 바탕화면뿐이면 벗어나도 클릭을 계속 받는다.
#[tauri::command]
pub fn aim(app: AppHandle, shared: State<Shared>, id: Option<String>) {
    let open = id.is_some_and(|id| link(&shared, &id).is_some());
    shared.open.store(open, Ordering::Relaxed);
    catch(&app, open || shared.bare.load(Ordering::Relaxed));
}

#[tauri::command(async)]
pub fn visit(shared: State<Shared>, id: String) -> Result<(), String> {
    // 누르는 사이에 세션이 닫혔으면 열지 않는다.
    let Some(link) = link(&shared, &id) else {
        return Ok(());
    };
    open(&link).map_err(|error| {
        eprintln!("세션을 열지 못했습니다: {error}");
        error.to_string()
    })
}

/// 띠가 클릭을 받을지, 뒤의 창으로 넘길지 정한다.
pub fn catch(app: &AppHandle, clicks: bool) {
    if let Some(strip) = app.get_webview_window(frame::STRIP) {
        let _ = strip.set_ignore_cursor_events(!clicks);
    }
}

fn link(shared: &Shared, id: &str) -> Option<String> {
    let view = shared.view.lock().unwrap();
    let dog = view.as_ref()?.dogs.iter().find(|dog| dog.id == id)?;
    dog.link.clone()
}

fn open(link: &str) -> io::Result<()> {
    #[cfg(target_os = "macos")]
    let mut command = Command::new("/usr/bin/open");
    // 탐색기에 주소를 그대로 넘기면 `=`에서 잘라 문서 폴더를 연다.
    #[cfg(windows)]
    let mut command = Command::new("rundll32.exe");
    #[cfg(windows)]
    command.arg("url.dll,FileProtocolHandler");
    let status = command.arg(link).status()?;
    status
        .success()
        .then_some(())
        .ok_or_else(|| io::Error::other(status.to_string()))
}
