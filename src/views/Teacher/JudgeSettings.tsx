const ROADMAP_TOPICS_LIST = [
  { id: 'topic-1', title: 'Khái niệm biến & Nhập/Xuất cơ bản (Phase 0)' },
  { id: 'topic-2', title: 'Cấu trúc rẽ nhánh if-else (Phase 0)' },
  { id: 'topic-3', title: 'Vòng lặp cơ bản for/while (Phase 0)' },
  { id: 'topic-4', title: 'Lý thuyết số cơ bản & Toán nhập môn (Phase 1)' },
  { id: 'topic-5', title: 'Mảng 1 chiều & Đếm phân phối (Phase 2)' },
  { id: 'topic-6', title: 'Mảng cộng dồn Prefix Sum (Phase 2)' },
  { id: 'topic-7', title: 'Mảng 2 chiều & Ma trận (Phase 2)' },
  { id: 'topic-8', title: 'Xử lý chuỗi ký tự cơ bản (Phase 2)' },
  { id: 'topic-9', title: 'Thuật toán sắp xếp & Tìm kiếm (Phase 3)' },
  { id: 'topic-10', title: 'Hai con trỏ & Sliding Window (Phase 3)' },
  { id: 'topic-11', title: 'Thuật toán tham lam Greedy (Phase 3)' },
  { id: 'topic-12', title: 'Đệ quy & Quay lui Backtracking (Phase 4)' },
  { id: 'topic-13', title: 'Cấu trúc dữ liệu Vector, Stack, Queue, Set, Map (Phase 5)' },
  { id: 'topic-14', title: 'Chặt nhị phân kết quả & Sàng số nguyên tố (Phase 6)' },
  { id: 'topic-15', title: 'Quy hoạch động 1 chiều cơ bản (Phase 7)' },
  { id: 'topic-16', title: 'Quy hoạch động Balo & Dãy con tăng dài nhất (Phase 7)' },
  { id: 'topic-17', title: 'Quy hoạch động trên lưới & Tiling (Phase 7)' },
  { id: 'topic-18', title: 'Đồ thị cơ bản BFS / DFS & Đường đi ngắn nhất (Phase 8)' },
  { id: 'topic-19', title: 'Cây khung nhỏ nhất MST (Phase 8)' },
  { id: 'topic-20', title: 'Cấu trúc dữ liệu nâng cao Segment Tree (Phase 9)' }
];

import React, { useState, useEffect, useRef } from 'react';
import { apiFetch, downloadAuthenticatedFile, getAccessToken } from '../../lib/api';
import { DiagnosticsInfo } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import {
  Server,
  Cpu,
  Settings,
  RefreshCw,
  Save,
  CheckCircle,
  AlertTriangle,
  ArrowUpCircle,
  FolderOpen,
  UploadCloud,
  ShieldAlert,
  Globe,
  Database,
  FileUp,
  ChevronDown,
  ChevronUp,
  Loader2,
  Zap,
  Download,
  RotateCcw,
  HardDrive,
  Palette,
  ArrowRight,
  ShieldCheck,
  X
} from 'lucide-react';

type CpuVendorMode = 'auto' | 'intel_hybrid' | 'intel_standard' | 'amd_ryzen' | 'generic_vm';
type CpuPerformanceMode = 'quiet' | 'balanced' | 'turbo' | 'strict_fair' | 'custom';
type SchoolThemeMode = 'dark' | 'light' | 'cozy' | 'custom';

const SCHOOL_THEME_OPTIONS: Array<{ value: SchoolThemeMode; label: string; hint: string }> = [
  { value: 'dark', label: '🌙 Tối (Dark)', hint: 'Giao diện tối tập trung mặc định' },
  { value: 'light', label: '☀️ Sáng (Light)', hint: 'Nền sáng tương phản cao phòng học' },
  { value: 'cozy', label: '🌸 Pastel Bento', hint: 'Sổ tay ấm áp, dịu mắt cho học sinh' },
  { value: 'custom', label: '🎨 Custom Trường', hint: 'Bảng màu nhận diện riêng toàn trường' }
];

interface BackupItemDto {
  fileName: string;
  sizeBytes: number;
  sizeMB: number;
  createdAt: string;
  isAuto: boolean;
}

interface StorageBreakdownDto {
  dbBytes: number;
  workspacesBytes: number;
  workspacesStudentCount: number;
  testcasesBytes: number;
  uploadsBytes: number;
  backupsBytes: number;
  updatesBytes: number;
  totalBytes: number;
}

interface StorageInfoDto {
  dataDir: string;
  defaultDataDir?: string;
  customDataDir?: string | null;
  isCustomActive: boolean;
  fallbackWarning?: string | null;
  disk: {
    freeBytes: number | null;
    totalBytes: number | null;
    writable?: boolean;
  };
  breakdown: StorageBreakdownDto;
  limits: {
    maxWorkspaceBytes: number;
    maxProjects: number;
    maxFilesPerProject: number;
    maxFileBytes: number;
  };
}

interface PickedDataDirProbe {
  path: string;
  writable: boolean;
  validTarget: boolean;
  freeBytes: number | null;
  totalBytes: number | null;
  error?: string;
}

function formatStorageBytes(bytes?: number | null): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  const digits = idx >= 3 ? 2 : idx >= 2 ? 1 : 0;
  return `${val.toFixed(digits)} ${units[idx]}`;
}

const CPU_VENDOR_OPTIONS: Array<{ value: CpuVendorMode; label: string; hint: string }> = [
  { value: 'auto', label: '✨ Tự động', hint: 'Nhận diện tự động theo CPU máy chủ' },
  { value: 'intel_hybrid', label: '⚡ Intel Hybrid', hint: 'Chấm trên P-Core, biên dịch g++ trên E-Core' },
  { value: 'intel_standard', label: '🔷 Intel Standard', hint: 'Ưu tiên nhân vật lý chính trước luồng HT' },
  { value: 'amd_ryzen', label: '🔥 AMD Ryzen', hint: 'Nhóm luồng theo cụm L3 Cache / CCD & SMT' },
  { value: 'generic_vm', label: '☁️ Máy ảo / VPS', hint: 'Tắt ép Affinity cứng, tối ưu ổn định máy ảo' }
];

const CPU_PERF_OPTIONS: Array<{ value: CpuPerformanceMode; label: string; hint: string }> = [
  { value: 'quiet', label: '🌿 Êm ái', hint: 'Dạy học / Laptop mát êm (~40% tài nguyên)' },
  { value: 'balanced', label: '⚖️ Cân bằng', hint: 'Mặc định ổn định, chừa nhân cho Hệ điều hành' },
  { value: 'turbo', label: '🚀 Cực đại', hint: 'Tối đa thông lượng cho 100–200 bài nộp dồn dập' },
  { value: 'strict_fair', label: '🎯 Công bằng HSG', hint: '1 luồng / 1 nhân vật lý, thời gian chấm đồng đều ms' },
  { value: 'custom', label: '⚙️ Tùy chỉnh', hint: 'Tự chỉ định số luồng chấm, g++ và hàng đợi' }
];

function formatArchitectureBadge(arch?: string): string {
  switch (arch) {
    case 'intel_hybrid': return 'Intel Hybrid (P/E-Core)';
    case 'intel_standard': return 'Intel Standard';
    case 'amd_ryzen': return 'AMD Ryzen (CCD/L3)';
    case 'generic_vm': return 'Generic / VM';
    default: return arch || 'Đang dò...';
  }
}

