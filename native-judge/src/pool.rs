use napi_derive::napi;
use std::collections::HashSet;
use std::sync::{Arc, OnceLock, RwLock};
use std::time::{SystemTime, UNIX_EPOCH};
use tokio::sync::mpsc::{channel, Receiver, Sender};
use tokio::sync::{Mutex, OwnedSemaphorePermit, Semaphore};

use windows::core::PCWSTR;
use windows::Win32::System::Registry::{
    RegCloseKey, RegOpenKeyExW, RegQueryValueExW, HKEY, HKEY_LOCAL_MACHINE, KEY_READ, REG_SZ,
};
use windows::Win32::System::SystemInformation::{
    GetLogicalProcessorInformationEx, RelationCache, RelationProcessorCore,
    SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX,
};

#[napi(object)]
#[derive(Clone, Debug)]
pub struct CpuTopologyInfo {
    pub cpu_name: String,
    pub vendor: String, // "intel" | "amd" | "generic"
    pub architecture: String, // "intel_hybrid" | "intel_standard" | "amd_ryzen" | "generic_vm"
    pub physical_cores: u32,
    pub logical_threads: u32,
    pub p_cores: Vec<u32>,
    pub e_cores: Vec<u32>,
    pub l3_groups: Vec<Vec<u32>>,
    pub smt_pairs: Vec<Vec<u32>>,
    pub recommended_vendor_profile: String,
    pub recommended_performance_mode: String,
    pub is_vm: bool,
}

#[napi(object)]
#[derive(Clone, Debug, Default)]
pub struct CpuProfileConfig {
    pub vendor_mode: Option<String>,
    pub performance_mode: Option<String>,
    pub judge_workers: Option<u32>,
    pub compile_concurrency: Option<u32>,
    pub queue_concurrency: Option<u32>,
}

#[napi(object)]
#[derive(Clone, Debug)]
pub struct CpuProfileStatus {
    pub vendor_mode: String,
    pub effective_architecture: String,
    pub performance_mode: String,
    pub pin_affinity: bool,
    pub total_cpus: u32,
    pub judge_workers: u32,
    pub judge_cores: Vec<u32>,
    pub compile_concurrency: u32,
    pub compile_cores: Vec<u32>,
    pub recommended_queue_concurrency: u32,
    pub applied_at: String,
}

pub struct CoreGuard {
    core_id: usize,
    pin_affinity: bool,
    sender: Sender<usize>,
}

impl CoreGuard {
    pub fn core_id(&self) -> usize {
        self.core_id
    }

    pub fn pin_affinity(&self) -> bool {
        self.pin_affinity
    }
}

impl Drop for CoreGuard {
    fn drop(&mut self) {
        let _ = self.sender.try_send(self.core_id);
    }
}

pub struct CompileGuard {
    _permit: OwnedSemaphorePermit,
    affinity_mask: Option<usize>,
}

impl CompileGuard {
    pub fn affinity_mask(&self) -> Option<usize> {
        self.affinity_mask
    }
}

pub struct JudgeCpuPool {
    sender: Sender<usize>,
    receiver: Mutex<Receiver<usize>>,
    pub total_cpus: usize,
    pub judge_cores: Vec<usize>,
    pub pin_affinity: bool,
}

#[allow(dead_code)]
pub struct CompilePool {
    pub semaphore: Arc<Semaphore>,
    pub max_compiles: usize,
    pub compile_cores: Vec<usize>,
    pub affinity_mask: Option<usize>,
}

struct ActiveProfileState {
    cpu_pool: Arc<JudgeCpuPool>,
    compile_pool: Arc<CompilePool>,
    status: CpuProfileStatus,
}

static CACHED_TOPOLOGY: OnceLock<CpuTopologyInfo> = OnceLock::new();
static ACTIVE_STATE: OnceLock<RwLock<ActiveProfileState>> = OnceLock::new();

