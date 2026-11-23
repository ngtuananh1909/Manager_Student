use napi_derive::napi;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::Instant;
use uuid::Uuid;

use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::Threading::{
    OpenProcess, SetProcessAffinityMask, PROCESS_SET_INFORMATION,
};

const PCH_BUILD_FLAGS_SIG: &str = "-O2 -std=c++17 -DONLINE_JUDGE";
static PCH_BUILD_LOCK: OnceLock<Mutex<()>> = OnceLock::new();
static PCH_CACHE_MAP: OnceLock<Mutex<HashMap<String, PathBuf>>> = OnceLock::new();

#[napi(object)]
#[derive(Clone, Debug)]
pub struct PchWarmupResult {
    pub ready: bool,
    pub pch_dir: Option<String>,
    pub gch_path: Option<String>,
    pub cached: bool,
    pub elapsed_ms: u32,
    pub error: Option<String>,
}

fn fnv1a_hex(input: &str) -> String {
    let mut hash: u64 = 0xcbf29ce484222325;
    for byte in input.as_bytes() {
        hash ^= *byte as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    format!("{:016x}", hash)
}

fn prepend_compiler_dir_to_path(cmd: &mut Command, compiler_dir: &Path) {
    if compiler_dir.as_os_str().is_empty() {
        return;
    }
    if let Some(existing_path) = std::env::var_os("PATH") {
        let mut paths = std::env::split_paths(&existing_path).collect::<Vec<_>>();
        paths.insert(0, compiler_dir.to_path_buf());
        if let Ok(new_path) = std::env::join_paths(paths) {
            cmd.env("PATH", new_path);
        }
    }
}

fn apply_no_window_flag(cmd: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

fn query_compiler_version(compiler: &Path) -> String {
    let compiler_dir = compiler.parent().unwrap_or_else(|| Path::new(""));
    let mut cmd = Command::new(compiler);
    cmd.arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    apply_no_window_flag(&mut cmd);
    prepend_compiler_dir_to_path(&mut cmd, compiler_dir);

    if let Ok(out) = cmd.output() {
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout);
            if let Some(first_line) = text.lines().next() {
                return first_line.trim().to_string();
            }
        }
    }
    "unknown".to_string()
}

fn is_valid_gch(path: &Path) -> bool {
    fs::metadata(path)
        .map(|m| m.is_file() && m.len() > 1024)
        .unwrap_or(false)
}

