use napi_derive::napi;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Instant;

use windows::core::{PCWSTR, PWSTR};
use windows::Win32::Foundation::{
    CloseHandle, BOOL, FILETIME, HANDLE, INVALID_HANDLE_VALUE, WAIT_OBJECT_0,
};
use windows::Win32::Security::SECURITY_ATTRIBUTES;
use windows::Win32::Storage::FileSystem::{
    CreateFileW, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, FILE_GENERIC_READ, FILE_GENERIC_WRITE,
    FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
};
use windows::Win32::System::Diagnostics::Debug::{
    SetErrorMode, SEM_FAILCRITICALERRORS, SEM_NOGPFAULTERRORBOX,
};
use windows::Win32::System::IO::{CreateIoCompletionPort, GetQueuedCompletionStatus};
use windows::Win32::System::JobObjects::{
    AssignProcessToJobObject, CreateJobObjectW, JobObjectAssociateCompletionPortInformation,
    JobObjectExtendedLimitInformation, QueryInformationJobObject, SetInformationJobObject,
    TerminateJobObject, JOBOBJECT_ASSOCIATE_COMPLETION_PORT,
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION, JOB_OBJECT_LIMIT_ACTIVE_PROCESS,
    JOB_OBJECT_LIMIT_AFFINITY, JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION,
    JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE, JOB_OBJECT_LIMIT_PROCESS_MEMORY,
    JOB_OBJECT_LIMIT_PROCESS_TIME,
};
use windows::Win32::System::Threading::{
    CreateProcessW, GetExitCodeProcess, GetProcessTimes, ResumeThread, WaitForSingleObject,
    CREATE_NO_WINDOW, CREATE_SUSPENDED, PROCESS_INFORMATION, STARTF_USESTDHANDLES, STARTUPINFOW,
};

use crate::diff::compare_files_or_strings;

pub const JOB_OBJECT_MSG_END_OF_PROCESS_TIME: u32 = 2;
pub const JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO: u32 = 4;
pub const JOB_OBJECT_MSG_PROCESS_MEMORY_LIMIT: u32 = 9;

#[napi(object)]
#[derive(Clone, Debug)]
pub struct RunOptions {
    pub executable_path: String,
    pub working_dir: String,
    pub input_data: Option<String>,
    pub input_file_path: Option<String>,
    pub expected_output_path: Option<String>,
    pub expected_output: Option<String>,
    pub time_limit_ms: u32,
    pub memory_limit_mb: u32,
    pub problem_code: Option<String>,
    pub require_freopen: Option<bool>,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct JudgeResult {
    pub verdict: String, // "AC" | "WA" | "TLE" | "MLE" | "RE"
    pub cpu_time_ms: u32,
    pub wall_time_ms: u32,
    pub memory_kb: u32,
    pub exit_code: i32,
    pub stderr: String,
    pub output_preview: Option<String>,
}

fn to_wide_chars(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn run_testcase_sync(options: RunOptions, core_id: usize) -> JudgeResult {
    let working_dir_path = PathBuf::from(&options.working_dir);
    let _ = fs::create_dir_all(&working_dir_path);

    // Disable Windows crash dialogs
    unsafe {
        SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX);
    }

    // 1. Prepare input file and freopen candidate files
    let input_path = working_dir_path.join("stdin.txt");
    let input_content = if let Some(ref data) = options.input_data {
        data.clone()
    } else if let Some(ref fpath) = options.input_file_path {
        fs::read_to_string(fpath).unwrap_or_default()
    } else {
        String::new()
    };
    let _ = fs::write(&input_path, &input_content);

    // freopen candidate names (.inp / .INP)
    let mut candidate_names: Vec<String> = vec![String::from("")];
    if let Some(ref pcode) = options.problem_code {
        let code = pcode.trim();
        if !code.is_empty() {
            candidate_names.push(code.to_string());
            candidate_names.push(code.to_lowercase());
            candidate_names.push(code.to_uppercase());
        }
    }
    // Also discover candidate names from solution.cpp if available
    let src_path = working_dir_path.join("solution.cpp");
    if src_path.exists() {
        if let Ok(src_content) = fs::read_to_string(&src_path) {
            for line in src_content.lines() {
                if let Some(idx) = line.find("freopen") {
                    let sub = &line[idx..];
                    if let Some(q1) = sub.find('"') {
                        if let Some(q2) = sub[q1 + 1..].find('"') {
                            let fname = &sub[q1 + 1..q1 + 1 + q2];
                            if let Some(dot_idx) = fname.rfind('.') {
                                let base = &fname[..dot_idx];
                                candidate_names.push(base.to_string());
                                candidate_names.push(base.to_lowercase());
                                candidate_names.push(base.to_uppercase());
                            }
                        }
                    }
                }
            }
        }
    }

    // Write all possible .inp variants so freopen will always find the file
    for name in &candidate_names {
        if name.is_empty() {
            let _ = fs::write(working_dir_path.join(".inp"), &input_content);
            let _ = fs::write(working_dir_path.join(".INP"), &input_content);
        } else {
            let _ = fs::write(working_dir_path.join(format!("{}.inp", name)), &input_content);
            let _ = fs::write(working_dir_path.join(format!("{}.INP", name)), &input_content);
        }
    }

    // Clean up any stale .out files in working directory before execution
    if let Ok(entries) = fs::read_dir(&working_dir_path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if let Some(ext) = p.extension() {
                if ext.eq_ignore_ascii_case("out") {
                    let _ = fs::remove_file(p);
                }
            }
        }
    }

