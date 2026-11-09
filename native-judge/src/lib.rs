use napi_derive::napi;

mod compiler;
mod diff;
mod sandbox;

pub use compiler::{CompileOptions, CompileResult};
pub use sandbox::{JudgeResult, RunOptions};

#[napi]
pub async fn compile_code(options: CompileOptions) -> napi::Result<CompileResult> {
    tokio::task::spawn_blocking(move || compiler::compile_code_sync(options))
        .await
        .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng biên dịch Tokio: {}", e)))
}

#[napi]
pub async fn run_testcase(options: RunOptions) -> napi::Result<JudgeResult> {
    tokio::task::spawn_blocking(move || sandbox::run_testcase_sync(options))
        .await
        .map_err(|e| napi::Error::from_reason(format!("Lỗi luồng sandbox Tokio: {}", e)))
}

#[napi]
pub fn diff_tokens(actual: String, expected: String) -> bool {
    diff::compare_readers(actual.as_bytes(), expected.as_bytes())
}
