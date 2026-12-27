//! 마을 사진을 사진 폴더에 저장하고 파일 탐색기에서 보여 준다.

use crate::{clock, town};
use std::{
    fs, io,
    path::{Path, PathBuf},
    process::Command,
};

/// 찍은 시각을 이름으로 쓴다. 파일 이름에 쌍점을 쓸 수 없어 시각은 마침표로 나눈다.
pub fn save(pictures: &Path, png: &[u8]) -> io::Result<PathBuf> {
    let folder = pictures.join("DachsTown");
    fs::create_dir_all(&folder)?;
    let at = town::now();
    let [.., hour, minute, second] = clock::local(at);
    let day = clock::day(at);
    let path = folder.join(format!(
        "DachsTown {day} {hour:02}.{minute:02}.{second:02}.png"
    ));
    fs::write(&path, png)?;
    Ok(path)
}

#[cfg(target_os = "macos")]
pub fn reveal(path: &Path) -> io::Result<()> {
    Command::new("/usr/bin/open").arg("-R").arg(path).status()?;
    Ok(())
}

#[cfg(windows)]
pub fn reveal(path: &Path) -> io::Result<()> {
    use std::os::windows::process::CommandExt;
    // 탐색기는 `/select,` 뒤의 경로만 따옴표로 묶어야 알아듣는다.
    Command::new("explorer.exe")
        .raw_arg(format!("/select,\"{}\"", path.display()))
        .spawn()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_under_the_time_it_was_taken() {
        let root = std::env::temp_dir().join(format!("dachstown-photo-{}", std::process::id()));
        let path = save(&root, b"png").unwrap();
        assert_eq!(fs::read(&path).unwrap(), b"png");
        let name = path.file_name().unwrap().to_str().unwrap();
        assert!(name.starts_with("DachsTown 20") && !name.contains(':'));
        let _ = fs::remove_dir_all(root);
    }
}