    let stdout_path = working_dir_path.join("stdout.txt");
    let stderr_path = working_dir_path.join("stderr.txt");
    let _ = fs::remove_file(&stdout_path);
    let _ = fs::remove_file(&stderr_path);

    // 2. Open Win32 handles for stdin, stdout, stderr with inheritance
    let mut sa = SECURITY_ATTRIBUTES {
        nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: std::ptr::null_mut(),
        bInheritHandle: BOOL(1),
    };

    let input_path_wide = to_wide_chars(&input_path.to_string_lossy());
    let h_stdin = unsafe {
        CreateFileW(
            PCWSTR(input_path_wide.as_ptr()),
            FILE_GENERIC_READ.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            Some(&mut sa),
            OPEN_EXISTING,
            FILE_ATTRIBUTE_NORMAL,
            HANDLE::default(),
        )
    };
    let h_stdin = match h_stdin {
        Ok(h) if h != INVALID_HANDLE_VALUE => h,
        _ => {
            return JudgeResult {
                verdict: "RE".to_string(),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: "Không thể mở tệp stdin cho tiến trình con".to_string(),
                output_preview: None,
            };
        }
    };

    let stdout_path_wide = to_wide_chars(&stdout_path.to_string_lossy());
    let h_stdout = unsafe {
        CreateFileW(
            PCWSTR(stdout_path_wide.as_ptr()),
            FILE_GENERIC_WRITE.0 | FILE_GENERIC_READ.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            Some(&mut sa),
            CREATE_ALWAYS,
            FILE_ATTRIBUTE_NORMAL,
            HANDLE::default(),
        )
    };
    let h_stdout = match h_stdout {
        Ok(h) if h != INVALID_HANDLE_VALUE => h,
        _ => {
            unsafe { let _ = CloseHandle(h_stdin); }
            return JudgeResult {
                verdict: "RE".to_string(),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: "Không thể tạo tệp stdout cho tiến trình con".to_string(),
                output_preview: None,
            };
        }
    };

    let stderr_path_wide = to_wide_chars(&stderr_path.to_string_lossy());
    let h_stderr = unsafe {
        CreateFileW(
            PCWSTR(stderr_path_wide.as_ptr()),
            FILE_GENERIC_WRITE.0 | FILE_GENERIC_READ.0,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            Some(&mut sa),
            CREATE_ALWAYS,
            FILE_ATTRIBUTE_NORMAL,
            HANDLE::default(),
        )
    };
    let h_stderr = match h_stderr {
        Ok(h) if h != INVALID_HANDLE_VALUE => h,
        _ => {
            unsafe {
                let _ = CloseHandle(h_stdin);
                let _ = CloseHandle(h_stdout);
            }
            return JudgeResult {
                verdict: "RE".to_string(),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: "Không thể tạo tệp stderr cho tiến trình con".to_string(),
                output_preview: None,
            };
        }
    };