pub fn warmup_pch_sync(compiler_path: Option<&str>) -> PchWarmupResult {
    let started = Instant::now();
    let compiler = locate_gpp(compiler_path);
    let compiler_key = compiler.to_string_lossy().to_string();

    // Fast path: already verified in this process
    {
        let cache = PCH_CACHE_MAP.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(guard) = cache.lock() {
            if let Some(pch_root) = guard.get(&compiler_key) {
                let gch_path = pch_root.join("bits").join("stdc++.h.gch");
                if is_valid_gch(&gch_path) {
                    return PchWarmupResult {
                        ready: true,
                        pch_dir: Some(pch_root.to_string_lossy().to_string()),
                        gch_path: Some(gch_path.to_string_lossy().to_string()),
                        cached: true,
                        elapsed_ms: started.elapsed().as_millis() as u32,
                        error: None,
                    };
                }
            }
        }
    }

    let version_sig = query_compiler_version(&compiler);
    let hash_key = fnv1a_hex(&format!("{}|{}|{}", compiler_key, version_sig, PCH_BUILD_FLAGS_SIG));
    let pch_root = std::env::temp_dir().join("chaucaojudge_pch").join(&hash_key);
    let bits_dir = pch_root.join("bits");
    let gch_path = bits_dir.join("stdc++.h.gch");

    // Fast path: already built on disk from a previous run
    if is_valid_gch(&gch_path) {
        let cache = PCH_CACHE_MAP.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(mut guard) = cache.lock() {
            guard.insert(compiler_key, pch_root.clone());
        }
        return PchWarmupResult {
            ready: true,
            pch_dir: Some(pch_root.to_string_lossy().to_string()),
            gch_path: Some(gch_path.to_string_lossy().to_string()),
            cached: true,
            elapsed_ms: started.elapsed().as_millis() as u32,
            error: None,
        };
    }

    // Serialized race-safe PCH build
    let build_lock = PCH_BUILD_LOCK.get_or_init(|| Mutex::new(()));
    let _guard = match build_lock.lock() {
        Ok(g) => g,
        Err(poisoned) => poisoned.into_inner(),
    };

    // Double-check after acquiring lock
    if is_valid_gch(&gch_path) {
        let cache = PCH_CACHE_MAP.get_or_init(|| Mutex::new(HashMap::new()));
        if let Ok(mut guard) = cache.lock() {
            guard.insert(compiler_key, pch_root.clone());
        }
        return PchWarmupResult {
            ready: true,
            pch_dir: Some(pch_root.to_string_lossy().to_string()),
            gch_path: Some(gch_path.to_string_lossy().to_string()),
            cached: true,
            elapsed_ms: started.elapsed().as_millis() as u32,
            error: None,
        };
    }

    if let Err(e) = fs::create_dir_all(&bits_dir) {
        return PchWarmupResult {
            ready: false,
            pch_dir: None,
            gch_path: None,
            cached: false,
            elapsed_ms: started.elapsed().as_millis() as u32,
            error: Some(format!("Không thể tạo thư mục PCH: {}", e)),
        };
    }

    let tmp_id = Uuid::new_v4().to_string();
    let wrapper_hdr = pch_root.join(format!("build_pch_{}.hpp", tmp_id));
    let tmp_gch = bits_dir.join(format!("stdc++.h.gch.{}.tmp", tmp_id));

    if let Err(e) = fs::write(&wrapper_hdr, "#include <bits/stdc++.h>\n") {
        return PchWarmupResult {
            ready: false,
            pch_dir: None,
            gch_path: None,
            cached: false,
            elapsed_ms: started.elapsed().as_millis() as u32,
            error: Some(format!("Không thể tạo header PCH tạm: {}", e)),
        };
    }

    let compiler_dir = compiler.parent().unwrap_or_else(|| Path::new(""));
    let mut cmd = Command::new(&compiler);
    // STRICT PORTABILITY: exact same -O2 -std=c++17 -DONLINE_JUDGE flags (no host-CPU-specific flags)
    cmd.arg("-x")
        .arg("c++-header")
        .arg(&wrapper_hdr)
        .arg("-o")
        .arg(&tmp_gch)
        .arg("-O2")
        .arg("-std=c++17")
        .arg("-DONLINE_JUDGE")
        .current_dir(&pch_root)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    apply_no_window_flag(&mut cmd);
    prepend_compiler_dir_to_path(&mut cmd, compiler_dir);

    let result = cmd.output();
    let _ = fs::remove_file(&wrapper_hdr);

    match result {
        Ok(out) if out.status.success() && is_valid_gch(&tmp_gch) => {
            if let Err(_) = fs::rename(&tmp_gch, &gch_path) {
                if !is_valid_gch(&gch_path) {
                    let _ = fs::copy(&tmp_gch, &gch_path);
                }
                let _ = fs::remove_file(&tmp_gch);
            }
            if is_valid_gch(&gch_path) {
                let cache = PCH_CACHE_MAP.get_or_init(|| Mutex::new(HashMap::new()));
                if let Ok(mut guard) = cache.lock() {
                    guard.insert(compiler_key, pch_root.clone());
                }
                PchWarmupResult {
                    ready: true,
                    pch_dir: Some(pch_root.to_string_lossy().to_string()),
                    gch_path: Some(gch_path.to_string_lossy().to_string()),
                    cached: false,
                    elapsed_ms: started.elapsed().as_millis() as u32,
                    error: None,
                }
            } else {
                PchWarmupResult {
                    ready: false,
                    pch_dir: None,
                    gch_path: None,
                    cached: false,
                    elapsed_ms: started.elapsed().as_millis() as u32,
                    error: Some("Không thể hoàn tất atomic rename PCH".to_string()),
                }
            }
        }
        Ok(out) => {
            let _ = fs::remove_file(&tmp_gch);
            let err_text = String::from_utf8_lossy(&out.stderr).trim().to_string();
            PchWarmupResult {
                ready: false,
                pch_dir: None,
                gch_path: None,
                cached: false,
                elapsed_ms: started.elapsed().as_millis() as u32,
                error: Some(if err_text.is_empty() {
                    format!("PCH build exited {:?}", out.status.code())
                } else {
                    err_text
                }),
            }
        }
        Err(e) => {
            let _ = fs::remove_file(&tmp_gch);
            PchWarmupResult {
                ready: false,
                pch_dir: None,
                gch_path: None,
                cached: false,
                elapsed_ms: started.elapsed().as_millis() as u32,
                error: Some(format!("Không thể chạy g++ xây PCH: {}", e)),
            }
        }
    }
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct CompileOptions {
    pub source_path: Option<String>,
    pub source_code: Option<String>,
    pub output_exe_path: Option<String>,
    pub working_dir: Option<String>,
    pub memory_limit_mb: Option<u32>,
    pub compiler_path: Option<String>,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct CompileResult {
    pub success: bool,
    pub binary_path: String,
    pub sub_folder: String,
    pub error: Option<String>,
}

fn apply_pid_affinity(pid: u32, affinity_mask: usize) {
    if affinity_mask == 0 {
        return;
    }
    unsafe {
        if let Ok(h_proc) = OpenProcess(PROCESS_SET_INFORMATION, false, pid) {
            let _ = SetProcessAffinityMask(h_proc, affinity_mask);
            let _ = CloseHandle(h_proc);
        }
    }
}

pub fn locate_gpp(custom: Option<&str>) -> PathBuf {
    if let Some(c) = custom {
        let p = PathBuf::from(c);
        if p.exists() {
            return p;
        }
    }

    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    let candidates = [
        cwd.join("mingw64").join("bin").join("g++.exe"),
        cwd.join("toolchain").join("bin").join("g++.exe"),
        cwd.join("toolchain").join("w64devkit").join("bin").join("g++.exe"),
        PathBuf::from(r"C:\msys64\ucrt64\bin\g++.exe"),
        PathBuf::from(r"C:\Program Files\CodeBlocks\MinGW\bin\g++.exe"),
        PathBuf::from(r"C:\MinGW\bin\g++.exe"),
        PathBuf::from(r"C:\w64devkit\bin\g++.exe"),
    ];

    for candidate in candidates {
        if candidate.exists() {
            return candidate;
        }
    }

    // Try finding via `where.exe g++`
    if let Ok(out) = Command::new("where.exe").arg("g++").output() {
        if out.status.success() {
            let text = String::from_utf8_lossy(&out.stdout);
            for line in text.lines() {
                let p = PathBuf::from(line.trim());
                if p.exists() {
                    return p;
                }
            }
        }
    }

    PathBuf::from("g++")
}

pub fn sanitize_student_code(code: &str) -> String {
    let mut modified = code.to_string();

    // 1. Conio compatibility
    if modified.contains("<conio.h>") {
        modified = modified.replace(
            "#include <conio.h>",
            "/* conio.h removed by sandbox */\n#define getch() (0)\n#define clrscr() (0)\n",
        );
        modified = modified.replace(
            "#include<conio.h>",
            "/* conio.h removed by sandbox */\n#define getch() (0)\n#define clrscr() (0)\n",
        );
    }

    // 2. system("pause") compatibility
    if modified.contains("system(\"pause\")") {
        modified = modified.replace("system(\"pause\")", "/* system(\"pause\") */");
    }
    if modified.contains("system(\"PAUSE\")") {
        modified = modified.replace("system(\"PAUSE\")", "/* system(\"PAUSE\") */");
    }

    modified
}

pub fn compile_code_sync(
    options: CompileOptions,
    compile_affinity_mask: Option<usize>,
) -> CompileResult {
    let memory_limit_mb = options.memory_limit_mb.unwrap_or(256);
    let stack_size_bytes = (memory_limit_mb as u64) * 1024 * 1024;

    let run_uuid = Uuid::new_v4().to_string();
    let temp_root = std::env::temp_dir().join("schooljudge_runner");
    let sub_folder = match options.working_dir {
        Some(dir) => PathBuf::from(dir),
        None => temp_root.join(format!("run_{}", run_uuid)),
    };

    if let Err(e) = fs::create_dir_all(&sub_folder) {
        return CompileResult {
            success: false,
            binary_path: String::new(),
            sub_folder: sub_folder.to_string_lossy().to_string(),
            error: Some(format!("Không thể tạo thư mục tạm: {}", e)),
        };
    }

    let source_path = sub_folder.join("solution.cpp");
    let output_exe_path = match options.output_exe_path {
        Some(p) => PathBuf::from(p),
        None => sub_folder.join("solution.exe"),
    };

    // Prepare source code
    let mut uses_bits_stdcpp = false;
    if let Some(code) = options.source_code {
        let sanitized = sanitize_student_code(&code);
        uses_bits_stdcpp = sanitized.contains("bits/stdc++.h");
        if let Err(e) = fs::write(&source_path, sanitized) {
            return CompileResult {
                success: false,
                binary_path: String::new(),
                sub_folder: sub_folder.to_string_lossy().to_string(),
                error: Some(format!("Không thể ghi mã nguồn: {}", e)),
            };
        }
    } else if let Some(src) = options.source_path {
        let src_p = PathBuf::from(src);
        if !src_p.exists() {
            return CompileResult {
                success: false,
                binary_path: String::new(),
                sub_folder: sub_folder.to_string_lossy().to_string(),
                error: Some(format!("Không tìm thấy tệp mã nguồn: {}", src_p.display())),
            };
        }
        if let Ok(content) = fs::read_to_string(&src_p) {
            let sanitized = sanitize_student_code(&content);
            uses_bits_stdcpp = sanitized.contains("bits/stdc++.h");
            let _ = fs::write(&source_path, sanitized);
        } else {
            let _ = fs::copy(&src_p, &source_path);
        }
    } else {
        return CompileResult {
            success: false,
            binary_path: String::new(),
            sub_folder: sub_folder.to_string_lossy().to_string(),
            error: Some("Thiếu mã nguồn để biên dịch".to_string()),
        };
    }

    let compiler = locate_gpp(options.compiler_path.as_deref());
    let compiler_dir = compiler.parent().unwrap_or_else(|| Path::new(""));
    let stack_flag = format!("-Wl,--stack,{}", stack_size_bytes);

    let pch_disabled = std::env::var("SCHOOLJUDGE_DISABLE_PCH")
        .map(|v| v == "1" || v.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    let active_pch_dir: Option<PathBuf> = if !pch_disabled && uses_bits_stdcpp {
        let warm = warmup_pch_sync(options.compiler_path.as_deref());
        if warm.ready {
            warm.pch_dir.map(PathBuf::from)
        } else {
            None
        }
    } else {
        None
    };

    let run_gpp = |pch_dir_opt: Option<&Path>| -> Result<std::process::Output, std::io::Error> {
        // STRICT PORTABILITY RULE: Standard -O2 -std=c++17 flags ONLY (NEVER use architecture-specific flags!)
        let mut cmd = Command::new(&compiler);
        if let Some(pch_dir) = pch_dir_opt {
            cmd.arg("-I").arg(pch_dir);
        }
        cmd.arg(&source_path)
            .arg("-o")
            .arg(&output_exe_path)
            .arg("-O2")
            .arg("-std=c++17")
            .arg(&stack_flag)
            .arg("-static")
            .arg("-lm")
            .arg("-DONLINE_JUDGE")
            .current_dir(&sub_folder)
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        apply_no_window_flag(&mut cmd);
        prepend_compiler_dir_to_path(&mut cmd, compiler_dir);

        let child = cmd.spawn()?;
        if let Some(mask) = compile_affinity_mask {
            apply_pid_affinity(child.id(), mask);
        }
        child.wait_with_output()
    };

    let mut compile_attempt = run_gpp(active_pch_dir.as_deref());

    // Transparent fallback if a stale/incompatible .gch caused a PCH-specific compiler error
    if let (Some(pch_dir), Ok(ref out)) = (&active_pch_dir, &compile_attempt) {
        if !out.status.success() {
            let stderr_lower = String::from_utf8_lossy(&out.stderr).to_lowercase();
            if stderr_lower.contains(".gch")
                || stderr_lower.contains("precompiled")
                || stderr_lower.contains("pch")
                || stderr_lower.contains("bits/stdc++.h")
            {
                let _ = fs::remove_file(pch_dir.join("bits").join("stdc++.h.gch"));
                compile_attempt = run_gpp(None);
            }
        }
    }

    match compile_attempt {
        Ok(out) => {
            if out.status.success() && output_exe_path.exists() {
                // Cấp quyền Read+Execute cho tiến trình sandbox Low-IL trên file nhị phân đã biên dịch
                crate::sandbox::grant_sandbox_rx_on_file(&output_exe_path);
                CompileResult {
                    success: true,
                    binary_path: output_exe_path.to_string_lossy().to_string(),
                    sub_folder: sub_folder.to_string_lossy().to_string(),
                    error: None,
                }
            } else {
                let stderr = String::from_utf8_lossy(&out.stderr).to_string();
                let err_msg = if stderr.trim().is_empty() {
                    format!("Trình biên dịch thoát với mã lỗi: {:?}", out.status.code())
                } else {
                    stderr
                };
                CompileResult {
                    success: false,
                    binary_path: String::new(),
                    sub_folder: sub_folder.to_string_lossy().to_string(),
                    error: Some(err_msg),
                }
            }
        }
        Err(e) => CompileResult {
            success: false,
            binary_path: String::new(),
            sub_folder: sub_folder.to_string_lossy().to_string(),
            error: Some(format!(
                "Không thể khởi chạy g++ ({}): {}",
                compiler.display(),
                e
            )),
        },
    }
}