fn to_wide_null(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

fn read_reg_string(subkey: &str, value_name: &str) -> Option<String> {
    let subkey_w = to_wide_null(subkey);
    let val_w = to_wide_null(value_name);
    let mut hkey = HKEY::default();
    let open_ok = unsafe {
        RegOpenKeyExW(
            HKEY_LOCAL_MACHINE,
            PCWSTR(subkey_w.as_ptr()),
            0,
            KEY_READ,
            &mut hkey,
        )
    };
    if open_ok.is_err() {
        return None;
    }

    let mut reg_type = REG_SZ;
    let mut byte_len: u32 = 0;
    let _ = unsafe {
        RegQueryValueExW(
            hkey,
            PCWSTR(val_w.as_ptr()),
            None,
            Some(&mut reg_type),
            None,
            Some(&mut byte_len),
        )
    };

    if byte_len == 0 {
        unsafe { let _ = RegCloseKey(hkey); }
        return None;
    }

    let mut buf = vec![0u8; (byte_len as usize) + 2];
    let query_ok = unsafe {
        RegQueryValueExW(
            hkey,
            PCWSTR(val_w.as_ptr()),
            None,
            Some(&mut reg_type),
            Some(buf.as_mut_ptr()),
            Some(&mut byte_len),
        )
    };
    unsafe { let _ = RegCloseKey(hkey); }
    if query_ok.is_err() {
        return None;
    }

    let u16_slice: Vec<u16> = buf[..(byte_len as usize)]
        .chunks_exact(2)
        .map(|c| u16::from_le_bytes([c[0], c[1]]))
        .take_while(|&ch| ch != 0)
        .collect();
    let text = String::from_utf16_lossy(&u16_slice).trim().to_string();
    if text.is_empty() { None } else { Some(text) }
}

#[cfg(target_arch = "x86_64")]
fn read_cpuid_brand_and_vendor() -> (Option<String>, Option<String>) {
    use core::arch::x86_64::__cpuid;
    #[allow(unused_unsafe)]
    unsafe {
        let leaf0 = __cpuid(0);
        let mut v_bytes = [0u8; 12];
        v_bytes[0..4].copy_from_slice(&leaf0.ebx.to_le_bytes());
        v_bytes[4..8].copy_from_slice(&leaf0.edx.to_le_bytes());
        v_bytes[8..12].copy_from_slice(&leaf0.ecx.to_le_bytes());
        let vendor = String::from_utf8_lossy(&v_bytes).trim().to_string();

        let ext_max = __cpuid(0x80000000).eax;
        let brand = if ext_max >= 0x80000004 {
            let mut b_bytes = Vec::with_capacity(48);
            for leaf_id in 0x80000002..=0x80000004 {
                let r = __cpuid(leaf_id);
                b_bytes.extend_from_slice(&r.eax.to_le_bytes());
                b_bytes.extend_from_slice(&r.ebx.to_le_bytes());
                b_bytes.extend_from_slice(&r.ecx.to_le_bytes());
                b_bytes.extend_from_slice(&r.edx.to_le_bytes());
            }
            let end = b_bytes.iter().position(|&b| b == 0).unwrap_or(b_bytes.len());
            let s = String::from_utf8_lossy(&b_bytes[..end]).trim().to_string();
            if s.is_empty() { None } else { Some(s) }
        } else {
            None
        };

        (
            if vendor.is_empty() { None } else { Some(vendor) },
            brand,
        )
    }
}

#[cfg(not(target_arch = "x86_64"))]
fn read_cpuid_brand_and_vendor() -> (Option<String>, Option<String>) {
    (None, None)
}

fn detect_is_guest_vm(cpu_name: &str, raw_vendor: &str) -> bool {
    let bios_mfg = read_reg_string(r"HARDWARE\DESCRIPTION\System\BIOS", "SystemManufacturer")
        .unwrap_or_default()
        .to_lowercase();
    let bios_prod = read_reg_string(r"HARDWARE\DESCRIPTION\System\BIOS", "SystemProductName")
        .unwrap_or_default()
        .to_lowercase();
    let name_lower = cpu_name.to_lowercase();
    let vendor_lower = raw_vendor.to_lowercase();

    let vm_markers = [
        "vmware",
        "virtualbox",
        "vbox",
        "qemu",
        "kvm",
        "xen",
        "virtual machine",
        "bhyve",
        "parallels",
        "google compute engine",
        "amazon ec2",
        "alibaba cloud",
        "digitalocean",
    ];

    for marker in vm_markers {
        if bios_mfg.contains(marker)
            || bios_prod.contains(marker)
            || name_lower.contains(marker)
            || vendor_lower.contains(marker)
        {
            return true;
        }
    }

    false
}

fn mask_to_core_ids(mask: usize, max_cpus: usize) -> Vec<u32> {
    let mut ids = Vec::new();
    let bits = usize::BITS as usize;
    for bit in 0..bits.min(max_cpus) {
        if (mask & (1usize << bit)) != 0 {
            ids.push(bit as u32);
        }
    }
    ids
}

fn cores_to_affinity_mask(cores: &[usize]) -> Option<usize> {
    let mut mask = 0usize;
    let max_bit = (usize::BITS as usize).saturating_sub(1);
    for &c in cores {
        if c <= max_bit {
            mask |= 1usize << c;
        }
    }
    if mask == 0 { None } else { Some(mask) }
}

fn iso_timestamp_now() -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("{}", millis)
}

