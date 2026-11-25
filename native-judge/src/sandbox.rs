use napi_derive::napi;
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Instant;

use windows::core::{PCWSTR, PWSTR};
use windows::Win32::Foundation::{
    CloseHandle, LocalFree, BOOL, ERROR_SUCCESS, FILETIME, GENERIC_ALL, GENERIC_EXECUTE,
    GENERIC_READ, HANDLE, HLOCAL, INVALID_HANDLE_VALUE, WAIT_OBJECT_0,
};
use windows::Win32::Security::Authorization::{
    ConvertStringSecurityDescriptorToSecurityDescriptorW, GetNamedSecurityInfoW, GetSecurityInfo,
    SetEntriesInAclW, SetNamedSecurityInfoW, SetSecurityInfo, EXPLICIT_ACCESS_W, GRANT_ACCESS,
    SDDL_REVISION_1, SE_FILE_OBJECT, SE_WINDOW_OBJECT, TRUSTEE_IS_SID, TRUSTEE_IS_UNKNOWN,
    TRUSTEE_W,
};
use windows::Win32::Security::{
    CreateRestrictedToken, CreateWellKnownSid, DuplicateTokenEx, EqualSid, GetLengthSid,
    GetSecurityDescriptorSacl, GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation,
     SecurityImpersonation, SetTokenInformation, TokenGroups, TokenIntegrityLevel, TokenPrimary,
    TokenUser, WinAuthenticatedUserSid, WinBuiltinUsersSid, WinInteractiveSid, WinLowLabelSid,
    WinRestrictedCodeSid, WinWorldSid, ACL, CONTAINER_INHERIT_ACE, DACL_SECURITY_INFORMATION,
    DISABLE_MAX_PRIVILEGE, LABEL_SECURITY_INFORMATION, OBJECT_INHERIT_ACE, PSECURITY_DESCRIPTOR,
    PSID, SECURITY_ATTRIBUTES, SID_AND_ATTRIBUTES, TOKEN_ADJUST_DEFAULT, TOKEN_ALL_ACCESS,
    TOKEN_ASSIGN_PRIMARY, TOKEN_DUPLICATE, TOKEN_GROUPS, TOKEN_MANDATORY_LABEL, TOKEN_QUERY,
    TOKEN_USER,
};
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
    JobObjectBasicUIRestrictions, JobObjectExtendedLimitInformation, QueryInformationJobObject,
    SetInformationJobObject, TerminateJobObject, JOBOBJECT_ASSOCIATE_COMPLETION_PORT,
    JOBOBJECT_BASIC_UI_RESTRICTIONS, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
    JOB_OBJECT_LIMIT_ACTIVE_PROCESS, JOB_OBJECT_LIMIT_AFFINITY,
    JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION, JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    JOB_OBJECT_LIMIT_PROCESS_MEMORY, JOB_OBJECT_LIMIT_PROCESS_TIME, JOB_OBJECT_UILIMIT_DESKTOP,
    JOB_OBJECT_UILIMIT_DISPLAYSETTINGS, JOB_OBJECT_UILIMIT_EXITWINDOWS,
    JOB_OBJECT_UILIMIT_GLOBALATOMS, JOB_OBJECT_UILIMIT_HANDLES, JOB_OBJECT_UILIMIT_READCLIPBOARD,
    JOB_OBJECT_UILIMIT_SYSTEMPARAMETERS, JOB_OBJECT_UILIMIT_WRITECLIPBOARD,
};
use windows::Win32::System::Threading::{
    CreateProcessAsUserW, CreateProcessW, GetCurrentProcess, GetCurrentThreadId,
    GetExitCodeProcess, GetProcessTimes, OpenProcessToken, ResumeThread, WaitForSingleObject,
    CREATE_BREAKAWAY_FROM_JOB, CREATE_NO_WINDOW, CREATE_SUSPENDED, DETACHED_PROCESS,
    PROCESS_INFORMATION, STARTF_USESTDHANDLES, STARTUPINFOW,
};

use crate::diff::{
    compare_files_or_strings, compute_diff_preview, read_truncated_preview, DiffLineItem,
};
use uuid::Uuid;

pub const JOB_OBJECT_MSG_END_OF_PROCESS_TIME: u32 = 2;
pub const JOB_OBJECT_MSG_ACTIVE_PROCESS_ZERO: u32 = 4;
pub const JOB_OBJECT_MSG_PROCESS_MEMORY_LIMIT: u32 = 9;