export const JudgeSettings: React.FC = () => {
  const { serverUrl } = useNetwork();
  const [diag, setDiag] = useState<DiagnosticsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [compilerPath, setCompilerPath] = useState('');
  const [serverName, setServerName] = useState('');
  const [contestMode, setContestMode] = useState(false);
  const [freezeScoreboard, setFreezeScoreboard] = useState(false);
  const [submissionMode, setSubmissionMode] = useState<'direct' | 'batch'>('direct');
  const [submissionsClosed, setSubmissionsClosed] = useState(false);
  const [deviceRegistrationEnabled, setDeviceRegistrationEnabled] = useState(false);
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [deviceListInfo, setDeviceListInfo] = useState<{ totalRegistered: number; duplicateCount: number; unreliableCount: number; devices: any[] } | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const fetchRegisteredDevices = async () => {
    setLoadingDevices(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/registered-devices`);
      if (res.ok) {
        const data = await res.json();
        setDeviceListInfo(data);
      }
    } catch (e) {} finally {
      setLoadingDevices(false);
    }
  };

  const handleResetSingleDevice = (userId: string, name: string) => {
    setConfirmDialog({
      title: 'Xác nhận đặt lại máy',
      message: `Xác nhận ĐẶT LẠI MÁY cho "${name}"?\n\nDữ liệu mã phần cứng và MachineGuid đã lưu sẽ bị xóa để học sinh đăng ký máy mới.`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/users/${userId}/reset-device`, { method: 'POST' });
        if (res.ok) {
          showToast('success', `Đã đặt lại máy cho "${name}".`);
          fetchRegisteredDevices();
        } else {
          const body = await res.json().catch(() => ({}));
          showToast('error', `Lỗi: ${body.error || 'Không thể đặt lại máy'}`);
        }
      }
    });
  };
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Toast & in-app confirmation modal states
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const showToast = (type: 'success' | 'error', message: string) => setToast({ type, message });

  useEffect(() => {
    if (!showDeviceModal && !confirmDialog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDialog && !confirmBusy) {
        setConfirmDialog(null);
      } else if (showDeviceModal) {
        setShowDeviceModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showDeviceModal, confirmDialog, confirmBusy]);

  // Auto-Update State
  const [currentAppVersion, setCurrentAppVersion] = useState<string>('2.1.3');
  const [updateServerInfo, setUpdateServerInfo] = useState<any>(null);
  const [publishMessage, setPublishMessage] = useState<string>('');
  const [tunnelCompatStatus, setTunnelCompatStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [verifyingTunnelCompat, setVerifyingTunnelCompat] = useState<boolean>(false);
  const [customUpdatesDirInput, setCustomUpdatesDirInput] = useState<string>('');
  const [savingUpdatesDir, setSavingUpdatesDir] = useState<boolean>(false);
  const [uploadingUpdatePct, setUploadingUpdatePct] = useState<number | null>(null);
  const [broadcastingUpdate, setBroadcastingUpdate] = useState<boolean>(false);
  const updateFileInputRef = useRef<HTMLInputElement | null>(null);

  // Docker PostgreSQL / SQL Dump -> SQLite Migration State
  const [pgDetectLoading, setPgDetectLoading] = useState<boolean>(false);
  const [pgDetectInfo, setPgDetectInfo] = useState<any>(null);
  const [showPgConfig, setShowPgConfig] = useState<boolean>(false);
  const [pgHost, setPgHost] = useState<string>('127.0.0.1');
  const [pgPort, setPgPort] = useState<string>('5432');
  const [pgDatabase, setPgDatabase] = useState<string>('chaucaojudge');
  const [pgUser, setPgUser] = useState<string>('chaucaojudge_admin');
  const [pgPassword, setPgPassword] = useState<string>('');
  const [migratingData, setMigratingData] = useState<boolean>(false);
  const [migrationStatus, setMigrationStatus] = useState<{ ok: boolean; title: string; details: string } | null>(null);
  const [autoSyncRoadmapAfterMigration, setAutoSyncRoadmapAfterMigration] = useState<boolean>(true);
  const [syncingRoadmap, setSyncingRoadmap] = useState<boolean>(false);
  const sqlFileInputRef = useRef<HTMLInputElement | null>(null);

  // CPU Profile & Hot-Apply Performance State
  const [cpuProfileData, setCpuProfileData] = useState<any>(null);
  const [cpuLoading, setCpuLoading] = useState<boolean>(false);
  const [cpuApplying, setCpuApplying] = useState<boolean>(false);
  const [cpuVendorMode, setCpuVendorMode] = useState<CpuVendorMode>('auto');
  const [cpuPerformanceMode, setCpuPerformanceMode] = useState<CpuPerformanceMode>('balanced');
  const [customJudgeWorkers, setCustomJudgeWorkers] = useState<string>('');
  const [customCompileLimit, setCustomCompileLimit] = useState<string>('');
  const [customQueueConcurrency, setCustomQueueConcurrency] = useState<string>('');
  const [showCpuAdvanced, setShowCpuAdvanced] = useState<boolean>(false);
  const [cpuStatusMsg, setCpuStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Custom Data Directory & Server Storage Manager State (2TB-ready disk workspaces)
  const [storageInfo, setStorageInfo] = useState<StorageInfoDto | null>(null);
  const [storageLoading, setStorageLoading] = useState<boolean>(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [pickedTargetProbe, setPickedTargetProbe] = useState<PickedDataDirProbe | null>(null);
  const [pickingDataDir, setPickingDataDir] = useState<boolean>(false);
  const [showMigrateModal, setShowMigrateModal] = useState<boolean>(false);
  const [migratingDataDir, setMigratingDataDir] = useState<boolean>(false);
  const [migrateFeedback, setMigrateFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // SQLite Online Auto-Backup & Restore State
  const [backupsList, setBackupsList] = useState<BackupItemDto[]>([]);
  const [backupsMeta, setBackupsMeta] = useState<{ backupsDir: string; maxRetention: number; autoIntervalHours: number; lastBackupAt: string | null }>({
    backupsDir: 'data/backups',
    maxRetention: 7,
    autoIntervalHours: 6,
    lastBackupAt: null
  });
  const [backupsLoading, setBackupsLoading] = useState<boolean>(false);
  const [backupCreating, setBackupCreating] = useState<boolean>(false);
  const [backupRestoring, setBackupRestoring] = useState<boolean>(false);
  const [pendingRestoreTarget, setPendingRestoreTarget] = useState<
    | { kind: 'listed'; fileName: string; sizeMB: number }
    | { kind: 'upload'; fileName: string; sizeMB: number; fileBase64: string }
    | null
  >(null);
  const [backupFeedback, setBackupFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const externalDbInputRef = useRef<HTMLInputElement | null>(null);

  // School Global Theme & Custom Theme Policy State (Admin)
  const [schoolDefaultTheme, setSchoolDefaultTheme] = useState<SchoolThemeMode>('dark');
  const [schoolCustomTheme, setSchoolCustomTheme] = useState<any>(null);
  const [allowStudentCustomTheme, setAllowStudentCustomTheme] = useState<boolean>(true);
  const [schoolThemeSaving, setSchoolThemeSaving] = useState<boolean>(false);
  const [schoolThemeFeedback, setSchoolThemeFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Anti-Rote Config States
  const [antiRoteStartDate, setAntiRoteStartDate] = useState('2026-10-24');
  const [canonicalHashRatio, setCanonicalHashRatio] = useState(0.30);
  const [minTokenThreshold, setMinTokenThreshold] = useState(25);
  const [consecutiveFails, setConsecutiveFails] = useState(8);
  const [inactivityDays, setInactivityDays] = useState(7);
  const [antiRoteSavedSuccess, setAntiRoteSavedSuccess] = useState(false);
  const [topicAntiRoteEnabled, setTopicAntiRoteEnabled] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchDiagnostics();
    fetchCpuProfile();
    fetchStorageInfo();
    fetchBackups();
    fetchSchoolThemePolicy();
    fetchUpdateInfo();
    fetchAntiRoteConfig();
    detectDockerPostgres(false);
    if ((window as any).electronAPI?.getAppVersion) {
      (window as any).electronAPI.getAppVersion().then((v: string) => setCurrentAppVersion(v));
    }
  }, [serverUrl]);

  useEffect(() => {
    const onSchoolThemeUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || typeof detail !== 'object') return;
      if (detail.schoolDefaultTheme) setSchoolDefaultTheme(detail.schoolDefaultTheme);
      if ('schoolCustomTheme' in detail) setSchoolCustomTheme(detail.schoolCustomTheme ?? null);
      if (typeof detail.allowStudentCustomTheme === 'boolean') {
        setAllowStudentCustomTheme(detail.allowStudentCustomTheme);
      }
    };
    window.addEventListener('schooljudge:school-theme-updated', onSchoolThemeUpdated);
    return () => window.removeEventListener('schooljudge:school-theme-updated', onSchoolThemeUpdated);
  }, []);

  const fetchSchoolThemePolicy = async () => {
    if (!serverUrl) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/theme/config`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.schoolDefaultTheme) setSchoolDefaultTheme(data.schoolDefaultTheme);
        setSchoolCustomTheme(data.schoolCustomTheme ?? null);
        if (typeof data.allowStudentCustomTheme === 'boolean') {
          setAllowStudentCustomTheme(data.allowStudentCustomTheme);
        }
      }
    } catch {
      // Ignore offline/initial transient errors
    }
  };

  const saveSchoolThemePolicy = async (
    patch: { schoolDefaultTheme?: SchoolThemeMode; schoolCustomTheme?: any; allowStudentCustomTheme?: boolean },
    successMessage?: string
  ) => {
    if (!serverUrl || schoolThemeSaving) return;
    setSchoolThemeSaving(true);
    setSchoolThemeFeedback(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/theme/school`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        const updated = data.schoolTheme || data;
        if (updated.schoolDefaultTheme) setSchoolDefaultTheme(updated.schoolDefaultTheme);
        if ('schoolCustomTheme' in updated) setSchoolCustomTheme(updated.schoolCustomTheme ?? null);
        if (typeof updated.allowStudentCustomTheme === 'boolean') {
          setAllowStudentCustomTheme(updated.allowStudentCustomTheme);
        }
        window.dispatchEvent(new CustomEvent('schooljudge:school-theme-updated', { detail: updated }));
        setSchoolThemeFeedback({
          ok: true,
          text: successMessage || 'Đã lưu và đồng bộ giao diện toàn trường tới mọi máy trạm đang kết nối!'
        });
      } else {
        setSchoolThemeFeedback({
          ok: false,
          text: data?.error || `Không thể lưu cấu hình giao diện trường (HTTP ${res.status}).`
        });
      }
    } catch (err: any) {
      setSchoolThemeFeedback({
        ok: false,
        text: err.message || 'Lỗi kết nối khi cập nhật giao diện toàn trường.'
      });
    } finally {
      setSchoolThemeSaving(false);
    }
  };

  const handleOpenAdminThemeStudio = () => {
    window.dispatchEvent(new CustomEvent('schooljudge-open-theme-studio', { detail: { tab: 'admin' } }));
  };

  const handleSelectSchoolDefaultTheme = (mode: SchoolThemeMode) => {
    if (mode === 'custom' && !schoolCustomTheme) {
      handleOpenAdminThemeStudio();
      setSchoolThemeFeedback({
        ok: true,
        text: 'Đang mở Studio Tùy Chỉnh Theme Trường — hãy thiết kế bảng màu và bấm "Lưu & Áp dụng làm Theme Toàn Trường".'
      });
      return;
    }
    saveSchoolThemePolicy(
      { schoolDefaultTheme: mode },
      `Đã đặt giao diện mặc định toàn trường thành "${SCHOOL_THEME_OPTIONS.find((o) => o.value === mode)?.label || mode}".`
    );
  };

  const fetchCpuProfile = async (explicitRefresh = false) => {
    if (!serverUrl) return;
    setCpuLoading(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/cpu-profile`, explicitRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : {});
      if (res.ok) {
        const data = await res.json();
        setCpuProfileData(data);
        const saved = data.savedSettings || {};
        if (saved.cpuVendorMode) setCpuVendorMode(saved.cpuVendorMode);
        if (saved.cpuPerformanceMode) {
          setCpuPerformanceMode(saved.cpuPerformanceMode);
          if (saved.cpuPerformanceMode === 'custom') setShowCpuAdvanced(true);
        }
        setCustomJudgeWorkers(saved.cpuCustomJudgeWorkers != null ? String(saved.cpuCustomJudgeWorkers) : '');
        setCustomCompileLimit(saved.cpuCustomCompileLimit != null ? String(saved.cpuCustomCompileLimit) : '');
        setCustomQueueConcurrency(saved.cpuCustomQueueConcurrency != null ? String(saved.cpuCustomQueueConcurrency) : '');
      }
    } catch {
      // Non-fatal during initial boot
    } finally {
      setCpuLoading(false);
    }
  };

  const handleHotApplyCpuProfile = async () => {
    if (cpuApplying) return;
    setCpuApplying(true);
    setCpuStatusMsg(null);
    try {
      const parsePositiveOrNull = (val: string) => {
        const trimmed = val.trim();
        if (!trimmed) return null;
        const n = Number(trimmed);
        return Number.isFinite(n) ? Math.round(n) : trimmed;
      };
      const payload = {
        cpuVendorMode,
        cpuPerformanceMode,
        cpuCustomJudgeWorkers: parsePositiveOrNull(customJudgeWorkers),
        cpuCustomCompileLimit: parsePositiveOrNull(customCompileLimit),
        cpuCustomQueueConcurrency: parsePositiveOrNull(customQueueConcurrency)
      };
      const res = await apiFetch(`${serverUrl}/api/system/cpu-profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setCpuProfileData(data);
        const prof = data.activeProfile || {};
        const coreList = Array.isArray(prof.judgeCores) ? prof.judgeCores.join(', ') : '';
        setCpuStatusMsg({
          ok: true,
          text: `Đã áp dụng nóng thành công (không cần khởi động lại): ${prof.judgeWorkers ?? '-'} luồng chấm [Cores: ${coreList || 'auto'}] • g++ tối đa ${prof.compileConcurrency ?? '-'} • Hàng đợi đồng thời ${data.queueStats?.maxConcurrent ?? prof.recommendedQueueConcurrency ?? '-'}.`
        });
      } else {
        setCpuStatusMsg({
          ok: false,
          text: data?.error || `Không thể áp dụng cấu hình CPU (HTTP ${res.status}).`
        });
      }
    } catch (err: any) {
      setCpuStatusMsg({
        ok: false,
        text: err.message || 'Lỗi kết nối máy chủ khi áp dụng cấu hình CPU.'
      });
    } finally {
      setCpuApplying(false);
    }
  };

  useEffect(() => {
    if (!showMigrateModal) return;
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !migratingDataDir) {
        setShowMigrateModal(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showMigrateModal, migratingDataDir]);

  const fetchStorageInfo = async (explicitRefresh = false) => {
    setStorageLoading(true);
    setStorageError(null);
    try {
      const electronApi = (window as any).electronAPI;
      const [ipcRes, httpRes] = await Promise.all([
        electronApi?.getStorageInfo
          ? Promise.resolve(electronApi.getStorageInfo()).catch(() => null)
          : Promise.resolve(null),
        serverUrl
          ? apiFetch(
              `${serverUrl}/api/system/storage-info`,
              explicitRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : {}
            )
              .then(async (r) => (r.ok ? r.json().catch(() => null) : null))
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      const ipcData = ipcRes && ipcRes.success ? ipcRes : null;
      const apiData = httpRes && httpRes.ok ? httpRes : null;

      if (!ipcData && !apiData) {
        setStorageError('Không thể tải thông tin thư mục lưu trữ máy chủ.');
        return;
      }

      const dataDir = String(ipcData?.dataDir || apiData?.dataDir || '');
      const breakdownSource = ipcData?.breakdown || apiData?.breakdown || {};
      const diskSource = ipcData?.disk || apiData?.disk || {};
      const limitsSource = apiData?.limits || {};

      setStorageInfo({
        dataDir,
        defaultDataDir: ipcData?.defaultDataDir,
        customDataDir: ipcData?.customDataDir ?? null,
        isCustomActive: Boolean(ipcData?.isCustomActive),
        fallbackWarning: ipcData?.fallbackWarning ?? null,
        disk: {
          freeBytes: typeof diskSource.freeBytes === 'number' ? diskSource.freeBytes : null,
          totalBytes: typeof diskSource.totalBytes === 'number' ? diskSource.totalBytes : null,
          writable: typeof diskSource.writable === 'boolean' ? diskSource.writable : undefined,
        },
        breakdown: {
          dbBytes: Number(breakdownSource.dbBytes) || 0,
          workspacesBytes: Number(breakdownSource.workspacesBytes) || 0,
          workspacesStudentCount: Number(breakdownSource.workspacesStudentCount) || 0,
          testcasesBytes: Number(breakdownSource.testcasesBytes) || 0,
          uploadsBytes: Number(breakdownSource.uploadsBytes) || 0,
          backupsBytes: Number(breakdownSource.backupsBytes) || 0,
          updatesBytes: Number(breakdownSource.updatesBytes) || 0,
          totalBytes: Number(breakdownSource.totalBytes) || 0,
        },
        limits: {
          maxWorkspaceBytes: Number(limitsSource.maxWorkspaceBytes) || 50 * 1024 * 1024,
          maxProjects: Number(limitsSource.maxProjects) || 100,
          maxFilesPerProject: Number(limitsSource.maxFilesPerProject) || 100,
          maxFileBytes: Number(limitsSource.maxFileBytes) || 5 * 1024 * 1024,
        },
      });
    } catch (err: any) {
      setStorageError(err?.message || 'Lỗi khi kiểm tra dung lượng lưu trữ.');
    } finally {
      setStorageLoading(false);
    }
  };

  const handleOpenDataDirectory = async () => {
    const electronApi = (window as any).electronAPI;
    if (!electronApi?.openDataDirectory) return;
    try {
      const res = await electronApi.openDataDirectory();
      if (res && res.success === false && res.error) {
        setMigrateFeedback({ ok: false, text: res.error });
      }
    } catch (err: any) {
      setMigrateFeedback({ ok: false, text: err?.message || 'Không thể mở thư mục dữ liệu.' });
    }
  };

  const handlePickDataDirectory = async () => {
    const electronApi = (window as any).electronAPI;
    if (!electronApi?.pickDataDirectory || pickingDataDir) return;
    setPickingDataDir(true);
    setMigrateFeedback(null);
    try {
      const res = await electronApi.pickDataDirectory();
      if (!res || res.canceled || !res.path) return;
      let probe: PickedDataDirProbe = {
        path: String(res.path),
        writable: Boolean(res.writable),
        validTarget: res.validTarget !== undefined ? Boolean(res.validTarget) : Boolean(res.writable && !res.error),
        freeBytes: typeof res.freeBytes === 'number' ? res.freeBytes : null,
        totalBytes: typeof res.totalBytes === 'number' ? res.totalBytes : null,
        error: res.error,
      };
      if (res.validTarget === undefined && electronApi.probeDataDirectory) {
        const probed = await electronApi.probeDataDirectory(probe.path).catch(() => null);
        if (probed) {
          probe = {
            path: probe.path,
            writable: Boolean(probed.writable),
            validTarget: probed.validTarget !== undefined ? Boolean(probed.validTarget) : Boolean(probed.ok && probed.writable),
            freeBytes: typeof probed.freeBytes === 'number' ? probed.freeBytes : probe.freeBytes,
            totalBytes: typeof probed.totalBytes === 'number' ? probed.totalBytes : probe.totalBytes,
            error: probed.error || probe.error,
          };
        }
      }
      setPickedTargetProbe(probe);
    } catch (err: any) {
      setMigrateFeedback({ ok: false, text: err?.message || 'Không thể chọn thư mục đích.' });
    } finally {
      setPickingDataDir(false);
    }
  };

  const handleConfirmMigrateDataDir = async () => {
    const electronApi = (window as any).electronAPI;
    if (!electronApi?.migrateDataDirectory || !pickedTargetProbe?.path || migratingDataDir) return;
    setMigratingDataDir(true);
    setMigrateFeedback(null);
    try {
      const res = await electronApi.migrateDataDirectory(pickedTargetProbe.path);
      if (res && res.success) {
        setShowMigrateModal(false);
        setMigrateFeedback({
          ok: true,
          text: res.relaunching
            ? `Đã sao chép & xác thực SHA-256 thành công (${res.copiedFiles ?? 0} tệp). Ứng dụng đang tự khởi động lại trên thư mục mới (thư mục cũ vẫn được giữ nguyên làm bản dự phòng).`
            : `Đã di chuyển & áp dụng thư mục dữ liệu mới thành công! Thư mục cũ vẫn được giữ nguyên tại ${res.backupPreservedAt || storageInfo?.dataDir || ''}.`,
        });
        setPickedTargetProbe(null);
        await fetchStorageInfo(true);
      } else {
        setMigrateFeedback({
          ok: false,
          text: res?.error || 'Di chuyển thư mục dữ liệu thất bại — dữ liệu gốc vẫn an toàn 100%.',
        });
      }
    } catch (err: any) {
      setMigrateFeedback({
        ok: false,
        text: err?.message || 'Lỗi không xác định khi di chuyển dữ liệu — dữ liệu gốc vẫn an toàn.',
      });
    } finally {
      setMigratingDataDir(false);
    }
  };

  const fetchBackups = async (explicitRefresh = false) => {
    if (!serverUrl) return;
    setBackupsLoading(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/backups`, explicitRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : {});
      if (res.ok) {
        const data = await res.json();
        setBackupsList(Array.isArray(data.backups) ? data.backups : []);
        setBackupsMeta({
          backupsDir: data.backupsDir || 'data/backups',
          maxRetention: data.maxRetention ?? 7,
          autoIntervalHours: data.autoIntervalHours ?? 6,
          lastBackupAt: data.lastBackupAt || null
        });
      }
    } catch {
      // Ignore transient errors
    } finally {
      setBackupsLoading(false);
    }
  };

  const handleCreateBackupNow = async () => {
    if (backupCreating || backupRestoring) return;
    setBackupCreating(true);
    setBackupFeedback(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/backups/create`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setBackupsList(Array.isArray(data.backups) ? data.backups : []);
        setBackupsMeta((prev) => ({
          ...prev,
          backupsDir: data.backupsDir || prev.backupsDir,
          maxRetention: data.maxRetention ?? prev.maxRetention,
          lastBackupAt: data.lastBackupAt || data.backup?.createdAt || prev.lastBackupAt
        }));
        setBackupFeedback({
          ok: true,
          text: `Đã tạo bản sao lưu trực tuyến thành công: ${data.backup?.fileName} (${data.backup?.sizeMB} MB, toàn vẹn: ${data.backup?.integrity || 'ok'}).`
        });
      } else {
        setBackupFeedback({
          ok: false,
          text: data?.error || `Sao lưu thất bại (HTTP ${res.status}).`
        });
      }
    } catch (err: any) {
      setBackupFeedback({
        ok: false,
        text: err.message || 'Lỗi kết nối khi tạo bản sao lưu SQLite.'
      });
    } finally {
      setBackupCreating(false);
    }
  };

  const handleDownloadBackupItem = async (fileName: string) => {
    try {
      await downloadAuthenticatedFile(
        `${serverUrl}/api/system/backups/${encodeURIComponent(fileName)}/download`,
        fileName
      );
    } catch (err: any) {
      setBackupFeedback({
        ok: false,
        text: `Không thể tải bản sao lưu "${fileName}": ${err.message || 'Lỗi không xác định'}`
      });
    }
  };

  const handleExternalDbSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || backupRestoring) return;
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
      }
      const fileBase64 = btoa(binary);
      setPendingRestoreTarget({
        kind: 'upload',
        fileName: file.name,
        sizeMB: Number((file.size / (1024 * 1024)).toFixed(2)),
        fileBase64
      });
      setBackupFeedback(null);
    } catch (err: any) {
      setBackupFeedback({
        ok: false,
        text: `Không thể đọc file .db đã chọn: ${err.message || 'Lỗi đọc file'}`
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestoreTarget || backupRestoring) return;
    setBackupRestoring(true);
    setBackupFeedback(null);
    try {
      const body = pendingRestoreTarget.kind === 'listed'
        ? { fileName: pendingRestoreTarget.fileName }
        : { originalName: pendingRestoreTarget.fileName, fileBase64: pendingRestoreTarget.fileBase64 };

      const res = await apiFetch(`${serverUrl}/api/system/backups/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        setPendingRestoreTarget(null);
        if (Array.isArray(data.backups)) {
          setBackupsList(data.backups);
        } else {
          fetchBackups(true);
        }
        fetchDiagnostics();
        fetchCpuProfile(true);
        setBackupFeedback({
          ok: true,
          text: `Đã khôi phục CSDL thành công từ "${data.restoredFrom}" (Kiểm tra toàn vẹn: ${data.integrity || 'ok'} • Bản sao lưu an toàn trước khôi phục: ${data.safetyBackup || 'đã lưu'}).`
        });
      } else {
        setBackupFeedback({
          ok: false,
          text: data?.error || `Khôi phục thất bại (HTTP ${res.status}).`
        });
      }
    } catch (err: any) {
      setBackupFeedback({
        ok: false,
        text: err.message || 'Lỗi kết nối máy chủ khi khôi phục CSDL SQLite.'
      });
    } finally {
      setBackupRestoring(false);
    }
  };

  const detectDockerPostgres = async (withCustomParams = true) => {
    if (!serverUrl) return;
    setPgDetectLoading(true);
    try {
      let qs = '';
      if (withCustomParams) {
        const params: Record<string, string> = {
          host: pgHost.trim(),
          port: pgPort.trim(),
          database: pgDatabase.trim(),
          user: pgUser.trim()
        };
        if (pgPassword) params.password = pgPassword;
        qs = `?${new URLSearchParams(params).toString()}`;
      }
      const res = await apiFetch(`${serverUrl}/api/system/migration/detect-postgres${qs}`);
      if (res.ok) {
        const data = await res.json();
        setPgDetectInfo(data);
      }
    } catch {
      setPgDetectInfo({ reachable: false, error: 'Không kết nối được tới máy chủ kiểm tra Docker.' });
    } finally {
      setPgDetectLoading(false);
    }
  };

  const formatRoadmapSyncSummary = (rs: any): string => {
    if (!rs || typeof rs !== 'object') return '';
    if (rs.error) return ` • Lỗi đồng bộ Lộ trình v2.0: ${rs.error}`;
    if (rs.skipped) return ` • Lộ trình v${rs.version || '2.0.0'}: đã đồng bộ sẵn`;
    if (
      rs.stagesSynced !== undefined ||
      rs.lessonsSynced !== undefined ||
      rs.problemsSynced !== undefined ||
      rs.testcasesWritten !== undefined
    ) {
      return ` • Lộ trình chuẩn v${rs.version || '2.0.0'}: ${rs.stagesSynced ?? 0} Giai đoạn, ${rs.lessonsSynced ?? 0} Bài học, ${rs.problemsSynced ?? 0} Bài RM_*, ${rs.testcasesWritten ?? 0} Testcase`;
    }
    return '';
  };

  const executeMigrateFromDockerPostgres = async () => {
    setMigratingData(true);
    setMigrationStatus(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/migration/from-postgres`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          host: pgHost.trim(),
          port: Number(pgPort) || 5432,
          database: pgDatabase.trim(),
          user: pgUser.trim(),
          autoSyncRoadmap: autoSyncRoadmapAfterMigration,
          ...(pgPassword ? { password: pgPassword } : {})
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        const counts = data.tableCounts || {};
        const roadmapSummary = formatRoadmapSyncSummary(data.roadmapSync);
        setMigrationStatus({
          ok: true,
          title: `Chuyển dữ liệu từ Docker PostgreSQL thành công (${data.totalRecords || 0} bản ghi trong ${data.durationMs || 0}ms)!`,
          details: `Học sinh/TK: ${counts.users ?? 0} • Lớp: ${counts.classes ?? 0} • Bài tập: ${counts.problems ?? 0} • Testcase: ${counts.test_cases ?? 0} • Kỳ thi: ${counts.contests ?? 0} • Bài nộp: ${counts.submissions ?? 0} • Lỗi khóa ngoại: ${data.fkViolations ?? 0}${roadmapSummary}. Bản sao lưu an toàn: ${data.backupPath || 'đã lưu'}`
        });
        fetchDiagnostics();
        detectDockerPostgres(true);
      } else {
        setMigrationStatus({
          ok: false,
          title: 'Không thể chuyển dữ liệu từ Docker PostgreSQL',
          details: data?.error || `HTTP ${res.status}`
        });
      }
    } catch (err: any) {
      setMigrationStatus({
        ok: false,
        title: 'Lỗi kết nối khi chuyển dữ liệu',
        details: err.message || 'Lỗi không xác định'
      });
    } finally {
      setMigratingData(false);
    }
  };

  const handleMigrateFromDockerPostgres = () => {
    if (migratingData || syncingRoadmap) return;
    setConfirmDialog({
      title: 'Xác nhận chuyển dữ liệu từ Docker PostgreSQL',
      message:
        `Xác nhận chuyển toàn bộ dữ liệu từ Docker PostgreSQL (${pgHost}:${pgPort}/${pgDatabase}) sang SQLite nội bộ?\n\n` +
        `• Hệ thống sẽ TỰ ĐỘNG tạo bản sao lưu (backup .bak) cho CSDL SQLite hiện tại trước khi chuyển.\n` +
        `• Toàn bộ học sinh, lớp học, bài tập, testcase, kỳ thi và lịch sử nộp bài sẽ được đồng bộ ngay lập tức.` +
        (autoSyncRoadmapAfterMigration
          ? `\n• Ngay sau đó sẽ tự động ghi đè nâng cấp Lộ trình chuẩn v2.0 (9 Giai đoạn · 168 bài học · 340+ bài RM_*) và giữ nguyên toàn bộ dữ liệu học sinh, kỳ thi, bài nộp và bài giáo viên tự tạo.`
          : ''),
      onConfirm: executeMigrateFromDockerPostgres
    });
  };

  const executeSqlBackupImport = async (file: File) => {
    setMigratingData(true);
    setMigrationStatus(null);
    try {
      const sqlText = await file.text();
      const autoSyncFlag = autoSyncRoadmapAfterMigration ? '1' : '0';
      const res = await apiFetch(`${serverUrl}/api/system/migration/from-sql?autoSyncRoadmap=${autoSyncFlag}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          sqlText,
          autoSyncRoadmap: autoSyncRoadmapAfterMigration
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success) {
        const counts = data.tableCounts || {};
        const roadmapSummary = formatRoadmapSyncSummary(data.roadmapSync);
        setMigrationStatus({
          ok: true,
          title: `Nhập tệp "${file.name}" thành công (${data.totalRecords || 0} bản ghi trong ${data.durationMs || 0}ms)!`,
          details: `Học sinh/TK: ${counts.users ?? 0} • Lớp: ${counts.classes ?? 0} • Bài tập: ${counts.problems ?? 0} • Testcase: ${counts.test_cases ?? 0} • Kỳ thi: ${counts.contests ?? 0} • Bài nộp: ${counts.submissions ?? 0} • Lỗi khóa ngoại: ${data.fkViolations ?? 0}${roadmapSummary}. Bản sao lưu an toàn: ${data.backupPath || 'đã lưu'}`
        });
        fetchDiagnostics();
      } else {
        setMigrationStatus({
          ok: false,
          title: `Không thể nhập tệp "${file.name}"`,
          details: data?.error || `HTTP ${res.status}`
        });
      }
    } catch (err: any) {
      setMigrationStatus({
        ok: false,
        title: 'Lỗi khi đọc hoặc tải tệp .sql',
        details: err.message || 'Lỗi không xác định'
      });
    } finally {
      setMigratingData(false);
    }
  };

  const handleSqlBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || migratingData || syncingRoadmap) return;

    setConfirmDialog({
      title: 'Xác nhận nhập tệp sao lưu .sql',
      message:
        `Xác nhận nhập dữ liệu từ tệp sao lưu "${file.name}" (${(file.size / (1024 * 1024)).toFixed(2)} MB)?\n\n` +
        `• Hệ thống sẽ TỰ ĐỘNG tạo bản sao lưu (.bak) cho CSDL SQLite hiện tại trước khi nhập.` +
        (autoSyncRoadmapAfterMigration
          ? `\n• Ngay sau đó sẽ tự động ghi đè nâng cấp Lộ trình chuẩn v2.0 (9 Giai đoạn · 168 bài học · 340+ bài RM_*) và giữ nguyên toàn bộ dữ liệu học sinh, kỳ thi, bài nộp và bài giáo viên tự tạo.`
          : ''),
      onConfirm: () => executeSqlBackupImport(file)
    });
  };

  const handleSyncRoadmapCurriculum = () => {
    if (syncingRoadmap || migratingData) return;
    setConfirmDialog({
      title: 'Xác nhận Ghi Đè Đồng Bộ Lộ Trình Chuẩn v2.0',
      message:
        `Xác nhận Ghi Đè Đồng Bộ Lộ Trình Chuẩn v2.0?\n\n` +
        `• Tự động sao lưu (.bak) CSDL SQLite hiện tại trước khi chạy.\n` +
        `• Ghi đè & cập nhật toàn bộ 9 Giai đoạn, 168 bài học và 340+ bài tập RM_* + testcase chuẩn.\n` +
        `• GIỮ NGUYÊN 100% học sinh, lớp học, kỳ thi, lịch sử bài nộp và bài tập riêng của giáo viên.`,
      onConfirm: executeSyncRoadmapCurriculum
    });
  };

  const executeSyncRoadmapCurriculum = async () => {
    setSyncingRoadmap(true);
    setMigrationStatus(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/roadmap/sync-curriculum`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success !== false) {
        const fkCount = Array.isArray(data.fkViolations)
          ? data.fkViolations.length
          : (data.fkViolations ?? 0);
        setMigrationStatus({
          ok: true,
          title: `Đồng bộ Lộ trình chuẩn v${data.version || '2.0.0'} thành công!`,
          details: `Giai đoạn: ${data.stagesSynced ?? 0} • Bài học: ${data.lessonsSynced ?? 0} • Bài RM_*: ${data.problemsSynced ?? 0} • Testcase đã ghi: ${data.testcasesWritten ?? 0} • Bài GV giữ nguyên: ${data.preservedNonRmProblems ?? 0} • Lỗi khóa ngoại: ${fkCount} • Sao lưu: ${data.backupPath || 'đã lưu'}`
        });
        fetchDiagnostics();
      } else {
        setMigrationStatus({
          ok: false,
          title: 'Không thể đồng bộ Lộ trình chuẩn v2.0',
          details: data?.error || `HTTP ${res.status}`
        });
      }
    } catch (err: any) {
      setMigrationStatus({
        ok: false,
        title: 'Lỗi kết nối khi đồng bộ Lộ trình chuẩn v2.0',
        details: err?.message || 'Lỗi không xác định'
      });
    } finally {
      setSyncingRoadmap(false);
    }
  };

  const fetchAntiRoteConfig = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/config`);
      if (res.ok) {
        const cfg = await res.json();
        if (cfg.anti_rote_start_date) setAntiRoteStartDate(cfg.anti_rote_start_date);
        if (cfg.canonical_hash_ratio !== undefined) setCanonicalHashRatio(cfg.canonical_hash_ratio);
        if (cfg.min_token_threshold_for_hash) setMinTokenThreshold(cfg.min_token_threshold_for_hash);
        if (cfg.red_flag_consecutive_fails) setConsecutiveFails(cfg.red_flag_consecutive_fails);
        if (cfg.red_flag_inactivity_days) setInactivityDays(cfg.red_flag_inactivity_days);
        if (cfg.topic_anti_rote_enabled) setTopicAntiRoteEnabled(cfg.topic_anti_rote_enabled);
      }
    } catch (e) {}
  };

  const handleSaveAntiRoteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anti_rote_start_date: antiRoteStartDate,
          canonical_hash_ratio: Number(canonicalHashRatio),
          min_token_threshold_for_hash: Number(minTokenThreshold),
          red_flag_consecutive_fails: Number(consecutiveFails),
          red_flag_inactivity_days: Number(inactivityDays),
          topic_anti_rote_enabled: topicAntiRoteEnabled
        })
      });
      if (res.ok) {
        setAntiRoteSavedSuccess(true);
        setTimeout(() => setAntiRoteSavedSuccess(false), 2500);
      }
    } catch (err: any) {
      showToast('error', 'Lỗi lưu cấu hình Anti-Rote: ' + err.message);
    }
  };

  const fetchUpdateInfo = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/update/info`);
      if (res.ok) {
        const info = await res.json();
        setUpdateServerInfo(info);
        setCustomUpdatesDirInput(typeof info?.customUpdatesDir === 'string' ? info.customUpdatesDir : '');
        if (!(window as any).electronAPI?.getAppVersion && info?.serverVersion) {
          setCurrentAppVersion(info.serverVersion);
        }
      }
    } catch (e) {}
  };

  const handleVerifyTunnelReadiness = async () => {
    setVerifyingTunnelCompat(true);
    setTunnelCompatStatus(null);
    try {
      const res = await fetch(`${serverUrl}/api/update/check?version=1.8.4&platform=win32`, {
        cache: 'no-store'
      });
      if (!res.ok) {
        setTunnelCompatStatus({
          ok: false,
          message: `Máy chủ phản hồi HTTP ${res.status} khi kiểm tra endpoint cập nhật.`
        });
        return;
      }
      const data = await res.json();
      if (data?.updateAvailable && data?.manifest?.version && data?.manifest?.sha256) {
        setTunnelCompatStatus({
          ok: true,
          message: `Sẵn sàng 100%: Máy cũ v1.8.4 (qua LAN hoặc https://chaucaojudge.xyz) sẽ nhận bản v${data.manifest.version} (${data.fileSizeMB} MB, SHA-256: ${String(data.manifest.sha256).slice(0, 12)}...).`
        });
      } else if (data?.latestVersion) {
        setTunnelCompatStatus({
          ok: false,
          message: `Đang có bộ cài v${data.latestVersion} nhưng chưa lớn hơn v1.8.4. Hãy phát hành bản v1.9.0+ để các máy cũ tự nâng cấp.`
        });
      } else {
        setTunnelCompatStatus({
          ok: false,
          message: 'Chưa có file cài đặt .exe nào được phát hành trong thư mục updates/ hoặc release/.'
        });
      }
    } catch (err: any) {
      setTunnelCompatStatus({
        ok: false,
        message: `Không kết nối được tới API cập nhật: ${err.message || 'Lỗi mạng'}`
      });
    } finally {
      setVerifyingTunnelCompat(false);
    }
  };

  const handleSaveCustomUpdatesDir = async () => {
    setSavingUpdatesDir(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/update/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customUpdatesDir: customUpdatesDirInput.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast('success', data.customUpdatesDir
          ? `Đã lưu thư mục cập nhật tùy chỉnh: ${data.customUpdatesDir}`
          : `Đã đặt lại thư mục cập nhật mặc định: ${data.updatesDir}`);
        fetchUpdateInfo();
      } else {
        showToast('error', data.error || 'Không thể lưu thư mục cập nhật.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi kết nối máy chủ.');
    } finally {
      setSavingUpdatesDir(false);
    }
  };

  const handleUploadUpdateFile = async (file: File) => {
    if (!file) return;
    setUploadingUpdatePct(0);
    setPublishMessage('');
    try {
      const token = getAccessToken();
      const result: any = await new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${serverUrl}/api/update/upload`);
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.setRequestHeader('Content-Type', 'application/octet-stream');
        xhr.setRequestHeader('X-Update-Filename', encodeURIComponent(file.name));
        xhr.setRequestHeader('X-Update-Broadcast', '1');
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            setUploadingUpdatePct(Math.min(99, Math.round((ev.loaded / ev.total) * 100)));
          }
        };
        xhr.onload = () => {
          let parsed: any = {};
          try { parsed = JSON.parse(xhr.responseText || '{}'); } catch {}
          if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
            resolve(parsed);
          } else {
            reject(new Error(parsed.error || `HTTP ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error('Lỗi mạng khi tải file bộ cài lên máy chủ.'));
        xhr.send(file);
      });
      setUploadingUpdatePct(100);
      setPublishMessage(`Đã tải lên & phát thông báo cập nhật v${result.manifest?.version || ''}: ${result.fileName} (${result.sizeMB} MB)`);
      showToast('success', `Đã phát hành ${result.fileName} và gửi thông báo tới toàn bộ học sinh!`);
      fetchUpdateInfo();
      setTimeout(() => setPublishMessage(''), 7000);
    } catch (err: any) {
      showToast('error', `Lỗi tải lên bộ cài: ${err?.message || 'Không xác định'}`);
    } finally {
      setUploadingUpdatePct(null);
      if (updateFileInputRef.current) updateFileInputRef.current.value = '';
    }
  };

  const handleBroadcastUpdateNow = async () => {
    setBroadcastingUpdate(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/update/broadcast`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast('success', `Đã phát thông báo cập nhật v${data.latest?.version || ''} tới toàn bộ máy học sinh đang kết nối!`);
      } else {
        showToast('error', data.message || data.error || 'Chưa có file cài đặt để phát thông báo.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Lỗi phát thông báo cập nhật.');
    } finally {
      setBroadcastingUpdate(false);
    }
  };

  const handlePublishUpdate = async () => {
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.publishUpdateFile) {
      showToast('error', 'Chức năng này chỉ khả dụng khi chạy trên ứng dụng ChauCaoJudge LAN Desktop.');
      return;
    }

    try {
      const res = await electronAPI.publishUpdateFile();
      if (res.canceled) return;

      if (res.success) {
        setPublishMessage(`Đã phát hành thành công: ${res.fileName} (${res.sizeMB} MB)`);
        fetchUpdateInfo();

        // Broadcast to all students via server
        await apiFetch(`${serverUrl}/api/update/broadcast`, { method: 'POST' });
        setTimeout(() => setPublishMessage(''), 5000);
      } else {
        showToast('error', 'Lỗi phát hành file: ' + (res.error || 'Lỗi không xác định'));
      }
    } catch (err: any) {
      showToast('error', 'Lỗi: ' + err.message);
    }
  };

  const handleOpenUpdatesFolder = async () => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.openUpdatesFolder) {
      await electronAPI.openUpdatesFolder();
    } else {
      showToast('error', 'Chức năng này chỉ khả dụng trên ứng dụng Desktop.');
    }
  };

  const handleTriggerCheckUpdate = () => {
    window.dispatchEvent(new Event('check-app-update-now'));
  };

  const fetchDiagnostics = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/diagnostics`);
      if (res.ok) {
        const data: DiagnosticsInfo = await res.json();
        setDiag(data);
        setCompilerPath(data.settings.compilerPath || 'g++');
        setServerName(data.settings.serverName || 'Phòng Máy Chấm C++ Nội Bộ');
        const rawSettings = data.settings as Record<string, any>;
        setContestMode(rawSettings.contestMode === true || rawSettings.contestMode === 'true' || rawSettings.contestMode === 1);
        setFreezeScoreboard(rawSettings.freezeScoreboard === true || rawSettings.freezeScoreboard === 'true');
        setSubmissionMode(data.settings.submissionMode || 'direct');
        setSubmissionsClosed(rawSettings.submissionsClosed === true || rawSettings.submissionsClosed === 'true');
        setDeviceRegistrationEnabled(rawSettings.device_registration_enabled === true || rawSettings.device_registration_enabled === 'true');
        fetchRegisteredDevices();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`${serverUrl}/api/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverName,
          compilerPath,
          contestMode,
          freezeScoreboard,
          submissionMode,
          submissionsClosed,
          device_registration_enabled: deviceRegistrationEnabled
        })
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2500);
        fetchDiagnostics();
      }
    } catch (e) {
      showToast('error', 'Lỗi cập nhật cấu hình: ' + e);
    }
  };

  const [activeSectionId, setActiveSectionId] = useState<string>('js-sec-1');

  const settingsNavGroups = [
    { id: 'js-sec-1', label: '1. Chẩn đoán & Máy chấm' },
    { id: 'js-sec-2', label: '2. Giao diện & Hệ thống' },
    { id: 'js-sec-3', label: '3. Hiệu năng CPU & Sandbox' },
    { id: 'js-sec-4', label: '4. Sao lưu & Phục hồi SQLite' },
    { id: 'js-sec-5', label: '5. Cấu hình Máy chủ & Kỳ thi' },
    { id: 'js-sec-6', label: '6. Cập nhật & Di chuyển dữ liệu' }
  ];

  const scrollToSettingsSection = (id: string) => {
    setActiveSectionId(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Server size={24} style={{ color: 'var(--ccj-primary, var(--primary-light))' }} />
            <h2 style={{ fontSize: '1.4rem', fontFamily: 'var(--font-display)', color: 'var(--ccj-on-surface, var(--text-main))' }}>Cấu Hình Máy Chấm & Môi Trường Sandbox</h2>
          </div>
          <p style={{ color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontSize: '0.88rem' }}>
            Quản lý trình biên dịch C++, chế độ bảo mật Sandbox Docker / Native, và Chế độ thi đấu (Contest Mode)
          </p>
        </div>

        <button className="btn btn-outline btn-sm" onClick={fetchDiagnostics}>
          <RefreshCw size={14} /> Kiểm tra lại
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--ccj-outline, var(--text-muted))' }}>Đang kiểm tra hệ thống...</div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '20px' }}>
          {/* 6-Group Sticky Left Section Nav */}
          <aside
            aria-label="Mục lục cài đặt máy chấm"
            style={{
              width: '220px',
              flexShrink: 0,
              position: 'sticky',
              top: '12px',
              background: 'var(--ccj-surface-low, var(--bg-surface))',
              border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
              borderRadius: '10px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}
          >
            {settingsNavGroups.map((group) => {
              const isActive = activeSectionId === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => scrollToSettingsSection(group.id)}
                  className="tabular-nums"
                  style={{
                    textAlign: 'left',
                    padding: '8px 10px',
                    borderRadius: '7px',
                    border: 'none',
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                    fontWeight: isActive ? 700 : 500,
                    background: isActive ? 'var(--primary-subtle)' : 'transparent',
                    color: isActive ? 'var(--ccj-primary, var(--primary-light))' : 'var(--ccj-on-surface-variant, var(--text-secondary))',
                    transition: 'background-color 120ms ease, color 120ms ease'
                  }}
                >
                  {group.label}
                </button>
              );
            })}
          </aside>

          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Diagnostic Status Cards */}
          <div id="js-sec-1" style={{ scrollMarginTop: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            {/* Docker Status */}
            <div className="glass-card" style={{
              borderLeft: `4px solid ${diag?.hasDocker ? 'var(--accent-emerald)' : 'var(--accent-amber)'}`
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>DOCKER CONTAINER SANDBOX</span>
                {diag?.hasDocker ? (
                  <span className="badge badge-ac">Đang Hoạt Động</span>
                ) : (
                  <span className="badge badge-tle">Chưa Cài Đặt</span>
                )}
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                {diag?.hasDocker ? diag.dockerVersion : 'Sử dụng Native Watchdog Sandbox'}
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {diag?.hasDocker
                  ? 'Cô lập tuyệt đối qua container gcc:latest, cgroups và không có quyền truy cập mạng'
                  : 'Hệ thống tự động sử dụng Sandbox giới hạn thời gian & bộ nhớ trên tiến trình nội bộ'}
              </p>
            </div>

            {/* G++ Compiler Status */}
            <div className="glass-card" style={{
              borderLeft: `4px solid ${diag?.hasGpp ? 'var(--accent-emerald)' : 'var(--accent-cyan)'}`
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>TRÌNH BIÊN DỊCH C++ (G++)</span>
                {diag?.hasGpp ? (
                  <span className="badge badge-ac">Đã Nhận Diện</span>
                ) : (
                  <span className="badge badge-tle">Chế Độ Giả Lập</span>
                )}
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                {diag?.hasGpp ? diag.gppVersion : 'Built-in Emulator / Fallback Active'}
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {diag?.hasGpp
                  ? `Đường dẫn: ${diag.gppPath}`
                  : 'Chế độ giả lập thông minh đang chạy sẵn sàng để thử nghiệm UI và chấm bài'}
              </p>
            </div>

            {/* LAN Beacon Status */}
            <div className="glass-card" style={{ borderLeft: '4px solid var(--primary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)' }}>PHÁT BEACON MẠNG LAN</span>
                <span className="badge badge-ac">Đang Phát Sóng</span>
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                Cổng UDP 41234 &amp; HTTP 4000
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Các máy học sinh trong cùng mạng WiFi / mạng dây trường học có thể tự động dò thấy máy này
              </p>
            </div>
          </div>

          {/* ================================================================= */}
          {/* QUẢN TRỊ GIAO DIỆN & CUSTOM THEME TOÀN TRƯỜNG (ADMIN POLICY CARD) */}
          {/* ================================================================= */}
          <div id="js-sec-2" className="glass-card" data-testid="admin-theme-policy-card" style={{ scrollMarginTop: '16px', borderLeft: '4px solid var(--ccj-primary, var(--primary))' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Palette size={22} style={{ color: 'var(--primary)' }} />
                <div>
                  <h3 style={{ fontSize: '1.12rem', margin: 0, color: 'var(--text-main)' }}>
                    Quản Trị Giao Diện &amp; Custom Theme (Admin)
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                    Thiết lập giao diện mặc định toàn trường, đồng bộ thời gian thực qua Socket.IO và kiểm soát quyền dùng Custom Theme của học sinh
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  className="badge"
                  style={{
                    background: 'var(--primary-subtle)',
                    color: 'var(--primary)',
                    border: '1px solid var(--border-medium)',
                    fontWeight: 600
                  }}
                >
                  Mặc định trường: {SCHOOL_THEME_OPTIONS.find((o) => o.value === schoolDefaultTheme)?.label || schoolDefaultTheme}
                </span>
                <span className={allowStudentCustomTheme ? 'badge badge-ac' : 'badge badge-tle'}>
                  {allowStudentCustomTheme ? 'HS được tự tạo Custom Theme' : 'Đã khóa Custom Theme HS'}
                </span>
              </div>
            </div>

            {/* Toggle: Allow Student Custom Theme */}
            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '12px 16px',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px'
              }}
            >
              <div>
                <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Cho phép Học sinh tự tạo Custom Theme
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                  Khi tắt (ví dụ trong kỳ thi chính thức), học sinh sẽ tự động quay về giao diện chuẩn mà không mất cấu hình cá nhân đã lưu.
                </div>
              </div>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-main)' }}>
                <input
                  type="checkbox"
                  data-testid="toggle-allow-student-custom-theme"
                  checked={allowStudentCustomTheme}
                  disabled={schoolThemeSaving}
                  onChange={(e) => {
                    const nextVal = e.target.checked;
                    setAllowStudentCustomTheme(nextVal);
                    saveSchoolThemePolicy(
                      { allowStudentCustomTheme: nextVal },
                      nextVal
                        ? 'Đã mở quyền sử dụng Custom Theme cho học sinh toàn trường.'
                        : 'Đã tạm khóa Custom Theme đối với học sinh toàn trường.'
                    );
                  }}
                />
                <span>{allowStudentCustomTheme ? 'Đang bật' : 'Đang khóa'}</span>
              </label>
            </div>

            {/* Quick Selector: School Default Theme */}
            <div style={{ marginBottom: '14px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                THEME MẶC ĐỊNH TOÀN TRƯỜNG (ÁP DỤNG CHO MÁY CHƯA CHỌN GIAO DIỆN RIÊNG)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '10px' }}>
                {SCHOOL_THEME_OPTIONS.map((opt) => {
                  const selected = schoolDefaultTheme === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`school-theme-opt-${opt.value}`}
                      disabled={schoolThemeSaving}
                      onClick={() => handleSelectSchoolDefaultTheme(opt.value)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: selected ? 'var(--primary-subtle)' : 'var(--bg-surface-elevated)',
                        border: selected ? '1.5px solid var(--primary)' : '1px solid var(--border-subtle)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        transition: 'transform 160ms ease, opacity 160ms ease'
                      }}
                    >
                      <div style={{ fontSize: '0.86rem', fontWeight: 600, color: selected ? 'var(--primary)' : 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span>{opt.label}</span>
                        {opt.value === 'custom' && schoolCustomTheme?.primary && (
                          <span
                            title={schoolCustomTheme.name}
                            style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '50%',
                              background: schoolCustomTheme.primary,
                              border: '1px solid var(--border-medium)',
                              display: 'inline-block'
                            }}
                          />
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.35 }}>
                        {opt.value === 'custom' && schoolCustomTheme?.name
                          ? `Đang lưu: "${schoolCustomTheme.name}"`
                          : opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {schoolThemeFeedback && (
              <div
                style={{
                  background: schoolThemeFeedback.ok ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                  border: `1px solid ${schoolThemeFeedback.ok ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
                  color: schoolThemeFeedback.ok ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 14px',
                  fontSize: '0.83rem',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                {schoolThemeFeedback.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                <span>{schoolThemeFeedback.text}</span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  data-testid="open-admin-theme-studio-btn"
                  onClick={handleOpenAdminThemeStudio}
                >
                  <Palette size={16} /> Mở Studio Tùy Chỉnh Theme Trường
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  data-testid="reset-school-theme-btn"
                  disabled={schoolThemeSaving}
                  onClick={() =>
                    saveSchoolThemePolicy(
                      { schoolDefaultTheme: 'dark', schoolCustomTheme: null, allowStudentCustomTheme: true },
                      'Đã đặt lại giao diện toàn trường về mặc định chuẩn (Tối + Cho phép HS tùy chỉnh).'
                    )
                  }
                >
                  <RotateCcw size={15} /> Đặt lại mặc định
                </button>
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Mọi thay đổi được phát trực tiếp qua <code>theme:school_updated</code> tới toàn bộ phòng máy.
              </span>
            </div>
          </div>

          {/* ================================================================= */}
          {/* THẺ CHẾ ĐỘ CPU & HIỆU NĂNG MÁY CHẤM (DYNAMIC WIN32 CORE AFFINITY) */}
          {/* ================================================================= */}
          <div id="js-sec-3" className="glass-card" data-testid="cpu-profile-card" style={{ scrollMarginTop: '16px', borderLeft: '4px solid var(--ccj-primary, var(--primary))' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Cpu size={22} style={{ color: 'var(--primary)' }} />
                <div>
                  <h3 style={{ fontSize: '1.12rem', margin: 0, color: 'var(--text-main)' }}>
                    Chế Độ CPU &amp; Hiệu Năng Máy Chấm
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                    Tự động nhận diện topology Win32 (P-Core / E-Core / L3 CCD), gắn nhân ưu tiên và áp dụng nóng không cần khởi động lại
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  className="badge"
                  style={{
                    background: 'var(--primary-subtle)',
                    color: 'var(--primary)',
                    border: '1px solid var(--border-medium)',
                    fontWeight: 600
                  }}
                >
                  {formatArchitectureBadge(cpuProfileData?.topology?.architecture)}
                </span>
                {cpuProfileData?.topology?.recommendedPerformanceMode && (
                  <span
                    className="badge badge-ac"
                    title="Chế độ hiệu năng khuyến nghị theo phần cứng hiện tại"
                  >
                    Đề xuất: {cpuProfileData.topology.recommendedPerformanceMode === 'quiet' ? '🌿 Êm ái' : '⚖️ Cân bằng'}
                  </span>
                )}
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => fetchCpuProfile(true)}
                  disabled={cpuLoading || cpuApplying}
                >
                  <RefreshCw size={13} /> {cpuLoading ? 'Đang tải...' : 'Làm mới'}
                </button>
              </div>
            </div>

            {/* Live Hardware & Queue Diagnostics Banner */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '12px',
                marginBottom: '18px'
              }}
            >
              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px'
                }}
              >
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  VI XỬ LÝ PHÁT HIỆN
                </div>
                <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', lineHeight: 1.35 }}>
                  {cpuProfileData?.topology?.cpuName || 'Đang dò vi xử lý...'}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {cpuProfileData?.topology?.isVm ? 'Môi trường Máy ảo / VPS' : 'Máy chủ vật lý (Bare-metal)'}
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px'
                }}
              >
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  NHÂN VẬT LÝ &amp; CẤU TRÚC CORE
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', fontVariantNumeric: 'tabular-nums' }}>
                  {cpuProfileData?.topology?.physicalCores ?? '-'} nhân vật lý / {cpuProfileData?.topology?.logicalThreads ?? '-'} luồng
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                  P-Core: <strong>{cpuProfileData?.topology?.pCores?.length ?? 0}</strong>
                  {' • '}E-Core: <strong>{cpuProfileData?.topology?.eCores?.length ?? 0}</strong>
                  {' • '}Cụm L3: <strong>{cpuProfileData?.topology?.l3Groups?.length ?? 1}</strong>
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px'
                }}
              >
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  LUỒNG CHẤM ĐANG ÁP DỤNG
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', fontVariantNumeric: 'tabular-nums' }}>
                  {cpuProfileData?.activeProfile?.judgeWorkers ?? '-'} luồng chấm • {cpuProfileData?.activeProfile?.compileConcurrency ?? '-'} g++
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '4px', fontFamily: 'var(--font-mono)' }}>
                  {cpuProfileData?.poolInfo?.pinAffinity ? 'Pin Affinity' : 'No-Pin VM'}: [
                  {(cpuProfileData?.poolInfo?.judgeCores || []).slice(0, 8).join(', ')}
                  {(cpuProfileData?.poolInfo?.judgeCores?.length || 0) > 8 ? ', …' : ''}]
                </div>
              </div>

              <div
                style={{
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px'
                }}
              >
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>
                  TẢI HÀNG ĐỢI THỜI GIAN THỰC
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', fontVariantNumeric: 'tabular-nums' }}>
                  {cpuProfileData?.queueStats?.activeCount ?? 0} đang chấm • {cpuProfileData?.queueStats?.queuedCount ?? 0} chờ
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                  Ngưỡng hàng đợi đồng thời: <strong>{cpuProfileData?.queueStats?.maxConcurrent ?? '-'}</strong>
                </div>
              </div>
            </div>

            {/* Selector 1: CPU Vendor & Architecture */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                1. HÃNG &amp; KIẾN TRÚC CPU (CORE SCHEDULING STRATEGY)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px' }}>
                {CPU_VENDOR_OPTIONS.map((opt) => {
                  const selected = cpuVendorMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`cpu-vendor-${opt.value}`}
                      onClick={() => setCpuVendorMode(opt.value)}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: selected ? 'var(--primary-subtle)' : 'var(--bg-surface-elevated)',
                        border: selected ? '1.5px solid var(--primary)' : '1px solid var(--border-subtle)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        transition: 'transform 160ms ease, opacity 160ms ease'
                      }}
                    >
                      <div style={{ fontSize: '0.86rem', fontWeight: 600, color: selected ? 'var(--primary)' : 'var(--text-main)' }}>
                        {opt.label}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.35 }}>
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selector 2: Performance Mode */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px' }}>
                2. MỨC HIỆU NĂNG MÁY CHẤM (PERFORMANCE PROFILE)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px' }}>
                {CPU_PERF_OPTIONS.map((opt) => {
                  const selected = cpuPerformanceMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      data-testid={`cpu-mode-${opt.value}`}
                      onClick={() => {
                        setCpuPerformanceMode(opt.value);
                        if (opt.value === 'custom') setShowCpuAdvanced(true);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        background: selected ? 'var(--primary-subtle)' : 'var(--bg-surface-elevated)',
                        border: selected ? '1.5px solid var(--primary)' : '1px solid var(--border-subtle)',
                        color: 'var(--text-main)',
                        cursor: 'pointer',
                        transition: 'transform 160ms ease, opacity 160ms ease'
                      }}
                    >
                      <div style={{ fontSize: '0.86rem', fontWeight: 600, color: selected ? 'var(--primary)' : 'var(--text-main)' }}>
                        {opt.label}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px', lineHeight: 1.35 }}>
                        {opt.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Collapsible Advanced Manual Overrides */}
            <div style={{ marginBottom: '16px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowCpuAdvanced((prev) => !prev)}
                style={{ marginBottom: showCpuAdvanced ? '12px' : 0 }}
              >
                <Settings size={14} />
                {showCpuAdvanced ? 'Ẩn tùy chỉnh luồng nâng cao' : 'Mở tùy chỉnh luồng thủ công nâng cao'}
                {showCpuAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              </button>

              {showCpuAdvanced && (
                <div
                  style={{
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-medium)',
                    borderRadius: 'var(--radius-md)',
                    padding: '14px 16px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '14px'
                  }}
                >
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                      SỐ LUỒNG CHẤM TESTCASE SONG SONG
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={256}
                      className="input-field"
                      value={customJudgeWorkers}
                      onChange={(e) => setCustomJudgeWorkers(e.target.value)}
                      placeholder="Tự động theo mức hiệu năng"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                      GIỚI HẠN BIÊN DỊCH G++ ĐỒNG THỜI
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={256}
                      className="input-field"
                      value={customCompileLimit}
                      onChange={(e) => setCustomCompileLimit(e.target.value)}
                      placeholder="Tự động theo mức hiệu năng"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '5px' }}>
                      HÀNG ĐỢI BÀI NỘP ĐỒNG THỜI
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={64}
                      className="input-field"
                      value={customQueueConcurrency}
                      onChange={(e) => setCustomQueueConcurrency(e.target.value)}
                      placeholder="Tự động theo luồng chấm"
                    />
                  </div>
                </div>
              )}
            </div>

            {cpuStatusMsg && (
              <div
                style={{
                  background: cpuStatusMsg.ok ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                  border: `1px solid ${cpuStatusMsg.ok ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
                  color: cpuStatusMsg.ok ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 14px',
                  fontSize: '0.83rem',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                {cpuStatusMsg.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                <span>{cpuStatusMsg.text}</span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Các test đang chấm dở vẫn hoàn tất an toàn; bài nộp mới lập tức nhận cấu hình CPU vừa chọn.
              </span>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="cpu-hot-apply-btn"
                onClick={handleHotApplyCpuProfile}
                disabled={cpuApplying}
              >
                <Zap size={16} /> {cpuApplying ? 'Đang áp dụng nóng...' : 'Áp Dụng Nóng Ngay'}
              </button>
            </div>
          </div>

          {/* ================================================================= */}
          {/* THẺ QUẢN LÝ THƯ MỤC LƯU DỮ LIỆU MÁY CHỦ (2TB-READY / CHUYỂN Ổ)    */}
          {/* ================================================================= */}
          {(() => {
            const electronApi = (window as any).electronAPI;
            const canPickDir = Boolean(electronApi?.pickDataDirectory);
            const canOpenDir = Boolean(electronApi?.openDataDirectory);
            const canMigrateDir = Boolean(electronApi?.migrateDataDirectory);
            const diskFree = storageInfo?.disk?.freeBytes ?? null;
            const diskTotal = storageInfo?.disk?.totalBytes ?? null;
            const usedRatio =
              diskFree !== null && diskTotal !== null && diskTotal > 0
                ? Math.min(100, Math.max(0, Math.round(((diskTotal - diskFree) / diskTotal) * 100)))
                : null;
            const bd = storageInfo?.breakdown;
            const maxWsMb = Math.round((storageInfo?.limits?.maxWorkspaceBytes || 50 * 1024 * 1024) / (1024 * 1024));
            const targetIsReady = Boolean(
              canMigrateDir &&
              pickedTargetProbe?.path &&
              pickedTargetProbe.writable &&
              pickedTargetProbe.validTarget
            );

            return (
              <div
                className="glass-card"
                data-testid="card-custom-data-dir"
                style={{ borderLeft: '4px solid var(--accent-cyan)' }}
              >
                {/* Header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '14px',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Database size={22} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                    <div>
                      <h3 style={{ fontSize: '1.12rem', margin: 0, color: 'var(--text-main)' }}>
                        Thư mục lưu dữ liệu máy chủ
                      </h3>
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                        Quản lý thư mục chứa CSDL SQLite, Workspace C++ học sinh, Testcases, Uploads &amp; Backups — dễ dàng chuyển sang ổ đĩa lớn (vd: <code>D:\ChauCaoJudge_Data</code>)
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: storageInfo?.isCustomActive
                          ? 'rgba(16, 185, 129, 0.16)'
                          : 'rgba(56, 189, 248, 0.14)',
                        color: storageInfo?.isCustomActive ? '#34d399' : '#38bdf8',
                        border: storageInfo?.isCustomActive
                          ? '1px solid rgba(16, 185, 129, 0.4)'
                          : '1px solid rgba(56, 189, 248, 0.35)',
                      }}
                    >
                      {storageInfo?.isCustomActive ? '✓ Ổ đĩa tùy chỉnh' : 'Mặc định AppData'}
                    </span>

                    {canOpenDir && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        data-testid="btn-open-data-dir"
                        onClick={handleOpenDataDirectory}
                        title="Mở thư mục dữ liệu trong File Explorer"
                      >
                        <FolderOpen size={14} /> Mở thư mục
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => void fetchStorageInfo(true)}
                      disabled={storageLoading}
                      title="Cập nhật dung lượng ổ đĩa & Workspace học sinh"
                    >
                      <RefreshCw size={14} className={storageLoading ? 'animate-spin' : ''} /> Làm mới
                    </button>
                  </div>
                </div>

                {storageInfo?.fallbackWarning && (
                  <div
                    style={{
                      marginBottom: '12px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(245, 158, 11, 0.14)',
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      color: '#fbbf24',
                      fontSize: '0.8rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                    <span>{storageInfo.fallbackWarning}</span>
                  </div>
                )}

                {storageError && (
                  <div
                    style={{
                      marginBottom: '12px',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'rgba(239, 68, 68, 0.12)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                      color: '#f87171',
                      fontSize: '0.8rem',
                    }}
                  >
                    {storageError}
                  </div>
                )}

                {/* 1. Đường dẫn gốc hiện tại */}
                <div style={{ marginBottom: '14px' }}>
                  <div
                    style={{
                      fontSize: '0.76rem',
                      fontWeight: 600,
                      color: 'var(--text-secondary)',
                      marginBottom: '6px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                    }}
                  >
                    Đường dẫn gốc hiện tại
                  </div>
                  <div
                    data-testid="storage-current-dir"
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      background: 'var(--bg-code)',
                      border: '1px solid var(--border-subtle)',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.84rem',
                      color: 'var(--text-main)',
                      wordBreak: 'break-all',
                    }}
                  >
                    {storageInfo?.dataDir || (storageLoading ? 'Đang kiểm tra thư mục dữ liệu...' : 'Chưa xác định')}
                  </div>
                </div>

                {/* 2 & 3. Disk Free + Workspace C++ Usage & Breakdown Grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                    gap: '12px',
                    marginBottom: '16px',
                  }}
                >
                  {/* Disk Space Panel */}
                  <div
                    data-testid="storage-disk-free"
                    style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        💾 Dung lượng ổ đĩa còn trống
                      </span>
                      {usedRatio !== null && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            color: usedRatio > 90 ? '#f87171' : usedRatio > 75 ? '#fbbf24' : '#34d399',
                          }}
                        >
                          Đã dùng {usedRatio}%
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {diskFree !== null && diskTotal !== null
                        ? `Còn trống ${formatStorageBytes(diskFree)} / ${formatStorageBytes(diskTotal)}`
                        : 'Đang đo dung lượng ổ đĩa...'}
                    </div>

                    <div
                      style={{
                        height: '8px',
                        width: '100%',
                        borderRadius: '999px',
                        background: 'var(--bg-code)',
                        overflow: 'hidden',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div
                        style={{
                          height: '100%',
                          width: `${usedRatio ?? 0}%`,
                          borderRadius: '999px',
                          background:
                            usedRatio !== null && usedRatio > 90
                              ? '#ef4444'
                              : usedRatio !== null && usedRatio > 75
                                ? '#f59e0b'
                                : 'linear-gradient(90deg, #38bdf8, #10b981)',
                          transition: 'width 0.3s ease',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      Tổng dữ liệu ChauCaoJudge đang chiếm: <strong style={{ color: 'var(--text-main)' }}>{formatStorageBytes(bd?.totalBytes ?? 0)}</strong>
                    </div>
                  </div>

                  {/* Workspace C++ & Breakdown Panel */}
                  <div
                    data-testid="storage-workspace-usage"
                    style={{
                      padding: '12px 14px',
                      borderRadius: '10px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        💻 Workspace C++ học sinh &amp; Phân bổ
                      </span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: 'rgba(139, 92, 246, 0.16)',
                          color: '#c4b5fd',
                          border: '1px solid rgba(139, 92, 246, 0.35)',
                        }}
                      >
                        Hạn mức: {maxWsMb} MB / học sinh
                      </span>
                    </div>

                    <div style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {formatStorageBytes(bd?.workspacesBytes ?? 0)} · {bd?.workspacesStudentCount ?? 0} học sinh
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {[
                        { label: 'CSDL SQLite', val: bd?.dbBytes ?? 0 },
                        { label: 'Testcases', val: bd?.testcasesBytes ?? 0 },
                        { label: 'Uploads', val: bd?.uploadsBytes ?? 0 },
                        { label: 'Backups', val: bd?.backupsBytes ?? 0 },
                        { label: 'Updates', val: bd?.updatesBytes ?? 0 },
                      ].map((chip) => (
                        <span
                          key={chip.label}
                          style={{
                            fontSize: '0.72rem',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            background: 'var(--bg-code)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {chip.label}: <strong style={{ color: 'var(--text-main)' }}>{formatStorageBytes(chip.val)}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 4. Tùy chỉnh & Di chuyển thư mục dữ liệu */}
                <div
                  style={{
                    padding: '12px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-surface-elevated)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Tùy chỉnh &amp; Di chuyển thư mục dữ liệu (vd: <code>D:\ChauCaoJudge_Data</code>)
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div
                      data-testid="storage-picked-target-path"
                      style={{
                        flex: 1,
                        minWidth: '240px',
                        padding: '8px 10px',
                        borderRadius: '7px',
                        background: 'var(--bg-code)',
                        border: '1px solid var(--border-subtle)',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.8rem',
                        color: pickedTargetProbe?.path ? 'var(--text-main)' : 'var(--text-muted)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={pickedTargetProbe?.path || 'Chưa chọn thư mục đích'}
                    >
                      {pickedTargetProbe?.path || 'Chưa chọn thư mục đích — bấm "Chọn thư mục…" để chọn ổ đĩa mới'}
                    </div>

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      data-testid="btn-pick-data-dir"
                      onClick={() => void handlePickDataDirectory()}
                      disabled={!canPickDir || pickingDataDir || migratingDataDir}
                      title={
                        canPickDir
                          ? 'Mở hộp thoại chọn thư mục lưu trữ trên máy chủ'
                          : 'Chỉ khả dụng khi mở trực tiếp trên ứng dụng ChauCaoJudge Desktop (Máy chủ Host)'
                      }
                    >
                      {pickingDataDir ? <Loader2 size={14} className="animate-spin" /> : <FolderOpen size={14} />}
                      Chọn thư mục…
                    </button>

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      data-testid="btn-migrate-data-dir"
                      onClick={() => setShowMigrateModal(true)}
                      disabled={!targetIsReady || migratingDataDir}
                      title={
                        targetIsReady
                          ? 'Mở hộp thoại xác nhận sao chép & đối chiếu SHA-256 an toàn'
                          : 'Chọn một thư mục đích hợp lệ có quyền ghi để di chuyển dữ liệu'
                      }
                    >
                      <HardDrive size={14} /> Chuyển dữ liệu &amp; Áp dụng
                    </button>
                  </div>

                  {!canPickDir && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      ℹ️ Tính năng chọn &amp; di chuyển ổ đĩa chỉ khả dụng trực tiếp trên ứng dụng <strong>ChauCaoJudge Desktop (Host)</strong> để bảo vệ an toàn hệ thống tệp máy chủ.
                    </div>
                  )}

                  {/* Live Target Validation Pill */}
                  {pickedTargetProbe && (
                    <div
                      data-testid="storage-target-probe-pill"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '7px',
                        padding: '6px 10px',
                        borderRadius: '7px',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        alignSelf: 'flex-start',
                        background:
                          pickedTargetProbe.writable && pickedTargetProbe.validTarget
                            ? 'rgba(16, 185, 129, 0.14)'
                            : 'rgba(239, 68, 68, 0.14)',
                        color:
                          pickedTargetProbe.writable && pickedTargetProbe.validTarget
                            ? '#34d399'
                            : '#f87171',
                        border:
                          pickedTargetProbe.writable && pickedTargetProbe.validTarget
                            ? '1px solid rgba(16, 185, 129, 0.35)'
                            : '1px solid rgba(239, 68, 68, 0.35)',
                      }}
                    >
                      {pickedTargetProbe.writable && pickedTargetProbe.validTarget ? (
                        <>
                          <CheckCircle size={15} />
                          <span>
                            Quyền ghi OK
                            {pickedTargetProbe.freeBytes !== null
                              ? ` · Còn trống ${formatStorageBytes(pickedTargetProbe.freeBytes)}`
                              : ''}
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle size={15} />
                          <span>
                            {pickedTargetProbe.error || 'Thư mục đích không hợp lệ hoặc không có quyền ghi.'}
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {migrateFeedback && (
                    <div
                      style={{
                        padding: '9px 12px',
                        borderRadius: '8px',
                        fontSize: '0.8rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: migrateFeedback.ok
                          ? 'rgba(16, 185, 129, 0.14)'
                          : 'rgba(239, 68, 68, 0.14)',
                        color: migrateFeedback.ok ? '#34d399' : '#f87171',
                        border: migrateFeedback.ok
                          ? '1px solid rgba(16, 185, 129, 0.35)'
                          : '1px solid rgba(239, 68, 68, 0.35)',
                      }}
                    >
                      {migrateFeedback.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                      <span>{migrateFeedback.text}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ================================================================= */}
          {/* THẺ SAO LƯU & KHÔI PHỤC SQLITE TỰ ĐỘNG (ONLINE WAL BACKUP)        */}
          {/* ================================================================= */}
          <div id="js-sec-4" className="glass-card" data-testid="sqlite-backup-card" style={{ scrollMarginTop: '16px', borderLeft: '4px solid var(--ccj-success, var(--accent-emerald))' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <HardDrive size={22} style={{ color: 'var(--accent-emerald)' }} />
                <div>
                  <h3 style={{ fontSize: '1.12rem', margin: 0, color: 'var(--text-main)' }}>
                    Sao Lưu &amp; Khôi Phục SQLite Tự Động
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                    Sao lưu trực tuyến không khóa CSDL (Online WAL Backup) — định kỳ {backupsMeta.autoIntervalHours} giờ/lần, giữ tối đa {backupsMeta.maxRetention} bản mới nhất trong <code>backups/</code>
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="badge badge-ac">
                  Giữ tối đa {backupsMeta.maxRetention} bản • Tự động {backupsMeta.autoIntervalHours}h/lần
                </span>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  data-testid="backup-create-now-btn"
                  onClick={handleCreateBackupNow}
                  disabled={backupCreating || backupRestoring}
                >
                  <Save size={14} /> {backupCreating ? 'Đang sao lưu...' : 'Sao lưu ngay'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => externalDbInputRef.current?.click()}
                  disabled={backupCreating || backupRestoring}
                >
                  <FileUp size={14} /> Khôi phục từ file .db ngoài
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => fetchBackups(true)}
                  disabled={backupsLoading}
                  title="Làm mới danh sách bản sao lưu"
                >
                  <RefreshCw size={13} />
                </button>
              </div>
            </div>

            <input
              ref={externalDbInputRef}
              type="file"
              accept=".db,.sqlite,.sqlite3"
              style={{ display: 'none' }}
              onChange={handleExternalDbSelected}
            />

            {/* Explicit Restore Confirmation Banner */}
            {pendingRestoreTarget && (
              <div
                data-testid="backup-restore-confirm-banner"
                style={{
                  background: 'var(--status-tle-bg)',
                  border: '1px solid var(--status-tle-border)',
                  color: 'var(--status-tle-text)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 16px',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px'
                }}
              >
                <div style={{ fontSize: '0.84rem', lineHeight: 1.5 }}>
                  <strong>⚠️ Xác nhận khôi phục CSDL SQLite từ &ldquo;{pendingRestoreTarget.fileName}&rdquo; ({pendingRestoreTarget.sizeMB} MB)?</strong>
                  <div style={{ color: 'var(--text-secondary)', fontSize: '0.79rem', marginTop: '2px' }}>
                    Hệ thống sẽ kiểm tra <code>PRAGMA integrity_check</code> và tự động lưu một bản bảo vệ <code>pre-restore-*.bak</code> trước khi khôi phục trực tuyến.
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    data-testid="backup-confirm-restore-btn"
                    onClick={handleConfirmRestore}
                    disabled={backupRestoring}
                  >
                    <RotateCcw size={14} /> {backupRestoring ? 'Đang khôi phục...' : 'Xác nhận khôi phục'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setPendingRestoreTarget(null)}
                    disabled={backupRestoring}
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}

            {backupFeedback && (
              <div
                style={{
                  background: backupFeedback.ok ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                  border: `1px solid ${backupFeedback.ok ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
                  color: backupFeedback.ok ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '10px 14px',
                  fontSize: '0.83rem',
                  marginBottom: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                {backupFeedback.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                <span>{backupFeedback.text}</span>
              </div>
            )}

            {/* Backups Table / List */}
            <div
              style={{
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden'
              }}
            >
              {backupsLoading && backupsList.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  Đang tải danh sách bản sao lưu SQLite...
                </div>
              ) : backupsList.length === 0 ? (
                <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                  Chưa có bản sao lưu <code>.db</code> nào trong <code>backups/</code>. Bấm <strong>&ldquo;Sao lưu ngay&rdquo;</strong> để tạo bản sao lưu trực tuyến đầu tiên (hoặc hệ thống sẽ tự tạo sau khi khởi chạy).
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '10px 14px' }}>Tên bản sao lưu (.db)</th>
                      <th style={{ padding: '10px 12px' }}>Phân loại</th>
                      <th style={{ padding: '10px 12px' }}>Dung lượng</th>
                      <th style={{ padding: '10px 12px' }}>Thời điểm tạo</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backupsList.map((item) => (
                      <tr key={item.fileName} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 14px', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-main)' }}>
                          {item.fileName}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span
                            className="badge"
                            style={{
                              background: item.isAuto ? 'var(--primary-subtle)' : 'var(--status-ac-bg)',
                              color: item.isAuto ? 'var(--primary)' : 'var(--status-ac-text)',
                              border: '1px solid var(--border-subtle)'
                            }}
                          >
                            {item.isAuto ? 'Tự động' : 'Thủ công'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                          {item.sizeMB} MB
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                          {new Date(item.createdAt).toLocaleString('vi-VN')}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => handleDownloadBackupItem(item.fileName)}
                              style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            >
                              <Download size={13} /> Tải .db
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => {
                                setPendingRestoreTarget({
                                  kind: 'listed',
                                  fileName: item.fileName,
                                  sizeMB: item.sizeMB
                                });
                                setBackupFeedback(null);
                              }}
                              disabled={backupRestoring}
                              style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            >
                              <RotateCcw size={13} /> Khôi phục
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Settings Form */}
          <form id="js-sec-5" onSubmit={handleSaveSettings} className="glass-panel" style={{ scrollMarginTop: '16px', padding: '24px' }}>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '18px' }}>Cấu Hình Máy Chủ & Kỳ Thi</h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  TÊN PHÒNG MÁY CHỦ HIỂN THỊ TRÊN MẠNG LAN
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                  placeholder="Ví dụ: Phòng Máy 1 - Thầy Nam (10A1)"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  ĐƯỜNG DẪN TRÌNH BIÊN DỊCH G++ (NẾU CẦN CHỈ ĐỊNH)
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={compilerPath}
                  onChange={(e) => setCompilerPath(e.target.value)}
                  placeholder="g++ hoặc C:\MinGW\bin\g++.exe"
                />
              </div>
            </div>


            {/* Contest Mode Switches */}
            <div style={{ background: 'var(--bg-surface-elevated)', padding: '16px', borderRadius: 'var(--radius-md)', marginBottom: '20px' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '12px' }}>
                CHẾ ĐỘ THI ĐẤU (CONTEST MODE)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={contestMode}
                    onChange={(e) => setContestMode(e.target.checked)}
                  />
                  <span>
                    <strong>Kích hoạt Chế độ Thi đấu</strong> (Khóa xem kết quả test chi tiết của học sinh cho đến khi hết giờ thi)
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={freezeScoreboard}
                    onChange={(e) => setFreezeScoreboard(e.target.checked)}
                  />
                  <span>
                    <strong>Đóng băng Bảng Xếp Hạng (Freeze Scoreboard)</strong> (Ẩn cập nhật điểm trong 15 phút cuối trận thi để tăng kịch tính)
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={submissionsClosed}
                    onChange={(e) => setSubmissionsClosed(e.target.checked)}
                  />
                  <span>
                    <strong style={{ color: submissionsClosed ? '#f87171' : 'inherit' }}>
                      Đóng cổng nộp bài (Khóa cổng nhận bài nộp)
                    </strong>{' '}
                    (Khi bật, học sinh không thể nộp thêm bài mới. Tắt đi để mở lại cổng nộp bài bình thường)
                  </span>
                </label>
              </div>
            {/* Device Registration Mode Switch */}
            <div style={{ background: 'var(--bg-surface-elevated)', padding: '16px', borderRadius: 'var(--radius-md)', marginBottom: '20px' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '12px' }}>
                ĐĂNG KÝ THIẾT BỊ PHÒNG MÁY (DEVICE REGISTRATION)
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={deviceRegistrationEnabled}
                  onChange={(e) => setDeviceRegistrationEnabled(e.target.checked)}
                />
                <span>
                  <strong>Bật Chế độ "Đăng ký máy"</strong> (Khi bật, lần đăng nhập đầu của mỗi tài khoản sẽ tự động lưu cặp mã phần cứng và MachineGuid Windows. Khi tắt, hệ thống không tự lưu thêm.)
                </span>
              </label>

              <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      fetchRegisteredDevices();
                      setShowDeviceModal(true);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    📋 Xem danh sách máy đã đăng ký {deviceListInfo ? `(${deviceListInfo.totalRegistered})` : ''}
                  </button>
                  {deviceListInfo && deviceListInfo.duplicateCount > 0 && (
                    <span style={{ fontSize: '0.82rem', color: '#f87171', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ⚠️ Có {deviceListInfo.duplicateCount} máy trùng mã phần cứng!
                    </span>
                  )}
                  {deviceListInfo && deviceListInfo.unreliableCount > 0 && (
                    <span style={{ fontSize: '0.82rem', color: '#f59e0b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ⚠️ Có {deviceListInfo.unreliableCount} máy phần cứng không tin cậy
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                {savedSuccess && (
                  <span style={{ color: 'var(--accent-emerald)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={15} /> Đã lưu và áp dụng cấu hình thành công!
                  </span>
                )}
              </div>
              <button type="submit" className="btn btn-primary">
                <Save size={16} /> Lưu Thay Đổi Cấu Hình
              </button>
            </div>
                    </form>

          {/* ======================================================== */}
          {/* ANTI-ROTE LEARNING SYSTEM CONFIGURATION (HỌC THẬT)       */}
          {/* ======================================================== */}
          <form onSubmit={handleSaveAntiRoteConfig} className="glass-panel" style={{ padding: '24px', marginTop: '16px', borderLeft: '4px solid #f59e0b' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', margin: 0, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={20} /> Cấu Hình Hệ Thống "Học Thật, Không Học Vẹt" (Anti-Rote)
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '4px 0 0 0' }}>
                  Thiết lập các ngưỡng phát hiện gian lận, cờ cảnh báo bế tắc và bảo vệ chuẩn độ thành thạo (Mastery)
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGÀY BẮT ĐẦU DẠY THỰC TẾ VỚI LỚP (START DATE)
                </label>
                <input
                  type="date"
                  className="input-field"
                  value={antiRoteStartDate}
                  onChange={(e) => setAntiRoteStartDate(e.target.value)}
                  style={{ width: '100%' }}
                />
                <p style={{ fontSize: '0.78rem', color: '#fbbf24', marginTop: '4px', fontStyle: 'italic' }}>
                  📌 <strong>Ghi chú quan trọng:</strong> Hãy đặt lại ngày này khi bắt đầu dạy thật với lớp để hệ thống bắt đầu tính ngày hoạt động chuẩn xác, tránh phạt thời gian trước đó.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG LỜI GIẢI CHUẨN PHỔ BIẾN (CANONICAL HASH RATIO)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="0.9"
                  className="input-field"
                  value={canonicalHashRatio}
                  onChange={(e) => setCanonicalHashRatio(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 0.30 (30%). Nếu ≥ 30% học sinh đạt AC có cùng hash chuẩn hóa thì coi là lời giải chuẩn ngắn, không tính là chép bài.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG TOKEN TỐI THIỂU ĐỂ SO HASH (TOKEN THRESHOLD)
                </label>
                <input
                  type="number"
                  min="10"
                  max="200"
                  className="input-field"
                  value={minTokenThreshold}
                  onChange={(e) => setMinTokenThreshold(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 25 tokens. Code dưới ngưỡng này không so hash để tránh báo động giả trên code mẫu ngắn.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG NỘP SAI LIÊN TIẾP KÍCH HOẠT CỜ ĐỎ
                </label>
                <input
                  type="number"
                  min="3"
                  max="30"
                  className="input-field"
                  value={consecutiveFails}
                  onChange={(e) => setConsecutiveFails(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 8 lần nộp sai liên tiếp không đạt AC sẽ ghi nhận Cờ Đỏ cảnh báo bế tắc cho giáo viên.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG NGÀY KHÔNG NỘP BÀI KÍCH HOẠT CỜ ĐỎ
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  className="input-field"
                  value={inactivityDays}
                  onChange={(e) => setInactivityDays(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 7 ngày. Tính từ ngày nộp gần nhất hoặc từ ngày bắt đầu dạy (tùy mốc nào mới hơn).
                </p>
              </div>
            </div>

            {/* Bật / Tắt theo từng chủ đề Roadmap */}
            <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#fbbf24', display: 'block' }}>
                    BẬT / TẮT TÍNH NĂNG ANTI-ROTE THEO CHỦ ĐỀ ROADMAP
                  </label>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                    Chủ đề được BẬT sẽ áp dụng 6 bước, thanh điểm Mastery, bài biến thể, tìm lỗi, kiểm tra. Chủ đề TẮT sẽ hiển thị tự do như roadmap cũ (không khóa học sinh).
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => {
                      const allTrue: Record<string, boolean> = {};
                      ROADMAP_TOPICS_LIST.forEach(t => allTrue[t.id] = true);
                      setTopicAntiRoteEnabled(allTrue);
                    }}
                  >
                    Bật tất cả
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => {
                      const phase03: Record<string, boolean> = {};
                      ROADMAP_TOPICS_LIST.forEach((t, idx) => phase03[t.id] = idx < 11);
                      setTopicAntiRoteEnabled(phase03);
                    }}
                  >
                    Mặc định (Phase 0-3)
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '8px', maxHeight: '250px', overflowY: 'auto', padding: '6px', background: 'rgba(0,0,0,0.15)', borderRadius: '8px' }}>
                {ROADMAP_TOPICS_LIST.map((topic, idx) => {
                  const isEnabled = topicAntiRoteEnabled[topic.id] !== undefined ? !!topicAntiRoteEnabled[topic.id] : (idx < 11);
                  return (
                    <label
                      key={topic.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: isEnabled ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 255, 255, 0.02)',
                        border: `1px solid ${isEnabled ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-subtle)'}`,
                        cursor: 'pointer',
                        fontSize: '0.78rem'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={(e) => {
                          setTopicAntiRoteEnabled(prev => ({
                            ...prev,
                            [topic.id]: e.target.checked
                          }));
                        }}
                      />
                      <span style={{ color: isEnabled ? 'var(--text-main)' : 'var(--text-muted)' }}>
                        <strong style={{ color: isEnabled ? 'var(--warning)' : 'inherit' }}>[{topic.id}]</strong> {topic.title}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                {antiRoteSavedSuccess && (
                  <span style={{ color: 'var(--accent-emerald)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={15} /> Đã lưu cấu hình Hệ thống Học thật thành công!
                  </span>
                )}
              </div>
              <button type="submit" className="btn btn-primary" style={{ background: '#d97706', borderColor: '#b45309' }}>
                <Save size={16} /> Lưu Cấu Hình Anti-Rote
              </button>
            </div>
          </form>

          {/* ==================================================== */}
          {/* LAN & CLOUDFLARE TUNNEL AUTO-UPDATE MANAGEMENT CARD  */}
          {/* ==================================================== */}
          <div id="js-sec-6" className="glass-card" style={{ scrollMarginTop: '16px', marginTop: '8px', borderLeft: '4px solid var(--ccj-primary, var(--primary))' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ArrowUpCircle size={22} style={{ color: 'var(--primary)' }} />
                <div>
                  <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Cập Nhật Tự Động Qua LAN &amp; Cloudflare Tunnel</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                    Phân phối bản cài đặt mới cho cả phòng máy nội bộ LAN và máy học sinh từ xa qua Tunnel (<code>chaucaojudge.xyz</code>)
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span className="badge" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)', border: '1px solid var(--border-medium)' }}>
                  Phiên bản hiện tại: v{currentAppVersion}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleTriggerCheckUpdate}
                  title="Kiểm tra bản cập nhật mới từ máy chủ"
                >
                  <RefreshCw size={13} /> Kiểm tra cập nhật
                </button>
              </div>
            </div>

            {publishMessage && (
              <div style={{
                background: 'var(--status-ac-bg)',
                border: '1px solid var(--status-ac-border)',
                color: 'var(--status-ac-text)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 14px',
                fontSize: '0.85rem',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <CheckCircle size={16} /> {publishMessage}
              </div>
            )}

            <div style={{
              background: 'var(--bg-surface-elevated)',
              padding: '16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              marginBottom: '16px'
            }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '10px' }}>
                BỘ CÀI ĐẶT ĐANG PHỤC VỤ MÁY CON (LAN &amp; TUNNEL CLIENTS)
              </div>

              {updateServerInfo?.latestInstaller ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-main)' }}>
                      {updateServerInfo.latestInstaller.fileName}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Phiên bản: <strong style={{ color: 'var(--status-ac-text)' }}>v{updateServerInfo.latestInstaller.version}</strong> • Dung lượng: <strong>{updateServerInfo.latestInstaller.fileSizeMB} MB</strong>
                      {updateServerInfo.latestInstaller.sha256 ? ` • SHA-256: ${String(updateServerInfo.latestInstaller.sha256).slice(0, 10)}...` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {updateServerInfo.latestInstaller.newerThanLegacy184 ? (
                      <span className="badge badge-ac">✓ Sẵn sàng nâng cấp máy cũ (v1.8.4+)</span>
                    ) : (
                      <span className="badge badge-tle">⚠️ Cần bản &gt; v1.8.4 để máy cũ tự nâng cấp</span>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  Chưa có bản cập nhật nào trong thư mục máy chủ. Hãy bấm chọn file <code>.exe</code> bên dưới hoặc đặt vào thư mục <code>updates/</code>.
                </div>
              )}
            </div>

            {tunnelCompatStatus && (
              <div style={{
                background: tunnelCompatStatus.ok ? 'var(--status-ac-bg)' : 'var(--status-tle-bg)',
                border: `1px solid ${tunnelCompatStatus.ok ? 'var(--status-ac-border)' : 'var(--status-tle-border)'}`,
                color: tunnelCompatStatus.ok ? 'var(--status-ac-text)' : 'var(--status-tle-text)',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 14px',
                fontSize: '0.83rem',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                {tunnelCompatStatus.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                <span>{tunnelCompatStatus.message}</span>
              </div>
            )}

            {/* Custom Updates Directory Configuration */}
            <div style={{
              marginBottom: '16px',
              padding: '12px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)'
            }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '6px' }}>
                Thư mục chứa bộ cài cập nhật (Tùy chỉnh)
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                Đang sử dụng: <code>{updateServerInfo?.updatesDir || '%APPDATA%\\SchoolJudge LAN\\updates'}</code>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <input
                  type="text"
                  data-testid="input-custom-updates-dir"
                  className="form-input"
                  value={customUpdatesDirInput}
                  onChange={(e) => setCustomUpdatesDirInput(e.target.value)}
                  placeholder="Để trống = mặc định (%APPDATA%\SchoolJudge LAN\updates), VD: D:\updates"
                  style={{ flex: 1, minWidth: '260px', fontSize: '0.82rem' }}
                />
                <button
                  type="button"
                  data-testid="btn-save-custom-updates-dir"
                  className="btn btn-outline btn-sm"
                  disabled={savingUpdatesDir}
                  onClick={handleSaveCustomUpdatesDir}
                >
                  {savingUpdatesDir ? 'Đang lưu...' : 'Lưu Thư Mục'}
                </button>
              </div>
            </div>

            <input
              ref={updateFileInputRef}
              type="file"
              accept=".exe,.deb,.AppImage,.tar.gz"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadUpdateFile(f);
              }}
            />

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                data-testid="btn-upload-update-installer"
                className="btn btn-primary"
                disabled={uploadingUpdatePct !== null}
                onClick={() => updateFileInputRef.current?.click()}
              >
                <UploadCloud size={16} />{' '}
                {uploadingUpdatePct !== null
                  ? `Đang tải lên (${uploadingUpdatePct}%)...`
                  : 'Tải Lên Bộ Cài (.exe) & Phát Cập Nhật Ngay'}
              </button>

              <button
                type="button"
                data-testid="btn-broadcast-update-now"
                className="btn btn-outline"
                disabled={broadcastingUpdate || !updateServerInfo?.latestInstaller}
                onClick={handleBroadcastUpdateNow}
              >
                <RefreshCw size={15} /> {broadcastingUpdate ? 'Đang phát...' : 'Phát Thông Báo Tới Học Sinh'}
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={handleVerifyTunnelReadiness}
                disabled={verifyingTunnelCompat}
              >
                <Globe size={16} /> {verifyingTunnelCompat ? 'Đang kiểm tra...' : 'Kiểm Tra Sẵn Sàng Cho Máy Cũ / Tunnel'}
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={handleOpenUpdatesFolder}
              >
                <FolderOpen size={16} /> Mở Thư Mục Cập Nhật (Explorer)
              </button>
            </div>

            <div style={{
              marginTop: '16px',
              padding: '12px 14px',
              background: 'var(--bg-surface-elevated)',
              borderRadius: 'var(--radius-sm)',
              border: '1px dashed var(--border-medium)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.65
            }}>
              <strong style={{ color: 'var(--text-main)' }}>Quy trình phát hành cập nhật qua LAN &amp; Cloudflare Tunnel:</strong><br />
              1. Đảm bảo version trong <code>package.json</code> lớn hơn bản đang cài trên máy học sinh (ví dụ: <code>1.8.4</code> &rarr; <code>1.9.0</code>)<br />
              2. Đóng gói bộ cài đặt bằng <code>npm run build:exe</code> (xuất ra <code>release/ChauCaoJudge_Setup_1.9.0.exe</code>)<br />
              3. Bấm <strong>"Chọn File .exe Để Phát Hành Cập Nhật"</strong> (và chạy <code>npm run tunnel</code> nếu có học sinh kết nối qua <code>https://chaucaojudge.xyz</code>) &rarr; Máy học sinh bản cũ sẽ tự động nhận thông báo, tải bộ cài mới (hỗ trợ tự nối tiếp HTTP Range nếu rớt mạng) và nâng cấp giữ nguyên dữ liệu đăng nhập! Đường dẫn tải trực tiếp trên trình duyệt: <code>/download</code>.
            </div>
          </div>

          {/* ============================================================== */}
          {/* DOCKER POSTGRESQL / SQL BACKUP -> SQLITE MIGRATION CARD        */}
          {/* ============================================================== */}
          <div className="glass-card" style={{ marginTop: '8px', borderLeft: '4px solid var(--accent-emerald)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Database size={22} style={{ color: 'var(--accent-emerald)' }} />
                <div>
                  <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Chuyển Dữ Liệu Từ Bản Cũ (Docker PostgreSQL &rarr; SQLite)</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                    Đồng bộ 1 chạm toàn bộ dữ liệu học sinh, đề thi, testcase và lịch sử bài nộp từ Docker PostgreSQL (cổng 5432) hoặc file <code>.sql</code> vào SQLite nhúng tốc độ cao
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => detectDockerPostgres(true)}
                  disabled={pgDetectLoading || migratingData || syncingRoadmap}
                >
                  <RefreshCw size={13} /> {pgDetectLoading ? 'Đang dò...' : 'Dò lại Docker PG'}
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowPgConfig(prev => !prev)}
                >
                  {showPgConfig ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  Cấu hình kết nối
                </button>
              </div>
            </div>

            {/* Auto-Detect Indicator Box */}
            <div style={{
              background: 'var(--bg-surface-elevated)',
              padding: '14px 16px',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              marginBottom: '14px'
            }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px' }}>
                TRẠNG THÁI NGUỒN DOCKER POSTGRESQL ({pgHost}:{pgPort} / {pgDatabase})
              </div>
              {pgDetectLoading ? (
                <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Loader2 size={15} /> Đang kiểm tra kết nối tới Docker PostgreSQL...
                </div>
              ) : pgDetectInfo?.reachable ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--status-ac-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <CheckCircle size={16} /> Đã phát hiện Docker PostgreSQL đang hoạt động!
                    </div>
                    <div style={{ fontSize: '0.81rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Tài khoản: <strong>{pgDetectInfo.counts?.users ?? 0}</strong> • Lớp: <strong>{pgDetectInfo.counts?.classes ?? 0}</strong> • Bài tập: <strong>{pgDetectInfo.counts?.problems ?? 0}</strong> • Testcase: <strong>{pgDetectInfo.counts?.test_cases ?? 0}</strong> • Kỳ thi: <strong>{pgDetectInfo.counts?.contests ?? 0}</strong> • Bài nộp: <strong>{pgDetectInfo.counts?.submissions ?? 0}</strong>
                    </div>
                  </div>
                  <span className="badge badge-ac">Sẵn Sàng Chuyển Ngay</span>
                </div>
              ) : (
                <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                  Docker PostgreSQL tại <code>{pgHost}:{pgPort}</code> hiện đang tắt (hoặc máy này không dùng Docker bản cũ). Bạn vẫn có thể bật container <code>chaucaojudge_db</code> rồi bấm <strong>Dò lại Docker PG</strong>, hoặc dùng nút <strong>Nhập Từ File Backup (.sql)</strong> bên dưới.
                </div>
              )}
            </div>

            {/* Collapsible Connection Settings */}
            {showPgConfig && (
              <div style={{
                background: 'var(--bg-surface-elevated)',
                padding: '16px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-medium)',
                marginBottom: '14px'
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>HOST</label>
                    <input type="text" className="input-field" value={pgHost} onChange={e => setPgHost(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>PORT</label>
                    <input type="text" className="input-field" value={pgPort} onChange={e => setPgPort(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>DATABASE</label>
                    <input type="text" className="input-field" value={pgDatabase} onChange={e => setPgDatabase(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>USER</label>
                    <input type="text" className="input-field" value={pgUser} onChange={e => setPgUser(e.target.value)} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>PASSWORD</label>
                    <input
                      type="password"
                      className="input-field"
                      value={pgPassword}
                      onChange={e => setPgPassword(e.target.value)}
                      placeholder="Để trống để dùng mật khẩu mặc định Docker"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Migration Result Banner */}
            {migrationStatus && (
              <div style={{
                background: migrationStatus.ok ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                border: `1px solid ${migrationStatus.ok ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
                color: migrationStatus.ok ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                borderRadius: 'var(--radius-sm)',
                padding: '12px 14px',
                fontSize: '0.84rem',
                marginBottom: '14px'
              }}>
                <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  {migrationStatus.ok ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
                  <span>{migrationStatus.title}</span>
                </div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', lineHeight: 1.5 }}>
                  {migrationStatus.details}
                </div>
              </div>
            )}

            <input
              ref={sqlFileInputRef}
              type="file"
              accept=".sql"
              style={{ display: 'none' }}
              onChange={handleSqlBackupFileSelected}
            />

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                padding: '10px 12px',
                marginBottom: '14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                cursor: (migratingData || syncingRoadmap) ? 'not-allowed' : 'pointer',
                opacity: (migratingData || syncingRoadmap) ? 0.7 : 1,
                fontSize: '0.83rem',
                lineHeight: 1.5,
                color: 'var(--text-main)'
              }}
            >
              <input
                type="checkbox"
                data-testid="checkbox-auto-sync-roadmap"
                checked={autoSyncRoadmapAfterMigration}
                onChange={e => setAutoSyncRoadmapAfterMigration(e.target.checked)}
                disabled={migratingData || syncingRoadmap}
                style={{
                  marginTop: '3px',
                  accentColor: 'var(--accent-emerald)',
                  width: '16px',
                  height: '16px',
                  flexShrink: 0,
                  cursor: 'inherit'
                }}
              />
              <span>
                Tự động ghi đè nâng cấp Lộ trình chuẩn v2.0 (9 Giai đoạn · 168 bài học · 340+ bài <code>RM_*</code> &amp; testcase) ngay sau khi đồng bộ — giữ nguyên toàn bộ học sinh, lớp, kỳ thi, bài nộp và bài giáo viên tự tạo.
              </span>
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleMigrateFromDockerPostgres}
                disabled={migratingData || syncingRoadmap}
              >
                <Database size={16} />
                {migratingData ? 'Đang chuyển dữ liệu an toàn...' : 'Chuyển Dữ Liệu Từ Docker Ngay'}
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => sqlFileInputRef.current?.click()}
                disabled={migratingData || syncingRoadmap}
              >
                <FileUp size={16} /> Nhập Từ File Backup (.sql)
              </button>

              <button
                type="button"
                data-testid="btn-sync-roadmap-curriculum"
                className="btn btn-outline"
                onClick={handleSyncRoadmapCurriculum}
                disabled={migratingData || syncingRoadmap}
                style={{
                  borderColor: 'var(--accent-emerald)',
                  color: 'var(--accent-emerald)'
                }}
              >
                {syncingRoadmap ? <Loader2 size={16} /> : <RefreshCw size={16} />}
                {syncingRoadmap ? 'Đang ghi đè đồng bộ Lộ trình v2.0...' : 'Ghi Đè Đồng Bộ Lộ Trình Chuẩn v2.0'}
              </button>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* ── MODAL: DANH SÁCH MÁY ĐÃ ĐĂNG KÝ (QUẢN LÝ THIẾT BỊ) ── */}
      {showDeviceModal && (
        <div className="modal-overlay" onClick={() => setShowDeviceModal(false)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '960px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '24px', borderRadius: '16px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  🖥️ DANH SÁCH MÁY ĐÃ ĐĂNG KÝ PHÒNG MÁY
                </h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Đối chiếu mã phần cứng (Mainboard+Disk+UUID) và MachineGuid Windows của từng tài khoản học sinh
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                onClick={() => setShowDeviceModal(false)}
              >
                ✕
              </button>
            </div>

            {/* Summary statistics bar */}
            {deviceListInfo && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>TỔNG MÁY ĐÃ ĐĂNG KÝ</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                    {deviceListInfo.totalRegistered} tài khoản
                  </div>
                </div>
                <div style={{ background: deviceListInfo.duplicateCount > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${deviceListInfo.duplicateCount > 0 ? 'rgba(239,68,68,0.3)' : 'var(--border-subtle)'}` }}>
                  <div style={{ fontSize: '0.72rem', color: deviceListInfo.duplicateCount > 0 ? '#f87171' : 'var(--text-muted)' }}>TRÙNG MÃ PHẦN CỨNG</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600, color: deviceListInfo.duplicateCount > 0 ? '#f87171' : 'var(--text-main)' }}>
                    {deviceListInfo.duplicateCount} tài khoản
                  </div>
                </div>
                <div style={{ background: deviceListInfo.unreliableCount > 0 ? 'rgba(245,158,11,0.1)' : 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${deviceListInfo.unreliableCount > 0 ? 'rgba(245,158,11,0.3)' : 'var(--border-subtle)'}` }}>
                  <div style={{ fontSize: '0.72rem', color: deviceListInfo.unreliableCount > 0 ? '#f59e0b' : 'var(--text-muted)' }}>PHẦN CỨNG KHÔNG TIN CẬY</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600, color: deviceListInfo.unreliableCount > 0 ? '#f59e0b' : 'var(--text-main)' }}>
                    {deviceListInfo.unreliableCount} máy
                  </div>
                </div>
              </div>
            )}

            {/* Device list table */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loadingDevices ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang tải danh sách thiết bị...</div>
              ) : !deviceListInfo || deviceListInfo.devices.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Chưa có thiết bị nào được đăng ký.</div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '8px 10px' }}>STT</th>
                      <th style={{ padding: '8px 10px' }}>Học sinh / Tài khoản</th>
                      <th style={{ padding: '8px 10px' }}>Lớp</th>
                      <th style={{ padding: '8px 10px' }}>Mã phần cứng (SHA)</th>
                      <th style={{ padding: '8px 10px' }}>MachineGuid (SHA)</th>
                      <th style={{ padding: '8px 10px' }}>Ngày đăng ký</th>
                      <th style={{ padding: '8px 10px' }}>Trạng thái</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deviceListInfo.devices.map((d: any, idx: number) => (
                      <tr
                        key={d.userId}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          background: d.isDuplicate ? 'rgba(239,68,68,0.06)' : (d.deviceUnreliable ? 'rgba(245,158,11,0.04)' : undefined)
                        }}
                      >
                        <td style={{ padding: '10px' }}>{idx + 1}</td>
                        <td style={{ padding: '10px' }}>
                          <div style={{ fontWeight: 600 }}>{d.fullName}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>@{d.username}</div>
                        </td>
                        <td style={{ padding: '10px' }}>{d.className || '-'}</td>
                        <td style={{ padding: '10px', fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }} title={d.deviceHardwareHash}>
                          {d.deviceHardwareHash ? `${d.deviceHardwareHash.slice(0, 10)}...` : '-'}
                        </td>
                        <td style={{ padding: '10px', fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }} title={d.deviceOsHash}>
                          {d.deviceOsHash ? `${d.deviceOsHash.slice(0, 10)}...` : '-'}
                        </td>
                        <td style={{ padding: '10px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {d.deviceRegisteredAt ? new Date(d.deviceRegisteredAt).toLocaleDateString('vi-VN') : '-'}
                        </td>
                        <td style={{ padding: '10px' }}>
                          {d.isDuplicate ? (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(239,68,68,0.2)', color: '#f87171', fontWeight: 600, fontSize: '0.74rem' }}>
                              ⚠️ Trùng với @{d.duplicateWith.join(', @')}
                            </span>
                          ) : d.deviceUnreliable ? (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.2)', color: '#f59e0b', fontWeight: 600, fontSize: '0.74rem' }} title={d.deviceUnreliable}>
                              ⚠️ Không tin cậy
                            </span>
                          ) : (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(16,185,129,0.15)', color: 'var(--verdict-ac)', fontWeight: 600, fontSize: '0.74rem' }}>
                              ✓ Hợp lệ
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => handleResetSingleDevice(d.userId, d.fullName)}
                            style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                            title="Xóa máy đã lưu để cho phép đăng ký lại máy mới"
                          >
                            Đặt lại máy
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Safe Confirmation Modal: Migrate Server Data Directory */}
      {showMigrateModal && pickedTargetProbe?.path && (
        <div
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !migratingDataDir) {
              setShowMigrateModal(false);
            }
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 6, 23, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-migrate-data-dir-title"
            data-testid="modal-confirm-data-migrate"
            style={{
              width: '100%',
              maxWidth: '580px',
              borderRadius: '14px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              boxShadow: '0 24px 64px rgba(0, 0, 0, 0.55)',
              overflow: 'hidden',
              color: 'var(--text-main)',
            }}
          >
            {/* Modal Header */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '16px 20px',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-elevated)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ShieldCheck size={22} style={{ color: '#34d399', flexShrink: 0 }} />
                <div>
                  <h3 id="modal-migrate-data-dir-title" style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>
                    Xác nhận di chuyển thư mục lưu dữ liệu
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Sao chép toàn bộ CSDL, Workspace học sinh &amp; Testcases sang ổ đĩa mới an toàn
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Đóng hộp thoại"
                disabled={migratingDataDir}
                onClick={() => setShowMigrateModal(false)}
                style={{ padding: '4px', minWidth: '28px', height: '28px' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Old -> New Path Comparison */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-code)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  fontSize: '0.8rem',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Thư mục nguồn hiện tại
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', wordBreak: 'break-all', marginTop: '2px' }}>
                    {storageInfo?.dataDir || '(Đang tải...)'}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#38bdf8', fontWeight: 600, fontSize: '0.74rem' }}>
                  <ArrowRight size={14} /> Chuyển sang thư mục mới
                </div>
                <div>
                  <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#34d399', textTransform: 'uppercase' }}>
                    Thư mục đích
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-main)', fontWeight: 600, wordBreak: 'break-all', marginTop: '2px' }}>
                    {pickedTargetProbe.path}
                  </div>
                </div>
              </div>

              {/* 4-Step Safe Workflow */}
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.8rem',
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: '8px', color: 'var(--text-main)' }}>
                  Quy trình di chuyển an toàn 4 bước:
                </div>
                <ol style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '5px', color: 'var(--text-secondary)' }}>
                  <li><strong>Bước 1 — WAL Checkpoint:</strong> Ghi xả toàn bộ giao dịch đang chờ vào tệp <code>schooljudge.db</code>.</li>
                  <li><strong>Bước 2 — Đóng SQLite an toàn:</strong> Ngắt ghi tạm thời để đảm bảo tệp CSDL nguyên vẹn tuyệt đối.</li>
                  <li><strong>Bước 3 — Sao chép &amp; Đối chiếu SHA-256:</strong> Sao chép toàn bộ CSDL, Workspace học sinh, Testcases, Uploads, Backups và kiểm tra khớp mã băm SHA-256 trước khi ghi cấu hình.</li>
                  <li><strong>Bước 4 — Tự khởi động lại:</strong> Máy chủ tự khởi động lại trên thư mục mới.</li>
                </ol>
              </div>

              {/* Non-Destructive Backup Pledge */}
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.38)',
                  color: '#34d399',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  Cam kết an toàn dữ liệu: Hệ thống <strong>KHÔNG xóa thư mục cũ</strong> — toàn bộ dữ liệu gốc được giữ nguyên 100% làm bản dự phòng.
                </span>
              </div>

              {migrateFeedback && !migrateFeedback.ok && (
                <div
                  style={{
                    padding: '9px 12px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.14)',
                    border: '1px solid rgba(239, 68, 68, 0.38)',
                    color: '#f87171',
                    fontSize: '0.78rem',
                  }}
                >
                  {migrateFeedback.text}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '10px',
                padding: '14px 20px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface-elevated)',
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={migratingDataDir}
                onClick={() => setShowMigrateModal(false)}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="btn-confirm-migrate-data-dir"
                disabled={migratingDataDir}
                onClick={() => void handleConfirmMigrateDataDir()}
              >
                {migratingDataDir ? (
                  <>
                    <Loader2 size={14} className="animate-spin" /> Đang sao chép &amp; đối chiếu SHA-256...
                  </>
                ) : (
                  <>
                    <ShieldCheck size={14} /> Bắt đầu chuyển dữ liệu an toàn
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div className="modal-overlay" onClick={() => !confirmBusy && setConfirmDialog(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '500px', padding: '22px', borderRadius: '14px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 600 }}>{confirmDialog.title}</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
              >
                ✕
              </button>
            </div>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', whiteSpace: 'pre-line', marginBottom: '18px', lineHeight: 1.5 }}>
              {confirmDialog.message}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={confirmBusy}
                onClick={() => setConfirmDialog(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await confirmDialog.onConfirm();
                    setConfirmDialog(null);
                  } catch (err: any) {
                    showToast('error', err?.message || 'Thao tác thất bại');
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
              >
                {confirmBusy ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 500,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            background: toast.type === 'success' ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
            border: `1px solid ${toast.type === 'success' ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
            color: toast.type === 'success' ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

