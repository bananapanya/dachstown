//! 로그인할 때 저절로 켜지게 한다. 운영체제에 적어 둔 것이 곧 설정이라 따로 저장하지 않는다.

use std::{env, io};

/// 지금 실행한 이 앱이 등록되어 있는지. 앱을 옮겨 자리가 달라졌으면 꺼진 것으로 본다.
pub fn enabled() -> bool {
    program().is_ok_and(|program| os::enabled(&program))
}

pub fn set(on: bool) -> io::Result<()> {
    let program = program()?;
    if on && temporary(&program) {
        return Err(io::Error::other(
            "앱을 먼저 응용 프로그램 폴더로 옮겨야 합니다",
        ));
    }
    os::set(&program, on)
}

fn program() -> io::Result<String> {
    let path = env::current_exe()?;
    path.into_os_string()
        .into_string()
        .map_err(|_| io::Error::other("앱의 경로를 글자로 적을 수 없습니다"))
}

/// DMG에서 바로 열었거나 macOS가 임시 자리로 옮겨 실행했다. 다음 로그인 때는 없는 자리다.
fn temporary(program: &str) -> bool {
    program.starts_with("/Volumes/DachsTown") || program.contains("/AppTranslocation/")
}

/// 사용자마다 있는 LaunchAgents에 적는다. 다음 로그인부터 적용되고, 지금 켜진 앱은 건드리지 않는다.
#[cfg(target_os = "macos")]
mod os {
    use super::{env, io};
    use std::{
        fs,
        path::{Path, PathBuf},
    };

    const NAME: &str = "com.bananapanya.dachstown";

    fn folder() -> io::Result<PathBuf> {
        let home = env::home_dir().ok_or_else(|| io::Error::other("홈 폴더가 없습니다"))?;
        Ok(home.join("Library/LaunchAgents"))
    }

    pub fn enabled(program: &str) -> bool {
        folder().is_ok_and(|folder| written(&folder, program))
    }

    pub fn set(program: &str, on: bool) -> io::Result<()> {
        write(&folder()?, program, on)
    }

    pub fn written(folder: &Path, program: &str) -> bool {
        fs::read_to_string(file(folder)).is_ok_and(|text| text == agent(program))
    }

    pub fn write(folder: &Path, program: &str, on: bool) -> io::Result<()> {
        if on {
            fs::create_dir_all(folder)?;
            return fs::write(file(folder), agent(program));
        }
        match fs::remove_file(file(folder)) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
            _ => Ok(()),
        }
    }

    pub fn file(folder: &Path) -> PathBuf {
        folder.join(format!("{NAME}.plist"))
    }

    fn agent(program: &str) -> String {
        let program = program
            .replace('&', "&amp;")
            .replace('<', "&lt;")
            .replace('>', "&gt;");
        format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>Label</key>
	<string>{NAME}</string>
	<key>AssociatedBundleIdentifiers</key>
	<string>{NAME}</string>
	<key>ProgramArguments</key>
	<array>
		<string>{program}</string>
	</array>
	<key>ProcessType</key>
	<string>Interactive</string>
	<key>RunAtLoad</key>
	<true/>
</dict>
</plist>
"#
        )
    }
}

/// 사용자마다 있는 Run 키에 적는다. 이름이 제품 이름과 같아야 제거 프로그램이 함께 지운다.
#[cfg(windows)]
mod os {
    use super::io;
    use std::ptr;
    use windows_sys::Win32::{
        Foundation::{ERROR_FILE_NOT_FOUND, ERROR_SUCCESS, WIN32_ERROR},
        System::Registry::{
            HKEY_CURRENT_USER, REG_SZ, RRF_RT_REG_BINARY, RRF_RT_REG_SZ, RegDeleteKeyValueW,
            RegGetValueW, RegSetKeyValueW,
        },
    };

    const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
    /// 작업 관리자에서 끈 항목. 첫 바이트가 홀수면 꺼진 것이다.
    const APPROVED: &str =
        r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
    const NAME: &str = "DachsTown";

