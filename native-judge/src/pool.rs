use std::sync::OnceLock;
use tokio::sync::mpsc::{channel, Receiver, Sender};
use tokio::sync::{Mutex, Semaphore};

pub struct CoreGuard {
    core_id: usize,
    sender: Sender<usize>,
}

impl CoreGuard {
    pub fn core_id(&self) -> usize {
        self.core_id
    }
}

impl Drop for CoreGuard {
    fn drop(&mut self) {
        let _ = self.sender.try_send(self.core_id);
    }
}

pub struct JudgeCpuPool {
    sender: Sender<usize>,
    receiver: Mutex<Receiver<usize>>,
    pub total_cpus: usize,
    pub judge_cores: Vec<usize>,
}

static CPU_POOL: OnceLock<JudgeCpuPool> = OnceLock::new();
static COMPILE_SEMAPHORE: OnceLock<Semaphore> = OnceLock::new();

pub fn get_cpu_pool() -> &'static JudgeCpuPool {
    CPU_POOL.get_or_init(|| {
        let total_cpus = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4);

        let judge_cores: Vec<usize> = if total_cpus >= 4 {
            // Chừa Core 0 và Core 1 cho Windows và Node.js Express/Socket.IO
            (2..total_cpus).collect()
        } else if total_cpus >= 2 {
            // Máy 2 hoặc 3 nhân: chừa Core 0, dùng từ Core 1
            (1..total_cpus).collect()
        } else {
            vec![0]
        };

        let (tx, rx) = channel(judge_cores.len());
        for &c in &judge_cores {
            let _ = tx.try_send(c);
        }

        println!(
            "⚡ [Judge CpuPool]: Khởi tạo Pool chấm bài: {} cores ({:?}) / tổng {} logic CPUs (Đã chừa Core cho OS & Node.js)",
            judge_cores.len(),
            judge_cores,
            total_cpus
        );

        JudgeCpuPool {
            sender: tx,
            receiver: Mutex::new(rx),
            total_cpus,
            judge_cores,
        }
    })
}

pub async fn acquire_core() -> CoreGuard {
    let pool = get_cpu_pool();
    let mut rx = pool.receiver.lock().await;
    let core_id = rx.recv().await.unwrap_or(0);
    CoreGuard {
        core_id,
        sender: pool.sender.clone(),
    }
}

pub fn get_compile_semaphore() -> &'static Semaphore {
    COMPILE_SEMAPHORE.get_or_init(|| {
        let total_cpus = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4);
        let max_compiles = std::cmp::max(1, std::cmp::min(4, total_cpus / 2));
        println!(
            "🔨 [Compile Semaphore]: Giới hạn tối đa {} tiến trình g++.exe chạy đồng thời",
            max_compiles
        );
        Semaphore::new(max_compiles)
    })
}