pub fn detect_cpu_topology() -> CpuTopologyInfo {
    CACHED_TOPOLOGY
        .get_or_init(|| {
            let total_logical = std::thread::available_parallelism()
                .map(|n| n.get())
                .unwrap_or(4);

            let (cpuid_vendor, cpuid_brand) = read_cpuid_brand_and_vendor();
            let reg_brand = read_reg_string(
                r"HARDWARE\DESCRIPTION\System\CentralProcessor\0",
                "ProcessorNameString",
            );
            let reg_vendor = read_reg_string(
                r"HARDWARE\DESCRIPTION\System\CentralProcessor\0",
                "VendorIdentifier",
            );

            let cpu_name = cpuid_brand
                .or(reg_brand)
                .unwrap_or_else(|| format!("x86_64 Processor ({} threads)", total_logical));
            let raw_vendor = cpuid_vendor.or(reg_vendor).unwrap_or_default();
            let name_lower = cpu_name.to_lowercase();
            let vendor_lower = raw_vendor.to_lowercase();

            let vendor = if vendor_lower.contains("intel") || name_lower.contains("intel") {
                "intel".to_string()
            } else if vendor_lower.contains("amd") || name_lower.contains("amd") || name_lower.contains("ryzen") || name_lower.contains("epyc") {
                "amd".to_string()
            } else {
                "generic".to_string()
            };

            let mut core_entries: Vec<(u8, Vec<u32>)> = Vec::new();
            let mut smt_pairs: Vec<Vec<u32>> = Vec::new();

            // 1. Query RelationProcessorCore
            let mut proc_len: u32 = 0;
            let _ = unsafe {
                GetLogicalProcessorInformationEx(RelationProcessorCore, None, &mut proc_len)
            };
            if proc_len > 0 {
                let mut buf = vec![0u8; proc_len as usize];
                let ok = unsafe {
                    GetLogicalProcessorInformationEx(
                        RelationProcessorCore,
                        Some(buf.as_mut_ptr() as *mut SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX),
                        &mut proc_len,
                    )
                };
                if ok.is_ok() {
                    let mut offset = 0usize;
                    while offset + std::mem::size_of::<u32>() * 2 <= (proc_len as usize) {
                        let info = unsafe {
                            &*(buf.as_ptr().add(offset)
                                as *const SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)
                        };
                        if info.Size == 0 {
                            break;
                        }
                        if info.Relationship == RelationProcessorCore {
                            let proc_rel = unsafe { &info.Anonymous.Processor };
                            let eff = proc_rel.EfficiencyClass;
                            let mask = proc_rel.GroupMask[0].Mask;
                            let threads = mask_to_core_ids(mask, total_logical);
                            if !threads.is_empty() {
                                smt_pairs.push(threads.clone());
                                core_entries.push((eff, threads));
                            }
                        }
                        offset += info.Size as usize;
                    }
                }
            }

            // Fallback if Win32 API returned empty (e.g. >64 processor group edge case)
            if smt_pairs.is_empty() {
                for c in 0..total_logical {
                    smt_pairs.push(vec![c as u32]);
                    core_entries.push((0, vec![c as u32]));
                }
            }

            let physical_cores = smt_pairs.len() as u32;
            let max_eff = core_entries.iter().map(|(e, _)| *e).max().unwrap_or(0);
            let min_eff = core_entries.iter().map(|(e, _)| *e).min().unwrap_or(0);
            let has_hybrid_cores = max_eff > min_eff;

            let mut p_cores: Vec<u32> = Vec::new();
            let mut e_cores: Vec<u32> = Vec::new();

            if has_hybrid_cores {
                // Primary threads of P-cores first, then HT siblings of P-cores
                for (eff, threads) in &core_entries {
                    if *eff == max_eff {
                        if let Some(&first) = threads.first() {
                            p_cores.push(first);
                        }
                    }
                }
                for (eff, threads) in &core_entries {
                    if *eff == max_eff && threads.len() > 1 {
                        p_cores.extend_from_slice(&threads[1..]);
                    }
                }
                for (eff, threads) in &core_entries {
                    if *eff < max_eff {
                        e_cores.extend_from_slice(threads);
                    }
                }
            } else {
                // Primary physical thread of each core first, then SMT siblings
                for (_, threads) in &core_entries {
                    if let Some(&first) = threads.first() {
                        p_cores.push(first);
                    }
                }
                for (_, threads) in &core_entries {
                    if threads.len() > 1 {
                        p_cores.extend_from_slice(&threads[1..]);
                    }
                }
            }

            // 2. Query RelationCache (L3 Cache / CCD groups)
            let mut l3_groups: Vec<Vec<u32>> = Vec::new();
            let mut seen_l3_masks: HashSet<usize> = HashSet::new();
            let mut cache_len: u32 = 0;
            let _ =
                unsafe { GetLogicalProcessorInformationEx(RelationCache, None, &mut cache_len) };
            if cache_len > 0 {
                let mut buf = vec![0u8; cache_len as usize];
                let ok = unsafe {
                    GetLogicalProcessorInformationEx(
                        RelationCache,
                        Some(buf.as_mut_ptr() as *mut SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX),
                        &mut cache_len,
                    )
                };
                if ok.is_ok() {
                    let mut offset = 0usize;
                    while offset + std::mem::size_of::<u32>() * 2 <= (cache_len as usize) {
                        let info = unsafe {
                            &*(buf.as_ptr().add(offset)
                                as *const SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)
                        };
                        if info.Size == 0 {
                            break;
                        }
                        if info.Relationship == RelationCache {
                            let cache_rel = unsafe { &info.Anonymous.Cache };
                            if cache_rel.Level == 3 {
                                let mask = unsafe { cache_rel.Anonymous.GroupMask.Mask };
                                if mask != 0 && seen_l3_masks.insert(mask) {
                                    let group_threads = mask_to_core_ids(mask, total_logical);
                                    if !group_threads.is_empty() {
                                        l3_groups.push(group_threads);
                                    }
                                }
                            }
                        }
                        offset += info.Size as usize;
                    }
                }
            }

            if l3_groups.is_empty() {
                l3_groups.push((0..total_logical as u32).collect());
            }

            let is_vm = detect_is_guest_vm(&cpu_name, &raw_vendor);
            let architecture = if is_vm {
                "generic_vm".to_string()
            } else if vendor == "intel" && has_hybrid_cores {
                "intel_hybrid".to_string()
            } else if vendor == "intel" {
                "intel_standard".to_string()
            } else if vendor == "amd" {
                "amd_ryzen".to_string()
            } else {
                "generic_vm".to_string()
            };

            let recommended_vendor_profile = architecture.clone();
            let recommended_performance_mode = if total_logical <= 4 {
                "quiet".to_string()
            } else {
                "balanced".to_string()
            };

            CpuTopologyInfo {
                cpu_name,
                vendor,
                architecture,
                physical_cores,
                logical_threads: total_logical as u32,
                p_cores,
                e_cores,
                l3_groups,
                smt_pairs,
                recommended_vendor_profile,
                recommended_performance_mode,
                is_vm,
            }
        })
        .clone()
}