    fn wide(text: &str) -> Vec<u16> {
        text.encode_utf16().chain([0]).collect()
    }

    fn command(program: &str) -> Vec<u16> {
        wide(&format!("\"{program}\""))
    }

    fn check(code: WIN32_ERROR) -> io::Result<()> {
        match code {
            ERROR_SUCCESS => Ok(()),
            code => Err(io::Error::from_raw_os_error(code as i32)),
        }
    }

    fn forget(key: &str) -> io::Result<()> {
        let (key, name) = (wide(key), wide(NAME));
        match unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, key.as_ptr(), name.as_ptr()) } {
            ERROR_FILE_NOT_FOUND => Ok(()),
            code => check(code),
        }
    }

    pub fn enabled(program: &str) -> bool {
        let name = wide(NAME);
        let command = command(program);
        let mut found = vec![0u16; command.len()];
        let mut size = (found.len() * 2) as u32;
        // 더 긴 값이 적혀 있으면 자리가 모자라 실패한다. 어차피 이 앱의 것이 아니다.
        let read = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                wide(RUN).as_ptr(),
                name.as_ptr(),
                RRF_RT_REG_SZ,
                ptr::null_mut(),
                found.as_mut_ptr().cast(),
                &mut size,
            )
        };
        if read != ERROR_SUCCESS || found != command {
            return false;
        }
        let mut state = [0u8; 12];
        let mut size = state.len() as u32;
        let read = unsafe {
            RegGetValueW(
                HKEY_CURRENT_USER,
                wide(APPROVED).as_ptr(),
                name.as_ptr(),
                RRF_RT_REG_BINARY,
                ptr::null_mut(),
                state.as_mut_ptr().cast(),
                &mut size,
            )
        };
        read != ERROR_SUCCESS || state[0] % 2 == 0
    }

    pub fn set(program: &str, on: bool) -> io::Result<()> {
        if !on {
            return forget(RUN);
        }
        let command = command(program);
        check(unsafe {
            RegSetKeyValueW(
                HKEY_CURRENT_USER,
                wide(RUN).as_ptr(),
                wide(NAME).as_ptr(),
                REG_SZ,
                command.as_ptr().cast(),
                (command.len() * 2) as u32,
            )
        })?;
        forget(APPROVED)
    }
}

#[cfg(not(any(windows, target_os = "macos")))]
mod os {
    use super::io;

    pub fn enabled(_: &str) -> bool {
        false
    }

    pub fn set(_: &str, _: bool) -> io::Result<()> {
        Err(io::ErrorKind::Unsupported.into())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn apps_run_from_a_temporary_place_are_not_registered() {
        assert!(temporary(
            "/Volumes/DachsTown/DachsTown.app/Contents/MacOS/dachstown"
        ));
        assert!(temporary(
            "/private/var/folders/x/T/AppTranslocation/1/d/DachsTown.app/Contents/MacOS/dachstown"
        ));
        assert!(!temporary(
            "/Applications/DachsTown.app/Contents/MacOS/dachstown"
        ));
        assert!(!temporary(
            r"C:\Users\a\AppData\Local\DachsTown\dachstown.exe"
        ));
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn remembers_only_the_app_that_was_registered() {
        let root = env::temp_dir().join(format!("dachstown-startup-{}", std::process::id()));
        let folder = root.join("LaunchAgents");
        let program = "/Applications/A & <B>.app/Contents/MacOS/dachstown";
        assert!(!os::written(&folder, program));
        os::write(&folder, program, true).unwrap();
        assert!(os::written(&folder, program));
        assert!(!os::written(&folder, "/Applications/C.app"));
        let valid = std::process::Command::new("plutil")
            .args(["-extract", "ProgramArguments.0", "raw", "-o", "-"])
            .arg(os::file(&folder))
            .output()
            .unwrap();
        assert_eq!(String::from_utf8_lossy(&valid.stdout).trim_end(), program);
        os::write(&folder, program, false).unwrap();
        os::write(&folder, program, false).unwrap();
        assert!(!os::written(&folder, program));
        let _ = std::fs::remove_dir_all(root);
    }
}