    // 3. Create Windows Job Object and setup limits
    let job_handle = match unsafe { CreateJobObjectW(None, None) } {
        Ok(h) => h,
        Err(e) => {
            unsafe {
                let _ = CloseHandle(h_stdin);
                let _ = CloseHandle(h_stdout);
                let _ = CloseHandle(h_stderr);
            }
            return JudgeResult {
                verdict: "RE".to_string(),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: format!("Lỗi tạo Windows Job Object: {}", e),
                output_preview: None,
            };
        }
    };

    let memory_limit_bytes = (options.memory_limit_mb as usize) * 1024 * 1024;
    let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_PROCESS_MEMORY
        | JOB_OBJECT_LIMIT_ACTIVE_PROCESS
        | JOB_OBJECT_LIMIT_AFFINITY
        | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION
        | JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        | JOB_OBJECT_LIMIT_PROCESS_TIME;
    limits.BasicLimitInformation.ActiveProcessLimit = 1;
    limits.BasicLimitInformation.Affinity = 1usize << core_id; // Pin to assigned core in pool
    limits.BasicLimitInformation.PerProcessUserTimeLimit = (options.time_limit_ms as i64) * 10_000; // 100ns units
    limits.ProcessMemoryLimit = memory_limit_bytes;

    let set_job_ok = unsafe {
        SetInformationJobObject(
            job_handle,
            JobObjectExtendedLimitInformation,
            &limits as *const _ as *const _,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        )
    };
    if let Err(e) = set_job_ok {
        unsafe {
            let _ = CloseHandle(h_stdin);
            let _ = CloseHandle(h_stdout);
            let _ = CloseHandle(h_stderr);
            let _ = CloseHandle(job_handle);
        }
        return JudgeResult {
            verdict: "RE".to_string(),
            cpu_time_ms: 0,
            wall_time_ms: 0,
            memory_kb: 0,
            exit_code: -1,
            stderr: format!("Lỗi cấu hình Job Object limits: {}", e),
            output_preview: None,
        };
    }

    // 4. Create IOCP for kernel-level MLE detection
    let iocp = unsafe { CreateIoCompletionPort(INVALID_HANDLE_VALUE, None, 0, 1) };
    if let Ok(iocp_handle) = iocp {
        let port_info = JOBOBJECT_ASSOCIATE_COMPLETION_PORT {
            CompletionKey: job_handle.0 as _,
            CompletionPort: iocp_handle,
        };
        let _ = unsafe {
            SetInformationJobObject(
                job_handle,
                JobObjectAssociateCompletionPortInformation,
                &port_info as *const _ as *const _,
                std::mem::size_of::<JOBOBJECT_ASSOCIATE_COMPLETION_PORT>() as u32,
            )
        };
    }

    // 5. Create suspended process
    let mut si = STARTUPINFOW::default();
    si.cb = std::mem::size_of::<STARTUPINFOW>() as u32;
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = h_stdin;
    si.hStdOutput = h_stdout;
    si.hStdError = h_stderr;

    let mut pi = PROCESS_INFORMATION::default();
    let mut cmd_line_wide = to_wide_chars(&format!("\"{}\"", options.executable_path));
    let dir_wide = to_wide_chars(&options.working_dir);

    let create_res = unsafe {
        CreateProcessW(
            None,
            PWSTR(cmd_line_wide.as_mut_ptr()),
            None,
            None,
            true, // Inherit file handles
            CREATE_SUSPENDED | CREATE_NO_WINDOW,
            None,
            PCWSTR(dir_wide.as_ptr()),
            &si,
            &mut pi,
        )
    };