fn build_ordered_candidates(topo: &CpuTopologyInfo, effective_arch: &str) -> Vec<usize> {
    let total = (topo.logical_threads as usize).max(1);
    let mut out: Vec<usize> = Vec::with_capacity(total);
    let mut seen = HashSet::with_capacity(total);

    let mut push_unique = |c: usize| {
        if c < total && seen.insert(c) {
            out.push(c);
        }
    };

    match effective_arch {
        "intel_hybrid" => {
            for &c in &topo.p_cores {
                push_unique(c as usize);
            }
            for &c in &topo.e_cores {
                push_unique(c as usize);
            }
        }
        "amd_ryzen" => {
            // Group by L3 CCD locality: within each CCD, pick primary physical thread first, then SMT sibling
            let primary_set: HashSet<u32> = topo
                .smt_pairs
                .iter()
                .filter_map(|pair| pair.first().copied())
                .collect();

            for group in &topo.l3_groups {
                for &c in group {
                    if primary_set.contains(&c) {
                        push_unique(c as usize);
                    }
                }
                for &c in group {
                    if !primary_set.contains(&c) {
                        push_unique(c as usize);
                    }
                }
            }
        }
        "intel_standard" => {
            // Primary physical threads first, then Hyper-Threading siblings
            for pair in &topo.smt_pairs {
                if let Some(&first) = pair.first() {
                    push_unique(first as usize);
                }
            }
            for pair in &topo.smt_pairs {
                if pair.len() > 1 {
                    for &sib in &pair[1..] {
                        push_unique(sib as usize);
                    }
                }
            }
        }
        _ => {
            // generic_vm
            for c in 0..total {
                push_unique(c);
            }
        }
    }

    for c in 0..total {
        push_unique(c);
    }
    out
}

