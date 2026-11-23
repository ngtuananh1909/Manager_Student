use napi::threadsafe_function::{ErrorStrategy, ThreadsafeFunction, ThreadsafeFunctionCallMode};
use napi::{Env, JsFunction, JsObject};
use napi_derive::napi;
use std::path::{Path, PathBuf};
use std::sync::Arc;

mod compiler;
mod diff;
mod pool;
mod sandbox;

pub use compiler::{CompileOptions, CompileResult, PchWarmupResult};
pub use diff::{DiffLineItem, DiffPreviewResult};
pub use pool::{CpuProfileConfig, CpuProfileStatus, CpuTopologyInfo};
pub use sandbox::{BatchGradeOptions, BatchItemResult, BatchTestcaseInput, JudgeResult, RunOptions};

#[napi(object)]
pub struct CpuPoolInfo {
    pub total_cpus: u32,
    pub judge_cores: Vec<u32>,
    pub pin_affinity: bool,
}

#[napi]
pub fn get_cpu_pool_info() -> CpuPoolInfo {
    let pool = pool::get_cpu_pool();
    CpuPoolInfo {
        total_cpus: pool.total_cpus as u32,
        judge_cores: pool.judge_cores.iter().map(|&c| c as u32).collect(),
        pin_affinity: pool.pin_affinity,
    }
}

#[napi]
pub fn detect_cpu_topology() -> CpuTopologyInfo {
    pool::detect_cpu_topology()
}

#[napi]
pub fn configure_cpu_profile(config: Option<CpuProfileConfig>) -> CpuProfileStatus {
    pool::configure_cpu_profile(config.unwrap_or_default())
}

#[napi]
pub fn get_cpu_profile_status() -> CpuProfileStatus {
    pool::get_cpu_profile_status()
}

#[napi]
pub fn protect_sensitive_directory(dir_path: String) -> bool {
    sandbox::protect_sensitive_path(Path::new(&dir_path))
}

#[napi]
pub async fn warmup_compiler_pch(compiler_path: Option<String>) -> napi::Result<PchWarmupResult> {
    tokio::task::spawn_blocking(move || compiler::warmup_pch_sync(compiler_path.as_deref()))
        .await
        .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng warmup PCH Tokio: {}", e)))
}

#[napi]
pub async fn compile_code(options: CompileOptions) -> napi::Result<CompileResult> {
    let guard = pool::acquire_compile_slot()
        .await
        .map_err(napi::Error::from_reason)?;
    let affinity_mask = guard.affinity_mask();

    tokio::task::spawn_blocking(move || {
        let _guard = guard;
        compiler::compile_code_sync(options, affinity_mask)
    })
    .await
    .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng biên dịch Tokio: {}", e)))
}

#[napi]
pub async fn run_testcase(options: RunOptions) -> napi::Result<JudgeResult> {
    let guard = pool::acquire_core().await;
    let core_id = guard.core_id();
    let pin_affinity = guard.pin_affinity();

    tokio::task::spawn_blocking(move || {
        let _guard = guard;
        sandbox::run_testcase_sync(options, core_id, pin_affinity)
    })
    .await
    .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng sandbox Tokio: {}", e)))
}

#[napi(ts_return_type = "Promise<Array<BatchItemResult>>")]
pub fn grade_batch(
    env: Env,
    options: BatchGradeOptions,
    #[napi(ts_arg_type = "(item: BatchItemResult) => void")] on_progress: Option<JsFunction>,
) -> napi::Result<JsObject> {
    let tsfn: Option<ThreadsafeFunction<BatchItemResult, ErrorStrategy::Fatal>> =
        if let Some(cb) = on_progress {
            Some(cb.create_threadsafe_function(0, |ctx| Ok(vec![ctx.value]))?)
        } else {
            None
        };

    env.execute_tokio_future(
        async move {
            if options.testcases.is_empty() {
                return Ok(Vec::new());
            }

            let exe_path_str = Arc::new(options.executable_path);
            let exe_path = Path::new(exe_path_str.as_str());
            if exe_path.exists() {
                sandbox::grant_sandbox_rx_on_file(exe_path);
            }

            let base_dir = Arc::new(PathBuf::from(&options.base_work_dir));
            let _ = std::fs::create_dir_all(base_dir.as_ref());

            let candidates = Arc::new(sandbox::discover_freopen_candidates(
                base_dir.as_ref(),
                options.problem_code.as_deref(),
            ));
            let require_freopen = options.require_freopen.unwrap_or(false);
            let time_limit_ms = options.time_limit_ms.max(50);
            let memory_limit_mb = options.memory_limit_mb.max(16);
            let include_io_preview = options.include_io_preview.unwrap_or(true);

            let mut handles = Vec::with_capacity(options.testcases.len());
            for tc in options.testcases {
                let exe_cl = exe_path_str.clone();
                let base_cl = base_dir.clone();
                let cand_cl = candidates.clone();
                let tsfn_cl = tsfn.clone();

                let handle = tokio::spawn(async move {
                    let guard = pool::acquire_core().await;
                    let core_id = guard.core_id();
                    let pin_affinity = guard.pin_affinity();

                    let item_res = tokio::task::spawn_blocking(move || {
                        let _guard = guard;
                        sandbox::run_batch_item_sync(
                            exe_cl.as_str(),
                            base_cl.as_ref(),
                            cand_cl.as_ref(),
                            require_freopen,
                            time_limit_ms,
                            memory_limit_mb,
                            include_io_preview,
                            tc,
                            core_id,
                            pin_affinity,
                        )
                    })
                    .await
                    .unwrap_or_else(|e| BatchItemResult {
                        index: 0,
                        name: "error".to_string(),
                        verdict: "RE".to_string(),
                        cpu_time_ms: 0,
                        wall_time_ms: 0,
                        memory_kb: 0,
                        exit_code: -1,
                        stderr: format!("Tokio join error: {}", e),
                        message: Some(format!("Tokio join error: {}", e)),
                        input_preview: None,
                        output_preview: None,
                        expected_preview: None,
                        diff: None,
                        diff_truncated: None,
                        sandbox_restricted: false,
                    });

                    if let Some(cb) = tsfn_cl {
                        cb.call(item_res.clone(), ThreadsafeFunctionCallMode::NonBlocking);
                    }
                    item_res
                });
                handles.push(handle);
            }

            let mut collected = Vec::with_capacity(handles.len());
            for h in handles {
                if let Ok(res) = h.await {
                    collected.push(res);
                }
            }
            collected.sort_by_key(|r| r.index);
            Ok(collected)
        },
        |&mut _env, results| Ok(results),
    )
}

#[napi]
pub fn diff_tokens(actual: String, expected: String) -> bool {
    diff::compare_readers(actual.as_bytes(), expected.as_bytes())
}

#[napi]
pub fn compute_diff_preview_str(
    actual: String,
    expected: String,
    max_lines: Option<u32>,
) -> DiffPreviewResult {
    let tmp_dir = std::env::temp_dir().join("schooljudge_runner");
    let _ = std::fs::create_dir_all(&tmp_dir);
    let tmp_actual = tmp_dir.join(format!("diff_{}.tmp", uuid::Uuid::new_v4()));
    let _ = std::fs::write(&tmp_actual, actual.as_bytes());
    let res = diff::compute_diff_preview(
        &tmp_actual,
        None,
        Some(&expected),
        max_lines.unwrap_or(150) as usize,
    );
    let _ = std::fs::remove_file(&tmp_actual);
    res
}