    // Close parent's duplicate handles immediately
    unsafe {
        let _ = CloseHandle(h_stdin);
        let _ = CloseHandle(h_stdout);
        let _ = CloseHandle(h_stderr);
    }

    if let Err(e) = create_res {
        unsafe {
            let _ = CloseHandle(job_handle);
            if let Ok(iocp_h) = iocp {
                let _ = CloseHandle(iocp_h);
            }
        }
        return JudgeResult {
            verdict: "RE".to_string(),
            cpu_time_ms: 0,
            wall_time_ms: 0,
            memory_kb: 0,
            exit_code: -1,
            stderr: format!("Không thể khởi tạo tiến trình solution: {}", e),
            output_preview: None,
        };
    }

    // Assign to Job and resume execution
    unsafe {
        let _ = AssignProcessToJobObject(job_handle, pi.hProcess);
        ResumeThread(pi.hThread);
    }

    // 6. Dual Timer Execution Loop
    let start_wall = Instant::now();
    let hard_timeout = std::time::Duration::from_millis((options.time_limit_ms as u64) * 2 + 1000);
    let mut is_tle = false;
    let mut is_mle = false;

    loop {
        // A. Sleep in Kernel waiting for IOCP notifications (MLE / TLE / Exit)
        if let Ok(iocp_handle) = iocp {
            let mut message_id = 0u32;
            let mut completion_key = 0usize;
            let mut overlapped = std::ptr::null_mut();
            let iocp_status = unsafe {
                GetQueuedCompletionStatus(
                    iocp_handle,
                    &mut message_id,
                    &mut completion_key,
                    &mut overlapped,
                    20, // Chu kỳ 20ms: ngủ hoàn toàn trong kernel, nhảy ra ngay khi có event
                )
            };
            if iocp_status.is_ok() {
                if message_id == JOB_OBJECT_MSG_PROCESS_MEMORY_LIMIT {
                    is_mle = true;
                    unsafe { let _ = TerminateJobObject(job_handle, 3); }
                    break;
                } else if message_id == JOB_OBJECT_MSG_END_OF_PROCESS_TIME {
                    is_tle = true;
                    unsafe { let _ = TerminateJobObject(job_handle, 2); }
                    break;
                } else if message_id == JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO {
                    // Tiến trình đã kết thúc hoàn toàn
                    break;
                }
            }
        } else {
            std::thread::sleep(std::time::Duration::from_millis(15));
        }

        // B. Check wall clock hard timeout (Chống treo I/O hoặc Sleep vô hạn)
        if start_wall.elapsed() >= hard_timeout {
            is_tle = true;
            unsafe { let _ = TerminateJobObject(job_handle, 2); }
            break;
        }

        // C. Check CPU time via GetProcessTimes (Kiểm tra kép độ chính xác microsecond)
        let mut creation = FILETIME::default();
        let mut exit_time = FILETIME::default();
        let mut kernel = FILETIME::default();
        let mut user = FILETIME::default();
        if unsafe { GetProcessTimes(pi.hProcess, &mut creation, &mut exit_time, &mut kernel, &mut user) }.is_ok() {
            let kernel_ft = ((kernel.dwHighDateTime as u64) << 32) | (kernel.dwLowDateTime as u64);
            let user_ft = ((user.dwHighDateTime as u64) << 32) | (user.dwLowDateTime as u64);
            let cpu_time_ms = ((kernel_ft + user_ft) / 10_000) as u32;
            if cpu_time_ms > options.time_limit_ms {
                is_tle = true;
                unsafe { let _ = TerminateJobObject(job_handle, 2); }
                break;
            }
        }

        // D. Check if process terminated (Non-blocking 0ms check vì đã sleep ở IOCP)
        let wait_code = unsafe { WaitForSingleObject(pi.hProcess, 0) };
        if wait_code == WAIT_OBJECT_0 {
            break;
        }
    }

    let wall_time_ms = start_wall.elapsed().as_millis() as u32;