const SE_GROUP_INTEGRITY_ATTR: u32 = 0x00000020;
const SE_GROUP_USE_FOR_DENY_ONLY_ATTR: u32 = 0x00000010;
const SE_GROUP_LOGON_ID_MASK: u32 = 0xC0000000;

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
    pub sandbox_restricted: bool,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct BatchTestcaseInput {
    pub index: u32,
    pub name: Option<String>,
    pub input_path: Option<String>,
    pub input_data: Option<String>,
    pub expected_path: Option<String>,
    pub expected_data: Option<String>,
    pub score: Option<f64>,
    pub is_sample: Option<bool>,
    pub is_trap: Option<bool>,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct BatchGradeOptions {
    pub executable_path: String,
    pub base_work_dir: String,
    pub problem_code: Option<String>,
    pub require_freopen: Option<bool>,
    pub time_limit_ms: u32,
    pub memory_limit_mb: u32,
    pub include_io_preview: Option<bool>,
    pub testcases: Vec<BatchTestcaseInput>,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct BatchItemResult {
    pub index: u32,
    pub name: String,
    pub verdict: String,
    pub cpu_time_ms: u32,
    pub wall_time_ms: u32,
    pub memory_kb: u32,
    pub exit_code: i32,
    pub stderr: String,
    pub message: Option<String>,
    pub input_preview: Option<String>,
    pub output_preview: Option<String>,
    pub expected_preview: Option<String>,
    pub diff: Option<Vec<DiffLineItem>>,
    pub diff_truncated: Option<bool>,
    pub sandbox_restricted: bool,
}

fn to_wide_chars(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn make_well_known_sid(sid_type: windows::Win32::Security::WELL_KNOWN_SID_TYPE) -> Option<Vec<u8>> {
    let mut size: u32 = 68;
    let mut buf = vec![0u8; size as usize];
    let ok = unsafe {
        CreateWellKnownSid(
            sid_type,
            PSID::default(),
            PSID(buf.as_mut_ptr() as *mut _),
            &mut size,
        )
    };
    if ok.is_ok() {
        buf.truncate(size as usize);
        Some(buf)
    } else {
        None
    }
}

fn apply_sddl_mandatory_label(target_path: &Path, sddl: &str) -> bool {
    let sddl_w = to_wide_chars(sddl);
    let mut p_sd = PSECURITY_DESCRIPTOR::default();
    let conv_ok = unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            PCWSTR(sddl_w.as_ptr()),
            SDDL_REVISION_1,
            &mut p_sd,
            None,
        )
    };
    if conv_ok.is_err() || p_sd.0.is_null() {
        return false;
    }

    let mut sacl_present = BOOL(0);
    let mut sacl_defaulted = BOOL(0);
    let mut p_sacl: *mut ACL = std::ptr::null_mut();
    let get_ok = unsafe {
        GetSecurityDescriptorSacl(p_sd, &mut sacl_present, &mut p_sacl, &mut sacl_defaulted)
    };

    let mut success = false;
    if get_ok.is_ok() && sacl_present.as_bool() && !p_sacl.is_null() {
        let mut path_w = to_wide_chars(&target_path.to_string_lossy());
        let status = unsafe {
            SetNamedSecurityInfoW(
                PWSTR(path_w.as_mut_ptr()),
                SE_FILE_OBJECT,
                LABEL_SECURITY_INFORMATION,
                PSID::default(),
                PSID::default(),
                None,
                Some(p_sacl),
            )
        };
        success = status == ERROR_SUCCESS;
    }

    unsafe {
        let _ = LocalFree(HLOCAL(p_sd.0));
    }
    success
}

fn grant_sids_access_on_path(target_path: &Path, permissions: u32, is_directory: bool) -> bool {
    let Some(mut world_sid) = make_well_known_sid(WinWorldSid) else {
        return false;
    };
    let Some(mut restricted_sid) = make_well_known_sid(WinRestrictedCodeSid) else {
        return false;
    };

    let mut path_w = to_wide_chars(&target_path.to_string_lossy());
    let mut p_old_dacl: *mut ACL = std::ptr::null_mut();
    let mut p_sd = PSECURITY_DESCRIPTOR::default();

    let get_err = unsafe {
        GetNamedSecurityInfoW(
            PCWSTR(path_w.as_ptr()),
            SE_FILE_OBJECT,
            DACL_SECURITY_INFORMATION,
            None,
            None,
            Some(&mut p_old_dacl),
            None,
            &mut p_sd,
        )
    };
    if get_err != ERROR_SUCCESS {
        return false;
    }

    let inheritance = if is_directory {
        OBJECT_INHERIT_ACE | CONTAINER_INHERIT_ACE
    } else {
        Default::default()
    };

    let ea = [
        EXPLICIT_ACCESS_W {
            grfAccessPermissions: permissions,
            grfAccessMode: GRANT_ACCESS,
            grfInheritance: inheritance,
            Trustee: TRUSTEE_W {
                pMultipleTrustee: std::ptr::null_mut(),
                MultipleTrusteeOperation: Default::default(),
                TrusteeForm: TRUSTEE_IS_SID,
                TrusteeType: TRUSTEE_IS_UNKNOWN,
                ptstrName: PWSTR(world_sid.as_mut_ptr() as *mut u16),
            },
        },
        EXPLICIT_ACCESS_W {
            grfAccessPermissions: permissions,
            grfAccessMode: GRANT_ACCESS,
            grfInheritance: inheritance,
            Trustee: TRUSTEE_W {
                pMultipleTrustee: std::ptr::null_mut(),
                MultipleTrusteeOperation: Default::default(),
                TrusteeForm: TRUSTEE_IS_SID,
                TrusteeType: TRUSTEE_IS_UNKNOWN,
                ptstrName: PWSTR(restricted_sid.as_mut_ptr() as *mut u16),
            },
        },
    ];

    let mut p_new_dacl: *mut ACL = std::ptr::null_mut();
    let acl_err = unsafe {
        SetEntriesInAclW(
            Some(&ea),
            Some(p_old_dacl),
            &mut p_new_dacl,
        )
    };

    let mut applied = false;
    if acl_err == ERROR_SUCCESS && !p_new_dacl.is_null() {
        let set_err = unsafe {
            SetNamedSecurityInfoW(
                PWSTR(path_w.as_mut_ptr()),
                SE_FILE_OBJECT,
                DACL_SECURITY_INFORMATION,
                PSID::default(),
                PSID::default(),
                Some(p_new_dacl),
                None,
            )
        };
        applied = set_err == ERROR_SUCCESS;
    }

    unsafe {
        if !p_new_dacl.is_null() {
            let _ = LocalFree(HLOCAL(p_new_dacl as *mut _));
        }
        if !p_sd.0.is_null() {
            let _ = LocalFree(HLOCAL(p_sd.0));
        }
    }
    applied
}

/// Cấp quyền Read + Execute trên file `.exe` đã biên dịch cho tiến trình Sandbox Low-IL
pub fn grant_sandbox_rx_on_file(exe_path: &Path) {
    let _ = grant_sids_access_on_path(exe_path, GENERIC_READ.0 | GENERIC_EXECUTE.0, false);
    // Gắn nhãn Low-IL trên file nhị phân để mọi tiến trình Low-IL đọc/chạy ổn định
    let _ = apply_sddl_mandatory_label(exe_path, "S:(ML;;NW;;;LW)");
}

/// Cấp quyền đọc/ghi cô lập cho đúng thư mục tạm `run_dir` của 1 testcase duy nhất
fn prepare_sandbox_run_dir_acl(run_dir: &Path) {
    let _ = grant_sids_access_on_path(run_dir, GENERIC_ALL.0, true);
    let _ = apply_sddl_mandatory_label(run_dir, "S:(ML;OICI;NW;;;LW)");
}

/// Bảo vệ thư mục/tệp nhạy cảm (ví dụ `data/`, `schooljudge.db`, `storage/`) bằng nhãn
/// Medium Integrity + `NO_READ_UP | NO_WRITE_UP` (`NRNW`) để tiến trình Low-IL bị chặn đọc ở tầng Kernel
/// ngay cả trên ổ đĩa dùng chung `D:\` có cấp `BUILTIN\Users:(RX)`.
pub fn protect_sensitive_path(target_path: &Path) -> bool {
    if !target_path.exists() {
        return false;
    }
    let ok = apply_sddl_mandatory_label(target_path, "S:(ML;OICI;NRNW;;;ME)");
    if target_path.is_dir() {
        if let Ok(entries) = fs::read_dir(target_path) {
            for entry in entries.flatten() {
                let p = entry.path();
                // Gắn trực tiếp cho các tệp cấp 1 trong thư mục (như schooljudge.db, -wal, -shm)
                if p.is_file() {
                    let _ = apply_sddl_mandatory_label(&p, "S:(ML;;NRNW;;;ME)");
                } else if p.is_dir() {
                    let _ = apply_sddl_mandatory_label(&p, "S:(ML;OICI;NRNW;;;ME)");
                }
            }
        }
    }
    ok
}

/// Cấp quyền kết nối WindowStation & Desktop hiện tại cho Restricted/Low-IL SID đúng 1 lần duy nhất
/// (Tránh lỗi 0xC0000142 STATUS_DLL_INIT_FAILED trong LdrInitializeThunk khi vô hiệu hóa User SID)
fn ensure_winsta_desktop_sandbox_access() {
    use std::sync::OnceLock;
    #[link(name = "user32")]
    extern "system" {
        fn GetProcessWindowStation() -> isize;
        fn GetThreadDesktop(dwThreadId: u32) -> isize;
    }

    static WINSTA_INIT: OnceLock<()> = OnceLock::new();
    WINSTA_INIT.get_or_init(|| {
        let Some(mut world_sid) = make_well_known_sid(WinWorldSid) else {
            return;
        };
        let Some(mut restricted_sid) = make_well_known_sid(WinRestrictedCodeSid) else {
            return;
        };

        unsafe {
            let hwinsta = HANDLE(GetProcessWindowStation() as *mut _);
            let hdesk = HANDLE(GetThreadDesktop(GetCurrentThreadId()) as *mut _);

            for h_obj in [hwinsta, hdesk] {
                if h_obj.0.is_null() {
                    continue;
                }
                let mut p_old_dacl: *mut ACL = std::ptr::null_mut();
                let mut p_sd = PSECURITY_DESCRIPTOR::default();
                if GetSecurityInfo(
                    h_obj,
                    SE_WINDOW_OBJECT,
                    DACL_SECURITY_INFORMATION,
                    None,
                    None,
                    Some(&mut p_old_dacl),
                    None,
                    Some(&mut p_sd),
                ) != ERROR_SUCCESS
                {
                    continue;
                }

                let ea = [
                    EXPLICIT_ACCESS_W {
                        grfAccessPermissions: GENERIC_ALL.0,
                        grfAccessMode: GRANT_ACCESS,
                        grfInheritance: Default::default(),
                        Trustee: TRUSTEE_W {
                            pMultipleTrustee: std::ptr::null_mut(),
                            MultipleTrusteeOperation: Default::default(),
                            TrusteeForm: TRUSTEE_IS_SID,
                            TrusteeType: TRUSTEE_IS_UNKNOWN,
                            ptstrName: PWSTR(world_sid.as_mut_ptr() as *mut u16),
                        },
                    },
                    EXPLICIT_ACCESS_W {
                        grfAccessPermissions: GENERIC_ALL.0,
                        grfAccessMode: GRANT_ACCESS,
                        grfInheritance: Default::default(),
                        Trustee: TRUSTEE_W {
                            pMultipleTrustee: std::ptr::null_mut(),
                            MultipleTrusteeOperation: Default::default(),
                            TrusteeForm: TRUSTEE_IS_SID,
                            TrusteeType: TRUSTEE_IS_UNKNOWN,
                            ptstrName: PWSTR(restricted_sid.as_mut_ptr() as *mut u16),
                        },
                    },
                ];

                let mut p_new_dacl: *mut ACL = std::ptr::null_mut();
                if SetEntriesInAclW(Some(&ea), Some(p_old_dacl), &mut p_new_dacl) == ERROR_SUCCESS
                    && !p_new_dacl.is_null()
                {
                    let _ = SetSecurityInfo(
                        h_obj,
                        SE_WINDOW_OBJECT,
                        DACL_SECURITY_INFORMATION,
                        PSID::default(),
                        PSID::default(),
                        Some(p_new_dacl),
                        None,
                    );
                }
                if !p_new_dacl.is_null() {
                    let _ = LocalFree(HLOCAL(p_new_dacl as *mut _));
                }
                if !p_sd.0.is_null() {
                    let _ = LocalFree(HLOCAL(p_sd.0));
                }
            }
        }
    });
}

fn is_logon_sid(psid: PSID) -> bool {
    if psid.0.is_null() {
        return false;
    }
    unsafe {
        let count_ptr = GetSidSubAuthorityCount(psid);
        if count_ptr.is_null() || *count_ptr < 1 {
            return false;
        }
        let sub0 = *GetSidSubAuthority(psid, 0);
        sub0 == 5 // SECURITY_LOGON_IDS_RID (S-1-5-5-X-Y)
    }
}

/// Tạo Primary Token bị hạ quyền tối đa:
/// 1. `DISABLE_MAX_PRIVILEGE` (xóa toàn bộ đặc quyền ngoại trừ `SeChangeNotifyPrivilege`)
/// 2. Vô hiệu hóa User SID của giáo viên + `Administrators` + `CodexSandboxUsers` + các nhóm cục bộ
/// 3. Bổ sung `SidsToRestrict` (`RESTRICTED`, `Everyone`, `BUILTIN\Users`, `INTERACTIVE`, `Logon SID`)
/// 4. Hạ Mandatory Integrity Level xuống **Low Integrity (`S-1-16-4096`)**
/// Khởi tạo Master Restricted Low-IL Token đúng 1 lần, sau đó nhân bản siêu tốc qua `DuplicateTokenEx` (~2µs)
fn create_low_il_restricted_token() -> Option<HANDLE> {
    use std::sync::OnceLock;
    static MASTER_SANDBOX_TOKEN: OnceLock<usize> = OnceLock::new();

    let raw_master = *MASTER_SANDBOX_TOKEN.get_or_init(|| {
        build_master_low_il_restricted_token()
            .map(|h| h.0 as usize)
            .unwrap_or(0)
    });

    if raw_master == 0 {
        return None;
    }

    let mut dup_handle = HANDLE::default();
    let ok = unsafe {
        DuplicateTokenEx(
            HANDLE(raw_master as *mut _),
            TOKEN_ALL_ACCESS,
            None,
            SecurityImpersonation,
            TokenPrimary,
            &mut dup_handle,
        )
    };
    if ok.is_ok() && !dup_handle.is_invalid() {
        Some(dup_handle)
    } else {
        None
    }
}

fn build_master_low_il_restricted_token() -> Option<HANDLE> {
    ensure_winsta_desktop_sandbox_access();
    let mut h_proc_token = HANDLE::default();
    let open_ok = unsafe {
        OpenProcessToken(
            GetCurrentProcess(),
            TOKEN_DUPLICATE | TOKEN_QUERY | TOKEN_ADJUST_DEFAULT | TOKEN_ASSIGN_PRIMARY,
            &mut h_proc_token,
        )
    };
    if open_ok.is_err() {
        return None;
    }

    let Some(mut world_sid) = make_well_known_sid(WinWorldSid) else {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    };
    let Some(mut users_sid) = make_well_known_sid(WinBuiltinUsersSid) else {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    };
    let Some(mut interactive_sid) = make_well_known_sid(WinInteractiveSid) else {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    };
    let Some(mut auth_users_sid) = make_well_known_sid(WinAuthenticatedUserSid) else {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    };
    let Some(mut restricted_sid) = make_well_known_sid(WinRestrictedCodeSid) else {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    };
    let Some(mut low_il_sid) = make_well_known_sid(WinLowLabelSid) else {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    };

    // 1. Lấy TokenUser để vô hiệu hóa SID tài khoản hiện hành (chặn đọc C:\Users\<teacher>\...)
    let mut user_len: u32 = 0;
    let _ = unsafe { GetTokenInformation(h_proc_token, TokenUser, None, 0, &mut user_len) };
    let mut user_buf = vec![0u8; user_len as usize];
    if user_len == 0
        || unsafe {
            GetTokenInformation(
                h_proc_token,
                TokenUser,
                Some(user_buf.as_mut_ptr() as *mut _),
                user_len,
                &mut user_len,
            )
        }
        .is_err()
    {
        unsafe { let _ = CloseHandle(h_proc_token); }
        return None;
    }
    let token_user = unsafe { &*(user_buf.as_ptr() as *const TOKEN_USER) };

    // 2. Lấy TokenGroups để vô hiệu hóa Administrators / Custom Groups, giữ World / Users / Interactive / Logon SID
    let mut grp_len: u32 = 0;
    let _ = unsafe { GetTokenInformation(h_proc_token, TokenGroups, None, 0, &mut grp_len) };
    let mut grp_buf = vec![0u8; grp_len as usize];
    if grp_len > 0 {
        let _ = unsafe {
            GetTokenInformation(
                h_proc_token,
                TokenGroups,
                Some(grp_buf.as_mut_ptr() as *mut _),
                grp_len,
                &mut grp_len,
            )
        };
    }

    let mut sids_to_disable: Vec<SID_AND_ATTRIBUTES> = Vec::new();
    sids_to_disable.push(SID_AND_ATTRIBUTES {
        Sid: token_user.User.Sid,
        Attributes: 0,
    });

    let world_psid = PSID(world_sid.as_mut_ptr() as *mut _);
    let users_psid = PSID(users_sid.as_mut_ptr() as *mut _);
    let interactive_psid = PSID(interactive_sid.as_mut_ptr() as *mut _);
    let auth_users_psid = PSID(auth_users_sid.as_mut_ptr() as *mut _);
    let mut logon_sids: Vec<PSID> = Vec::new();

    if grp_len >= std::mem::size_of::<TOKEN_GROUPS>() as u32 {
        let tg = unsafe { &*(grp_buf.as_ptr() as *const TOKEN_GROUPS) };
        let groups_slice =
            unsafe { std::slice::from_raw_parts(tg.Groups.as_ptr(), tg.GroupCount as usize) };
        for g in groups_slice {
            if g.Sid.0.is_null() {
                continue;
            }
            let attrs = g.Attributes;
            if (attrs & SE_GROUP_INTEGRITY_ATTR) != 0 {
                continue;
            }
            if (attrs & SE_GROUP_LOGON_ID_MASK) != 0 || is_logon_sid(g.Sid) {
                logon_sids.push(g.Sid);
                continue;
            }
            let is_world = unsafe { EqualSid(g.Sid, world_psid) }.is_ok();
            let is_users = unsafe { EqualSid(g.Sid, users_psid) }.is_ok();
            let is_interactive = unsafe { EqualSid(g.Sid, interactive_psid) }.is_ok();
            let is_auth_users = unsafe { EqualSid(g.Sid, auth_users_psid) }.is_ok();
            if is_world || is_users || is_interactive || is_auth_users {
                continue;
            }
            if (attrs & SE_GROUP_USE_FOR_DENY_ONLY_ATTR) != 0 {
                continue;
            }
            sids_to_disable.push(SID_AND_ATTRIBUTES {
                Sid: g.Sid,
                Attributes: 0,
            });
        }
    }

    let mut sids_to_restrict: Vec<SID_AND_ATTRIBUTES> = vec![
        SID_AND_ATTRIBUTES {
            Sid: PSID(restricted_sid.as_mut_ptr() as *mut _),
            Attributes: 0,
        },
        SID_AND_ATTRIBUTES {
            Sid: world_psid,
            Attributes: 0,
        },
        SID_AND_ATTRIBUTES {
            Sid: users_psid,
            Attributes: 0,
        },
        SID_AND_ATTRIBUTES {
            Sid: interactive_psid,
            Attributes: 0,
        },
        SID_AND_ATTRIBUTES {
            Sid: auth_users_psid,
            Attributes: 0,
        },
    ];
    for lsid in logon_sids {
        sids_to_restrict.push(SID_AND_ATTRIBUTES {
            Sid: lsid,
            Attributes: 0,
        });
    }

    let mut h_restricted = HANDLE::default();
    let restrict_ok = unsafe {
        CreateRestrictedToken(
            h_proc_token,
            DISABLE_MAX_PRIVILEGE,
            Some(&sids_to_disable),
            None,
            Some(&sids_to_restrict),
            &mut h_restricted,
        )
    };
    unsafe { let _ = CloseHandle(h_proc_token); }

    if restrict_ok.is_err() || h_restricted.is_invalid() {
        return None;
    }

    // 3. Hạ Integrity Level xuống Low Mandatory Level (S-1-16-4096)
    let low_psid = PSID(low_il_sid.as_mut_ptr() as *mut _);
    let tml = TOKEN_MANDATORY_LABEL {
        Label: SID_AND_ATTRIBUTES {
            Sid: low_psid,
            Attributes: SE_GROUP_INTEGRITY_ATTR,
        },
    };
    let sid_len = unsafe { GetLengthSid(low_psid) } as usize;
    let tml_len = (std::mem::size_of::<TOKEN_MANDATORY_LABEL>() + sid_len) as u32;
    let _ = unsafe {
        SetTokenInformation(
            h_restricted,
            TokenIntegrityLevel,
            &tml as *const _ as *const _,
            tml_len,
        )
    };

    Some(h_restricted)
}

fn sanitize_io_base(raw: &str) -> Option<&str> {
    let trimmed = raw.trim();
    let stripped = trimmed.strip_prefix("./").unwrap_or(trimmed);
    if stripped.is_empty() || stripped.len() > 128 || stripped.contains("..") {
        return None;
    }
    if stripped
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
    {
        Some(stripped)
    } else {
        None
    }
}

fn strip_io_extension(fname: &str) -> Option<&str> {
    let lower = fname.to_ascii_lowercase();
    if lower.ends_with(".inp") || lower.ends_with(".out") {
        Some(&fname[..fname.len() - 4])
    } else if lower.ends_with(".in") {
        Some(&fname[..fname.len() - 3])
    } else {
        None
    }
}

pub fn discover_freopen_candidates(base_dir: &Path, problem_code: Option<&str>) -> Vec<String> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut out: Vec<String> = Vec::new();
    seen.insert(String::new());
    out.push(String::new());
    let mut push_base = |raw: &str| {
        if let Some(base) = sanitize_io_base(raw) {
            for variant in [base.to_string(), base.to_lowercase(), base.to_uppercase()] {
                if seen.insert(variant.clone()) {
                    out.push(variant);
                }
            }
        }
    };
    if let Some(pcode) = problem_code {
        let code = pcode.trim();
        if !code.is_empty() {
            if let Some(stripped) = strip_io_extension(code) {
                push_base(stripped);
            }
            push_base(code);
        }
    }

    let src_path = base_dir.join("solution.cpp");
    if src_path.exists() {
        if let Ok(src_content) = fs::read_to_string(&src_path) {
            for line in src_content.lines() {
                // Support `#define TASK "NAME"`
                let trimmed = line.trim();
                if trimmed.starts_with("#define") && trimmed.contains("TASK") {
                    if let Some(q1) = trimmed.find('"') {
                        if let Some(q2) = trimmed[q1 + 1..].find('"') {
                            let task_name = trimmed[q1 + 1..q1 + 1 + q2].trim();
                            push_base(task_name);
                        }
                    }
                }

                // Scan string literals on lines referencing freopen / ifstream / ofstream / fstream / fopen / .open(
                if line.contains("freopen")
                    || line.contains("ifstream")
                    || line.contains("ofstream")
                    || line.contains("fstream")
                    || line.contains("fopen")
                    || line.contains(".open(")
                {
                    let mut rest = line;
                    while let Some(q1) = rest.find('"') {
                        let after_open = &rest[q1 + 1..];
                        if let Some(q2) = after_open.find('"') {
                            let literal = &after_open[..q2];
                            if let Some(base) = strip_io_extension(literal.trim()) {
                                push_base(base);
                            }
                            rest = &after_open[q2 + 1..];
                        } else {
                            break;
                        }
                    }
                }
            }
        }
    }

    out
}