fn build_profile_state(config: &CpuProfileConfig) -> ActiveProfileState {
    let topo = detect_cpu_topology();
    let total = (topo.logical_threads as usize).max(1);

    let req_vendor = config
        .vendor_mode
        .as_deref()
        .unwrap_or("auto")
        .trim()
        .to_lowercase();
    let vendor_mode = match req_vendor.as_str() {
        "auto" | "intel_hybrid" | "intel_standard" | "amd_ryzen" | "generic_vm" => req_vendor,
        _ => "auto".to_string(),
    };

    let effective_arch = if vendor_mode == "auto" {
        topo.recommended_vendor_profile.clone()
    } else {
        vendor_mode.clone()
    };

    let req_perf = config
        .performance_mode
        .as_deref()
        .unwrap_or("balanced")
        .trim()
        .to_lowercase();
    let performance_mode = match req_perf.as_str() {
        "quiet" | "balanced" | "turbo" | "strict_fair" | "custom" => req_perf,
        _ => "balanced".to_string(),
    };

    let pin_affinity = effective_arch != "generic_vm";
    let ordered_all = build_ordered_candidates(&topo, &effective_arch);

    // Reserve OS/Node cores (Core 0 & Core 1 on >=4 threads, Core 0 on >=2 threads)
    let reserved_os: HashSet<usize> = if total >= 4 {
        [0usize, 1usize].into_iter().collect()
    } else if total >= 2 {
        [0usize].into_iter().collect()
    } else {
        HashSet::new()
    };

    let non_os_ordered: Vec<usize> = ordered_all
        .iter()
        .copied()
        .filter(|c| !reserved_os.contains(c))
        .collect();

    let e_core_set: HashSet<usize> = topo.e_cores.iter().map(|&c| c as usize).collect();

    let (judge_cores, compile_concurrency, compile_cores, default_queue_conc): (
        Vec<usize>,
        usize,
        Vec<usize>,
        usize,
    ) = match performance_mode.as_str() {
        "quiet" => {
            let target = ((total as f64 * 0.40).round() as usize)
                .clamp(1, total.saturating_sub(reserved_os.len()).max(1));
            let mut pool_src = if effective_arch == "intel_hybrid" && !topo.p_cores.is_empty() {
                topo.p_cores
                    .iter()
                    .map(|&c| c as usize)
                    .filter(|c| !reserved_os.contains(c))
                    .collect::<Vec<_>>()
            } else {
                non_os_ordered.clone()
            };
            if pool_src.is_empty() {
                pool_src = ordered_all.clone();
            }
            let selected: Vec<usize> = pool_src.into_iter().take(target).collect();
            let comp_lim = if total >= 8 { 2 } else { 1 };
            let comp_cores: Vec<usize> = if effective_arch == "intel_hybrid" && !topo.e_cores.is_empty() {
                topo.e_cores.iter().map(|&c| c as usize).collect()
            } else {
                Vec::new()
            };
            let q_conc = (selected.len() / 2).clamp(2, 4).min(total);
            (selected, comp_lim, comp_cores, q_conc)
        }
        "turbo" => {
            let turbo_reserved: HashSet<usize> = if total >= 4 {
                [0usize].into_iter().collect()
            } else {
                HashSet::new()
            };
            let mut selected: Vec<usize> = if effective_arch == "intel_hybrid" && !topo.p_cores.is_empty() {
                // On Intel Hybrid Turbo: prioritize all non-0 P-cores + half E-cores if needed, while keeping E-cores for g++
                let mut p_only: Vec<usize> = topo
                    .p_cores
                    .iter()
                    .map(|&c| c as usize)
                    .filter(|c| !turbo_reserved.contains(c))
                    .collect();
                if p_only.is_empty() {
                    p_only = ordered_all
                        .iter()
                        .copied()
                        .filter(|c| !turbo_reserved.contains(c))
                        .collect();
                }
                p_only
            } else {
                ordered_all
                    .iter()
                    .copied()
                    .filter(|c| !turbo_reserved.contains(c))
                    .collect()
            };
            if selected.is_empty() {
                selected.push(0);
            }
            let comp_cores: Vec<usize> = if effective_arch == "intel_hybrid" && !topo.e_cores.is_empty() {
                topo.e_cores.iter().map(|&c| c as usize).collect()
            } else {
                Vec::new()
            };
            let comp_lim = if !comp_cores.is_empty() {
                comp_cores.len().clamp(2, 12)
            } else {
                (total * 3 / 4).clamp(2, 12)
            };
            let q_conc = selected.len().clamp(4, 16);
            (selected, comp_lim, comp_cores, q_conc)
        }
        "strict_fair" => {
            // Strictly 1 thread per physical P-core: NO SMT/HT siblings, NO E-cores!
            let mut primary_p_cores: Vec<usize> = topo
                .smt_pairs
                .iter()
                .filter_map(|pair| pair.first().map(|&c| c as usize))
                .filter(|c| !e_core_set.contains(c))
                .collect();
            if primary_p_cores.len() >= 2 {
                // Reserve physical core 0 for OS/Node & g++ so judge cores experience zero OS/compiler jitter
                primary_p_cores.retain(|&c| c != 0);
            }
            if primary_p_cores.is_empty() {
                primary_p_cores.push(0);
            }
            let comp_cores: Vec<usize> = if !topo.e_cores.is_empty() {
                topo.e_cores.iter().map(|&c| c as usize).collect()
            } else if total >= 2 {
                topo.smt_pairs
                    .first()
                    .map(|pair| pair.iter().map(|&c| c as usize).collect())
                    .unwrap_or_else(|| vec![0])
            } else {
                Vec::new()
            };
            let comp_lim = 2.min(total);
            let q_conc = primary_p_cores.len().clamp(1, 8);
            (primary_p_cores, comp_lim, comp_cores, q_conc)
        }
        "custom" => {
            let default_workers = non_os_ordered.len().max(1);
            let target_workers = config
                .judge_workers
                .map(|w| (w as usize).clamp(1, total))
                .unwrap_or(default_workers);

            let mut candidate_pool = non_os_ordered.clone();
            for &c in &ordered_all {
                if !candidate_pool.contains(&c) {
                    candidate_pool.push(c);
                }
            }
            let selected: Vec<usize> = candidate_pool.into_iter().take(target_workers).collect();
            let comp_lim = config
                .compile_concurrency
                .map(|c| (c as usize).clamp(1, total))
                .unwrap_or_else(|| (total / 4).clamp(1, 6));
            let comp_cores: Vec<usize> = if effective_arch == "intel_hybrid" && !topo.e_cores.is_empty() {
                topo.e_cores.iter().map(|&c| c as usize).collect()
            } else {
                Vec::new()
            };
            let q_conc = (selected.len() / 2).clamp(2, 16);
            (selected, comp_lim, comp_cores, q_conc)
        }
        _ => {
            // "balanced" (Default)
            let mut selected: Vec<usize> = if effective_arch == "intel_hybrid" && !topo.p_cores.is_empty() {
                let mut p_non_os: Vec<usize> = topo
                    .p_cores
                    .iter()
                    .map(|&c| c as usize)
                    .filter(|c| !reserved_os.contains(c))
                    .collect();
                if p_non_os.is_empty() {
                    p_non_os = topo.p_cores.iter().map(|&c| c as usize).collect();
                }
                p_non_os
            } else if !non_os_ordered.is_empty() {
                non_os_ordered.clone()
            } else {
                vec![0]
            };
            if selected.is_empty() {
                selected.push(0);
            }
            let comp_cores: Vec<usize> = if effective_arch == "intel_hybrid" && !topo.e_cores.is_empty() {
                topo.e_cores.iter().map(|&c| c as usize).collect()
            } else {
                Vec::new()
            };
            let comp_lim = if total >= 8 {
                (total / 4).clamp(2, 6)
            } else {
                (total / 2).clamp(1, 4)
            };
            let q_conc = (selected.len() / 2).clamp(4, 8).min(total);
            (selected, comp_lim, comp_cores, q_conc)
        }
    };

    let final_compile_concurrency = if performance_mode != "custom" {
        config
            .compile_concurrency
            .map(|c| (c as usize).clamp(1, total))
            .unwrap_or(compile_concurrency)
    } else {
        compile_concurrency
    };

    let recommended_queue_concurrency = config
        .queue_concurrency
        .map(|q| (q as usize).clamp(1, 64))
        .unwrap_or(default_queue_conc);

    let (tx, rx) = channel(judge_cores.len().max(1));
    for &c in &judge_cores {
        let _ = tx.try_send(c);
    }

    let compile_affinity_mask = if pin_affinity && !compile_cores.is_empty() {
        cores_to_affinity_mask(&compile_cores)
    } else {
        None
    };

    let status = CpuProfileStatus {
        vendor_mode,
        effective_architecture: effective_arch,
        performance_mode,
        pin_affinity,
        total_cpus: total as u32,
        judge_workers: judge_cores.len() as u32,
        judge_cores: judge_cores.iter().map(|&c| c as u32).collect(),
        compile_concurrency: final_compile_concurrency as u32,
        compile_cores: compile_cores.iter().map(|&c| c as u32).collect(),
        recommended_queue_concurrency: recommended_queue_concurrency as u32,
        applied_at: iso_timestamp_now(),
    };

    let cpu_pool = Arc::new(JudgeCpuPool {
        sender: tx,
        receiver: Mutex::new(rx),
        total_cpus: total,
        judge_cores,
        pin_affinity,
    });

    let compile_pool = Arc::new(CompilePool {
        semaphore: Arc::new(Semaphore::new(final_compile_concurrency)),
        max_compiles: final_compile_concurrency,
        compile_cores,
        affinity_mask: compile_affinity_mask,
    });

    ActiveProfileState {
        cpu_pool,
        compile_pool,
        status,
    }
}

