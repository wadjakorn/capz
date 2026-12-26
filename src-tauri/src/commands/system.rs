use serde::Serialize;

/// Coarse platform facts attached to anonymous feedback reports.
/// Mirrored by `PlatformInfo` in `src/lib/feedback.ts` — keep in sync by hand.
#[derive(Debug, Clone, Serialize)]
pub struct PlatformInfo {
    /// Same vocabulary as tauri-plugin-updater's `{{target}}`: `darwin`, `windows`, `linux`.
    pub target: &'static str,
    /// `aarch64`, `x86_64`, …
    pub arch: &'static str,
}

pub fn platform_info_value() -> PlatformInfo {
    let target = match std::env::consts::OS {
        "macos" => "darwin",
        other => other,
    };
    PlatformInfo {
        target,
        arch: std::env::consts::ARCH,
    }
}

#[tauri::command]
pub fn platform_info() -> PlatformInfo {
    platform_info_value()
}

/// Whether this process is an Intel build running under Rosetta.
#[cfg(target_os = "macos")]
fn is_translated() -> bool {
    let mut translated: libc::c_int = 0;
    let mut size = std::mem::size_of::<libc::c_int>();
    // SAFETY: the name is NUL-terminated and `size` is the size of the buffer.
    // Fails with ENOENT on Intel Macs, which have no such key: not translated.
    let rc = unsafe {
        libc::sysctlbyname(
            c"sysctl.proc_translated".as_ptr(),
            (&mut translated as *mut libc::c_int).cast(),
            &mut size,
            std::ptr::null_mut(),
            0,
        )
    };
    rc == 0 && translated == 1
}

/// Updater manifest key to install from when it isn't the running build's own.
///
/// The updater keeps the architecture it was compiled for, so an Intel build on
/// an Apple silicon Mac would stay Intel for good. macOS 28 drops Rosetta for
/// apps like capz; after that it could neither launch nor update itself. Such
/// installs take the Apple silicon build with their next update instead.
#[tauri::command]
pub fn update_target_override() -> Option<&'static str> {
    #[cfg(target_os = "macos")]
    if is_translated() {
        return Some("darwin-aarch64");
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Run both ways on an Apple silicon Mac: natively, and with
    /// `cargo test --target x86_64-apple-darwin` (under Rosetta).
    #[test]
    #[cfg(target_os = "macos")]
    fn only_a_translated_build_switches_to_apple_silicon() {
        let apple_silicon = std::process::Command::new("/usr/sbin/sysctl")
            .args(["-n", "hw.optional.arm64"])
            .output()
            .is_ok_and(|o| o.stdout.starts_with(b"1"));
        let expected = (apple_silicon && cfg!(target_arch = "x86_64")).then_some("darwin-aarch64");
        assert_eq!(update_target_override(), expected);
    }

    #[test]
    fn target_uses_updater_vocabulary() {
        let info = platform_info_value();
        assert_ne!(info.target, "macos");
        assert!(["darwin", "windows", "linux"].contains(&info.target));
        assert!(!info.arch.is_empty());
    }
}