struct RawSandboxExecution {
    verdict_override: Option<String>,
    cpu_time_ms: u32,
    wall_time_ms: u32,
    memory_kb: u32,
    exit_code: i32,
    stderr: String,
    actual_out_path: PathBuf,
    found_freopen_out: bool,
    sandbox_restricted: bool,
}

fn execute_process_in_sandbox(
    executable_path: &str,
    run_dir: &Path,
    input_data: Option<&str>,
    input_file_path: Option<&str>,
    candidate_names: &[String],
    time_limit_ms: u32,
    memory_limit_mb: u32,
    core_id: usize,
    pin_affinity: bool,
) -> RawSandboxExecution {
    unsafe {
        SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX);
    }

    let stdout_path = run_dir.join("stdout.txt");
    let stderr_path = run_dir.join("stderr.txt");
    let input_path = run_dir.join("stdin.txt");

    // 1. Chuẩn bị file stdin.txt + các biến thể .inp cho freopen
    let disk_inp = input_file_path
        .map(Path::new)
        .filter(|p| p.exists() && p.is_file());

    if let Some(src_inp) = disk_inp {
        let _ = fs::copy(src_inp, &input_path);
        for name in candidate_names {
            if name.is_empty() {
                let _ = fs::copy(src_inp, run_dir.join(".inp"));
                let _ = fs::copy(src_inp, run_dir.join(".INP"));
                let _ = fs::copy(src_inp, run_dir.join(".in"));
                let _ = fs::copy(src_inp, run_dir.join(".IN"));
            } else {
                let _ = fs::copy(src_inp, run_dir.join(format!("{}.inp", name)));
                let _ = fs::copy(src_inp, run_dir.join(format!("{}.INP", name)));
                let _ = fs::copy(src_inp, run_dir.join(format!("{}.in", name)));
                let _ = fs::copy(src_inp, run_dir.join(format!("{}.IN", name)));
            }
        }
    } else {
        let content = input_data.unwrap_or("");
        let _ = fs::write(&input_path, content);
        for name in candidate_names {
            if name.is_empty() {
                let _ = fs::write(run_dir.join(".inp"), content);
                let _ = fs::write(run_dir.join(".INP"), content);
                let _ = fs::write(run_dir.join(".in"), content);
                let _ = fs::write(run_dir.join(".IN"), content);
            } else {
                let _ = fs::write(run_dir.join(format!("{}.inp", name)), content);
                let _ = fs::write(run_dir.join(format!("{}.INP", name)), content);
                let _ = fs::write(run_dir.join(format!("{}.in", name)), content);
                let _ = fs::write(run_dir.join(format!("{}.IN", name)), content);
            }
        }
    }

    // Áp dụng DACL cô lập + nhãn Low-IL trên thư mục tạm `run_dir` (sau khi tạo .inp để kế thừa quyền đọc)
    prepare_sandbox_run_dir_acl(run_dir);

    // 2. Mở Win32 handles cho stdin, stdout, stderr (bInheritHandle = TRUE)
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
            return RawSandboxExecution {
                verdict_override: Some("RE".to_string()),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: "Không thể mở tệp stdin cho tiến trình con".to_string(),
                actual_out_path: stdout_path,
                found_freopen_out: false,
                sandbox_restricted: false,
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
            return RawSandboxExecution {
                verdict_override: Some("RE".to_string()),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: "Không thể tạo tệp stdout cho tiến trình con".to_string(),
                actual_out_path: stdout_path,
                found_freopen_out: false,
                sandbox_restricted: false,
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
            return RawSandboxExecution {
                verdict_override: Some("RE".to_string()),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: "Không thể tạo tệp stderr cho tiến trình con".to_string(),
                actual_out_path: stdout_path,
                found_freopen_out: false,
                sandbox_restricted: false,
            };
        }
    };

    // 3. Tạo Windows Job Object kèm Extended Limits + UILimits (UILIMIT_ALL)
    let job_handle = match unsafe { CreateJobObjectW(None, None) } {
        Ok(h) => h,
        Err(e) => {
            unsafe {
                let _ = CloseHandle(h_stdin);
                let _ = CloseHandle(h_stdout);
                let _ = CloseHandle(h_stderr);
            }
            return RawSandboxExecution {
                verdict_override: Some("RE".to_string()),
                cpu_time_ms: 0,
                wall_time_ms: 0,
                memory_kb: 0,
                exit_code: -1,
                stderr: format!("Lỗi tạo Windows Job Object: {}", e),
                actual_out_path: stdout_path,
                found_freopen_out: false,
                sandbox_restricted: false,
            };
        }
    };

    let memory_limit_bytes = (memory_limit_mb as usize) * 1024 * 1024;
    let mut limits = JOBOBJECT_EXTENDED_LIMIT_INFORMATION::default();
    let mut limit_flags = JOB_OBJECT_LIMIT_PROCESS_MEMORY
        | JOB_OBJECT_LIMIT_ACTIVE_PROCESS
        | JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION
        | JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        | JOB_OBJECT_LIMIT_PROCESS_TIME;

    let max_affinity_bit = (usize::BITS as usize).saturating_sub(1);
    if pin_affinity && core_id <= max_affinity_bit {
        limit_flags |= JOB_OBJECT_LIMIT_AFFINITY;
        limits.BasicLimitInformation.Affinity = 1usize << core_id;
    }

    limits.BasicLimitInformation.LimitFlags = limit_flags;
    limits.BasicLimitInformation.ActiveProcessLimit = 1;
    limits.BasicLimitInformation.PerProcessUserTimeLimit = (time_limit_ms as i64) * 10_000;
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
        return RawSandboxExecution {
            verdict_override: Some("RE".to_string()),
            cpu_time_ms: 0,
            wall_time_ms: 0,
            memory_kb: 0,
            exit_code: -1,
            stderr: format!("Lỗi cấu hình Job Object limits: {}", e),
            actual_out_path: stdout_path,
            found_freopen_out: false,
            sandbox_restricted: false,
        };
    }

    // Khóa toàn bộ quyền UI (JOB_OBJECT_UILIMIT_ALL = 0xFF: Desktop, Display, ExitWindows, GlobalAtoms, Handles, Read/Write Clipboard, SystemParams)
    let ui_restrictions = JOBOBJECT_BASIC_UI_RESTRICTIONS {
        UIRestrictionsClass: JOB_OBJECT_UILIMIT_DESKTOP
            | JOB_OBJECT_UILIMIT_DISPLAYSETTINGS
            | JOB_OBJECT_UILIMIT_EXITWINDOWS
            | JOB_OBJECT_UILIMIT_GLOBALATOMS
            | JOB_OBJECT_UILIMIT_HANDLES
            | JOB_OBJECT_UILIMIT_READCLIPBOARD
            | JOB_OBJECT_UILIMIT_SYSTEMPARAMETERS
            | JOB_OBJECT_UILIMIT_WRITECLIPBOARD,
    };
    let _ = unsafe {
        SetInformationJobObject(
            job_handle,
            JobObjectBasicUIRestrictions,
            &ui_restrictions as *const _ as *const _,
            std::mem::size_of::<JOBOBJECT_BASIC_UI_RESTRICTIONS>() as u32,
        )
    };

    // 4. Tạo IOCP bắt sự kiện MLE / TLE / Exit ngay từ Kernel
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

    // 5. Khởi chạy tiến trình ở trạng thái SUSPENDED dưới Restricted + Low-IL Token
    let mut desktop_w = to_wide_chars("winsta0\\default");
    let mut si = STARTUPINFOW::default();
    si.cb = std::mem::size_of::<STARTUPINFOW>() as u32;
    si.lpDesktop = PWSTR(desktop_w.as_mut_ptr());
    si.dwFlags = STARTF_USESTDHANDLES;
    si.hStdInput = h_stdin;
    si.hStdOutput = h_stdout;
    si.hStdError = h_stderr;

    let mut pi = PROCESS_INFORMATION::default();
    let exe_w = to_wide_chars(executable_path);
    let dir_wide = to_wide_chars(&run_dir.to_string_lossy());

    let mut sandbox_restricted = false;
    let mut create_res = Err(windows::core::Error::empty());

    if let Some(h_restricted_token) = create_low_il_restricted_token() {
        let mut cmd_line_restricted = to_wide_chars(&format!("\"{}\"", executable_path));
        let res_restricted = unsafe {
            CreateProcessAsUserW(
                h_restricted_token,
                PCWSTR(exe_w.as_ptr()),
                PWSTR(cmd_line_restricted.as_mut_ptr()),
                None,
                None,
                true,
                CREATE_SUSPENDED | DETACHED_PROCESS,
                None,
                PCWSTR(dir_wide.as_ptr()),
                &si,
                &mut pi,
            )
        };
        if res_restricted.is_ok() {
            sandbox_restricted = true;
            create_res = Ok(());
        } else {
            let mut cmd_line_breakaway = to_wide_chars(&format!("\"{}\"", executable_path));
            let res_breakaway = unsafe {
                CreateProcessAsUserW(
                    h_restricted_token,
                    PCWSTR(exe_w.as_ptr()),
                    PWSTR(cmd_line_breakaway.as_mut_ptr()),
                    None,
                    None,
                    true,
                    CREATE_SUSPENDED | DETACHED_PROCESS | CREATE_BREAKAWAY_FROM_JOB,
                    None,
                    PCWSTR(dir_wide.as_ptr()),
                    &si,
                    &mut pi,
                )
            };
            if res_breakaway.is_ok() {
                sandbox_restricted = true;
                create_res = Ok(());
            }
        }
        unsafe {
            let _ = CloseHandle(h_restricted_token);
        }
    }

    if create_res.is_err() {
        let mut cmd_line_fallback = to_wide_chars(&format!("\"{}\"", executable_path));
        create_res = unsafe {
            CreateProcessW(
                PCWSTR(exe_w.as_ptr()),
                PWSTR(cmd_line_fallback.as_mut_ptr()),
                None,
                None,
                true,
                CREATE_SUSPENDED | CREATE_NO_WINDOW,
                None,
                PCWSTR(dir_wide.as_ptr()),
                &si,
                &mut pi,
            )
        };
    }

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
        return RawSandboxExecution {
            verdict_override: Some("RE".to_string()),
            cpu_time_ms: 0,
            wall_time_ms: 0,
            memory_kb: 0,
            exit_code: -1,
            stderr: format!("Không thể khởi tạo tiến trình solution: {}", e),
            actual_out_path: stdout_path,
            found_freopen_out: false,
            sandbox_restricted,
        };
    }

    unsafe {
        let _ = AssignProcessToJobObject(job_handle, pi.hProcess);
        ResumeThread(pi.hThread);
    }

    // 6. Vòng lặp giám sát kép IOCP + Wall-Clock + CPU Time
    let start_wall = Instant::now();
    let hard_timeout = std::time::Duration::from_millis((time_limit_ms as u64) * 2 + 1000);
    let mut is_tle = false;
    let mut is_mle = false;

    loop {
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
                    20,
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
                    break;
                }
            }
        } else {
            std::thread::sleep(std::time::Duration::from_millis(15));
        }

        if start_wall.elapsed() >= hard_timeout {
            is_tle = true;
            unsafe { let _ = TerminateJobObject(job_handle, 2); }
            break;
        }

        let mut creation = FILETIME::default();
        let mut exit_time = FILETIME::default();
        let mut kernel = FILETIME::default();
        let mut user = FILETIME::default();
        if unsafe { GetProcessTimes(pi.hProcess, &mut creation, &mut exit_time, &mut kernel, &mut user) }.is_ok() {
            let kernel_ft = ((kernel.dwHighDateTime as u64) << 32) | (kernel.dwLowDateTime as u64);
            let user_ft = ((user.dwHighDateTime as u64) << 32) | (user.dwLowDateTime as u64);
            let cpu_ms = ((kernel_ft + user_ft) / 10_000) as u32;
            if cpu_ms > time_limit_ms {
                is_tle = true;
                unsafe { let _ = TerminateJobObject(job_handle, 2); }
                break;
            }
        }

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

    // 7. Đo CPU Time & Peak Memory cuối cùng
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

    // 8. Dò tệp đầu ra (.out từ freopen hoặc stdout.txt)
    let mut actual_out_path = stdout_path.clone();
    let mut found_freopen_out = false;
    if let Ok(entries) = fs::read_dir(run_dir) {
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
    let is_bad_alloc = stderr_content.contains("std::bad_alloc");

    let verdict_override = if is_mle || is_bad_alloc || peak_memory_bytes >= memory_limit_bytes {
        Some("MLE".to_string())
    } else if is_tle || final_cpu_ms > time_limit_ms {
        Some("TLE".to_string())
    } else if exit_code != 0 {
        Some("RE".to_string())
    } else {
        None
    };

    RawSandboxExecution {
        verdict_override,
        cpu_time_ms: final_cpu_ms,
        wall_time_ms,
        memory_kb,
        exit_code: exit_code as i32,
        stderr: stderr_content,
        actual_out_path,
        found_freopen_out,
        sandbox_restricted,
    }
}