fn ensure_active_state() -> &'static RwLock<ActiveProfileState> {
    ACTIVE_STATE.get_or_init(|| {
        let initial = build_profile_state(&CpuProfileConfig::default());
        println!(
            "⚡ [Judge CpuPool]: Khởi tạo Pool chấm bài ({}/{}): {} workers ({:?}) / tổng {} logic CPUs (pinAffinity={})",
            initial.status.effective_architecture,
            initial.status.performance_mode,
            initial.status.judge_workers,
            initial.status.judge_cores,
            initial.status.total_cpus,
            initial.status.pin_affinity
        );
        println!(
            "🔨 [Compile Semaphore]: Giới hạn tối đa {} tiến trình g++.exe chạy đồng thời",
            initial.compile_pool.max_compiles
        );
        RwLock::new(initial)
    })
}

pub fn get_cpu_pool() -> Arc<JudgeCpuPool> {
    let lock = ensure_active_state();
    lock.read()
        .expect("JudgeCpuPool RwLock poisoned")
        .cpu_pool
        .clone()
}

pub fn get_cpu_profile_status() -> CpuProfileStatus {
    let lock = ensure_active_state();
    lock.read()
        .expect("JudgeCpuPool RwLock poisoned")
        .status
        .clone()
}

pub fn configure_cpu_profile(config: CpuProfileConfig) -> CpuProfileStatus {
    let next_state = build_profile_state(&config);
    let status = next_state.status.clone();
    let lock = ensure_active_state();
    {
        let mut guard = lock.write().expect("JudgeCpuPool RwLock poisoned");
        *guard = next_state;
    }
    println!(
        "🔥 [Judge CpuPool Hot-Swap]: Áp dụng cấu hình ({}/{}) -> {} workers ({:?}), compile={}, pinAffinity={}",
        status.effective_architecture,
        status.performance_mode,
        status.judge_workers,
        status.judge_cores,
        status.compile_concurrency,
        status.pin_affinity
    );
    status
}

pub async fn acquire_core() -> CoreGuard {
    let pool = get_cpu_pool();
    let mut rx = pool.receiver.lock().await;
    let core_id = rx.recv().await.unwrap_or(0);
    CoreGuard {
        core_id,
        pin_affinity: pool.pin_affinity,
        sender: pool.sender.clone(),
    }
}

pub async fn acquire_compile_slot() -> Result<CompileGuard, String> {
    let compile_pool = {
        let lock = ensure_active_state();
        lock.read()
            .expect("CompilePool RwLock poisoned")
            .compile_pool
            .clone()
    };
    let permit = compile_pool
        .semaphore
        .clone()
        .acquire_owned()
        .await
        .map_err(|e| format!("Lỗi Semaphore biên dịch: {}", e))?;
    Ok(CompileGuard {
        _permit: permit,
        affinity_mask: compile_pool.affinity_mask,
    })
}
