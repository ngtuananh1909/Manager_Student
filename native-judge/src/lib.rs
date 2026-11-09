use napi_derive::napi;

mod compiler;
mod diff;
mod pool;
mod sandbox;

pub use compiler::{CompileOptions, CompileResult};
pub use sandbox::{JudgeResult, RunOptions};

#[napi(object)]
pub struct CpuPoolInfo {
    pub total_cpus: u32,
    pub judge_cores: Vec<u32>,
}

#[napi]
pub fn get_cpu_pool_info() -> CpuPoolInfo {
    let pool = pool::get_cpu_pool();
    CpuPoolInfo {
        total_cpus: pool.total_cpus as u32,
        judge_cores: pool.judge_cores.iter().map(|&c| c as u32).collect(),
    }
}

#[napi]
pub async fn compile_code(options: CompileOptions) -> napi::Result<CompileResult> {
    // 🛡️ Giới hạn số lượng tiến trình g++.exe chạy đồng thời để chống tràn RAM/nghẽn I/O
    let _permit = pool::get_compile_semaphore()
        .acquire()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Lỗi Semaphore biên dịch: {}", e)))?;

    tokio::task::spawn_blocking(move || compiler::compile_code_sync(options))
        .await
        .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng biên dịch Tokio: {}", e)))
}

#[napi]
pub async fn run_testcase(options: RunOptions) -> napi::Result<JudgeResult> {
    // ⚡ Lấy 1 Core ID rảnh từ Core Pool (chừa Core 0 & 1 cho Windows và Node.js)
    let guard = pool::acquire_core().await;
    let core_id = guard.core_id();

    tokio::task::spawn_blocking(move || {
        let _guard = guard; // Giữ permit và tự động trả core về pool khi chạy xong
        sandbox::run_testcase_sync(options, core_id)
    })
    .await
    .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng sandbox Tokio: {}", e)))
}

#[napi]
pub fn diff_tokens(actual: String, expected: String) -> bool {
    diff::compare_readers(actual.as_bytes(), expected.as_bytes())
}
