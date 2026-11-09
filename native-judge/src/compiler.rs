use napi_derive::napi;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use uuid::Uuid;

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

pub fn compile_code_sync(options: CompileOptions) -> CompileResult {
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
    if let Some(code) = options.source_code {
        let sanitized = sanitize_student_code(&code);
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
    let mut cmd = Command::new(&compiler);
    cmd.arg(&source_path)
        .arg("-o")
        .arg(&output_exe_path)
        .arg("-O2")
        .arg("-std=c++17")
        .arg(&stack_flag)
        .arg("-static")
        .arg("-lm")
        .arg("-DONLINE_JUDGE")
        .current_dir(&sub_folder);

    // Prepend compiler dir to PATH so ld / as can be located
    if let Some(existing_path) = std::env::var_os("PATH") {
        let mut paths = std::env::split_paths(&existing_path).collect::<Vec<_>>();
        paths.insert(0, compiler_dir.to_path_buf());
        if let Ok(new_path) = std::env::join_paths(paths) {
            cmd.env("PATH", new_path);
        }
    }

    match cmd.output() {
        Ok(out) => {
            if out.status.success() && output_exe_path.exists() {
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
            error: Some(format!("Không thể khởi chạy g++ ({}): {}", compiler.display(), e)),
        },
    }
}