    if is_tle || is_mle {
        unsafe {
            let _ = WaitForSingleObject(pi.hProcess, 500);
        }
    }

    // 7. Measure Final CPU Time and Peak Memory
    let mut creation = FILETIME::default();
    let mut exit_time = FILETIME::default();
    let mut kernel = FILETIME::default();
    let mut user = FILETIME::default();
    let mut final_cpu_ms = 0u32;
    if unsafe { GetProcessTimes(pi.hProcess, &mut creation, &mut exit_time, &mut kernel, &mut user) }.is_ok() {
        let kernel_ft = ((kernel.dwHighDateTime as u64) << 32) | (kernel.dwLowDateTime as u64);
        let user_ft = ((user.dwHighDateTime as u64) << 32) | (user.dwLowDateTime as u64);
        final_cpu_ms = ((kernel_ft + user_ft) / 10_000) as u32;
    }

    let mut ext_info = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    let mut ret_len = 0u32;
    let _ = unsafe {
        QueryInformationJobObject(
            job_handle,
            JobObjectExtendedLimitInformation,
            &mut ext_info as *mut _ as *mut _,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
            Some(&mut ret_len),
        )
    };
    let peak_memory_bytes = ext_info.PeakProcessMemoryUsed;
    let memory_kb = (peak_memory_bytes / 1024) as u32;

    if peak_memory_bytes >= memory_limit_bytes {
        is_mle = true;
    }

    let mut exit_code: u32 = 0;
    unsafe {
        let _ = GetExitCodeProcess(pi.hProcess, &mut exit_code);
        let _ = CloseHandle(pi.hThread);
        let _ = CloseHandle(pi.hProcess);
        let _ = CloseHandle(job_handle);
        if let Ok(iocp_h) = iocp {
            let _ = CloseHandle(iocp_h);
        }
    }

    // 8. Locate output file (.out from freopen or stdout.txt)
    let mut actual_out_path = stdout_path.clone();
    let mut found_freopen_out = false;

    if let Ok(entries) = fs::read_dir(&working_dir_path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if let Some(ext) = p.extension() {
                if ext.eq_ignore_ascii_case("out") && p != stdout_path {
                    if let Ok(meta) = fs::metadata(&p) {
                        if meta.is_file() {
                            actual_out_path = p;
                            found_freopen_out = true;
                            break;
                        }
                    }
                }
            }
        }
    }

    let stderr_content = fs::read_to_string(&stderr_path).unwrap_or_default();
    let mut preview_buf = vec![0u8; 64 * 1024];
    let output_preview = if actual_out_path.exists() {
        if let Ok(mut f) = File::open(&actual_out_path) {
            let n = f.read(&mut preview_buf).unwrap_or(0);
            preview_buf.truncate(n);
            Some(String::from_utf8_lossy(&preview_buf).to_string())
        } else {
            None
        }
    } else {
        None
    };

    // 9. Determine Final Verdict
    let is_bad_alloc = stderr_content.contains("std::bad_alloc");
    let verdict = if is_mle || is_bad_alloc || peak_memory_bytes >= memory_limit_bytes {
        "MLE".to_string()
    } else if is_tle || final_cpu_ms > options.time_limit_ms {
        "TLE".to_string()
    } else if exit_code != 0 {
        "RE".to_string()
    } else if options.require_freopen.unwrap_or(false) && !found_freopen_out {
        "WA".to_string()
    } else {
        // Compare with expected output
        let exp_path = options.expected_output_path.as_deref().map(Path::new);
        let exp_str = options.expected_output.as_deref();

        match compare_files_or_strings(&actual_out_path, exp_path, exp_str) {
            Ok(true) => "AC".to_string(),
            Ok(false) => "WA".to_string(),
            Err(_) => "AC".to_string(), // If no expected output, count as AC / OK
        }
    };

    JudgeResult {
        verdict,
        cpu_time_ms: final_cpu_ms,
        wall_time_ms,
        memory_kb,
        exit_code: exit_code as i32,
        stderr: stderr_content,
        output_preview,
    }
}