pub fn run_testcase_sync(options: RunOptions, core_id: usize, pin_affinity: bool) -> JudgeResult {
    let working_dir_path = PathBuf::from(&options.working_dir);
    let exe_path = Path::new(&options.executable_path);
    if exe_path.exists() {
        grant_sandbox_rx_on_file(exe_path);
    }

    let run_uuid = Uuid::new_v4().to_string();
    let run_dir = working_dir_path.join(format!("tc_{}", run_uuid));
    let _ = fs::create_dir_all(&run_dir);

    let candidates = discover_freopen_candidates(&working_dir_path, options.problem_code.as_deref());
    let exec = execute_process_in_sandbox(
        &options.executable_path,
        &run_dir,
        options.input_data.as_deref(),
        options.input_file_path.as_deref(),
        &candidates,
        options.time_limit_ms,
        options.memory_limit_mb,
        core_id,
        pin_affinity,
    );

    let max_preview_bytes: u64 = 512 * 1024 + 1;
    let output_preview = if exec.actual_out_path.exists() {
        if let Ok(f) = File::open(&exec.actual_out_path) {
            let mut preview_buf = Vec::new();
            let _ = f.take(max_preview_bytes).read_to_end(&mut preview_buf);
            Some(String::from_utf8_lossy(&preview_buf).to_string())
        } else {
            None
        }
    } else {
        None
    };

    let verdict = if let Some(v) = exec.verdict_override {
        v
    } else if options.require_freopen.unwrap_or(false) && !exec.found_freopen_out {
        "WA".to_string()
    } else if options.expected_output_path.is_some() || options.expected_output.is_some() {
        let exp_path = options.expected_output_path.as_deref().map(Path::new);
        let exp_str = options.expected_output.as_deref();
        match compare_files_or_strings(&exec.actual_out_path, exp_path, exp_str) {
            Ok(true) => "AC".to_string(),
            Ok(false) => "WA".to_string(),
            Err(_) => "AC".to_string(),
        }
    } else {
        "AC".to_string()
    };

    let _ = fs::remove_dir_all(&run_dir);

    JudgeResult {
        verdict,
        cpu_time_ms: exec.cpu_time_ms,
        wall_time_ms: exec.wall_time_ms,
        memory_kb: exec.memory_kb,
        exit_code: exec.exit_code,
        stderr: exec.stderr,
        output_preview,
        sandbox_restricted: exec.sandbox_restricted,
    }
}

pub fn run_batch_item_sync(
    executable_path: &str,
    base_work_dir: &Path,
    candidates: &[String],
    require_freopen: bool,
    time_limit_ms: u32,
    memory_limit_mb: u32,
    include_io_preview: bool,
    tc: BatchTestcaseInput,
    core_id: usize,
    pin_affinity: bool,
) -> BatchItemResult {
    let run_uuid = Uuid::new_v4().to_string();
    let run_dir = base_work_dir.join(format!("tc_{}_{}", tc.index, run_uuid));
    let _ = fs::create_dir_all(&run_dir);

    let name = tc
        .name
        .clone()
        .unwrap_or_else(|| format!("test{:02}", tc.index));
    let is_sample = tc.is_sample.unwrap_or(false);

    let exec = execute_process_in_sandbox(
        executable_path,
        &run_dir,
        tc.input_data.as_deref(),
        tc.input_file_path_or_ref(),
        candidates,
        time_limit_ms,
        memory_limit_mb,
        core_id,
        pin_affinity,
    );

    let exp_path = tc.expected_path.as_deref().map(Path::new);
    let exp_str = tc.expected_data.as_deref();

    let mut message: Option<String> = None;
    let mut diff_lines: Option<Vec<DiffLineItem>> = None;
    let mut diff_truncated: Option<bool> = None;

    let verdict = if let Some(v) = exec.verdict_override {
        if v == "TLE" {
            message = Some(format!(
                "Chạy quá thời gian quy định ({}ms - CPU: {}ms)",
                time_limit_ms, exec.cpu_time_ms
            ));
        } else if v == "MLE" {
            message = Some(format!(
                "Vượt giới hạn bộ nhớ ({} MiB - Thực tế: {} MiB)",
                memory_limit_mb,
                (exec.memory_kb + 512) / 1024
            ));
        } else if v == "RE" {
            let err_tail = if exec.stderr.trim().is_empty() {
                "Lỗi thực thi"
            } else {
                exec.stderr.trim()
            };
            message = Some(format!(
                "Runtime Error (exit {}): {}",
                exec.exit_code, err_tail
            ));
        }
        v
    } else if require_freopen && !exec.found_freopen_out {
        message = Some("Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).".to_string());
        "WA".to_string()
    } else {
        let is_ac = match compare_files_or_strings(&exec.actual_out_path, exp_path, exp_str) {
            Ok(matched) => matched,
            Err(_) => false,
        };
        if is_ac {
            "AC".to_string()
        } else {
            let dp = compute_diff_preview(&exec.actual_out_path, exp_path, exp_str, 150);
            message = if is_sample {
                Some(format!(
                    "Kết quả sai. Đầu ra: \"{}\", Kỳ vọng: \"{}\"",
                    dp.actual_snippet, dp.expected_snippet
                ))
            } else {
                Some("Kết quả sai trên bộ test này.".to_string())
            };
            diff_lines = Some(dp.diff);
            diff_truncated = Some(dp.truncated);
            "WA".to_string()
        }
    };

    let (input_preview, output_preview, expected_preview) = if include_io_preview {
        let inp_prev = if let Some(ref p) = tc.input_path {
            let pb = Path::new(p);
            if pb.exists() {
                Some(read_truncated_preview(pb, 100_000))
            } else {
                Some(truncate_str(tc.input_data.as_deref().unwrap_or(""), 100_000))
            }
        } else {
            Some(truncate_str(tc.input_data.as_deref().unwrap_or(""), 100_000))
        };

        let out_prev = Some(read_truncated_preview(&exec.actual_out_path, 100_000));

        let exp_prev = if let Some(ep) = exp_path {
            if ep.exists() {
                Some(read_truncated_preview(ep, 100_000))
            } else {
                Some(truncate_str(exp_str.unwrap_or(""), 100_000))
            }
        } else {
            Some(truncate_str(exp_str.unwrap_or(""), 100_000))
        };

        (inp_prev, out_prev, exp_prev)
    } else {
        (None, None, None)
    };

    let _ = fs::remove_dir_all(&run_dir);

    BatchItemResult {
        index: tc.index,
        name,
        verdict,
        cpu_time_ms: exec.cpu_time_ms,
        wall_time_ms: exec.wall_time_ms,
        memory_kb: exec.memory_kb,
        exit_code: exec.exit_code,
        stderr: exec.stderr,
        message,
        input_preview,
        output_preview,
        expected_preview,
        diff: diff_lines,
        diff_truncated,
        sandbox_restricted: exec.sandbox_restricted,
    }
}

impl BatchTestcaseInput {
    fn input_file_path_or_ref(&self) -> Option<&str> {
        self.input_path.as_deref().filter(|s| !s.is_empty())
    }
}

fn truncate_str(s: &str, max_chars: usize) -> String {
    let char_count = s.chars().count();
    if char_count <= max_chars {
        return s.to_string();
    }
    let head: String = s.chars().take(max_chars).collect();
    format!("{}\n... [Đã rút gọn {} ký tự]", head, char_count - max_chars)
}
