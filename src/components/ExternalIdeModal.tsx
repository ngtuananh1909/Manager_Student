import React, { useState, useEffect, useRef, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  X,
  Plug,
  FolderOpen,
  Download,
  Upload,
  Rocket,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Square,
  Sparkles,
  Package,
  Code2,
  Terminal,
  Cpu,
  FileCode2,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { isReducedMotionActive } from '../context/ThemeContext';

gsap.registerPlugin(useGSAP);

export interface DetectedIdeInfo {
  id: string;
  name: string;
  exePath: string | null;
  installed: boolean;
  supportsNativePlugin?: boolean;
  description?: string;
}

export interface ExternalIdeSyncSession {
  active: boolean;
  ideId: string;
  ideName: string;
  problemCode: string;
  workspaceDir: string;
  solutionPath?: string;
  companionOpen: boolean;
  lastSyncedAt?: string;
}

export interface ExternalIdeModalProps {
  isOpen: boolean;
  onClose: () => void;
  problemCode: string;
  problemTitle: string;
  code: string;
  sampleInput: string;
  inputFileName?: string;
  genCode?: string;
  bruteCode?: string;
  syncSession: ExternalIdeSyncSession | null;
  onSyncSessionChange: (session: ExternalIdeSyncSession | null) => void;
  onImportLocalCode: (newCode: string, fileName: string) => void;
}

const DEFAULT_IDE_CATALOG: DetectedIdeInfo[] = [
  {
    id: 'sublime',
    name: 'Sublime Text',
    exePath: null,
    installed: false,
    supportsNativePlugin: true,
    description: 'Siêu nhẹ, hỗ trợ cài Plugin Ctrl+B nộp bài trực tiếp về ChauCaoJudge.',
  },
  {
    id: 'codeblocks',
    name: 'Code::Blocks',
    exePath: null,
    installed: false,
    supportsNativePlugin: false,
    description: 'IDE C++ quen thuộc cho kỳ thi HSG & phòng máy trường học.',
  },
  {
    id: 'devcpp',
    name: 'Dev-C++',
    exePath: null,
    installed: false,
    supportsNativePlugin: false,
    description: 'Biên dịch nhanh, tương thích hoàn hảo với Thanh Nổi Submit 2 chiều.',
  },
  {
    id: 'vscode',
    name: 'VS Code',
    exePath: null,
    installed: false,
    supportsNativePlugin: true,
    description: 'Tự động tạo .vscode/tasks.json để Submit & Run ngay trong VS Code.',
  },
  {
    id: 'clion',
    name: 'CLion',
    exePath: null,
    installed: false,
    supportsNativePlugin: false,
    description: 'IDE JetBrains C++ chuyên sâu với debugger mạnh mẽ.',
  },
  {
    id: 'notepadpp',
    name: 'Notepad++',
    exePath: null,
    installed: false,
    supportsNativePlugin: false,
    description: 'Khởi động tức thì, phù hợp xem & sửa file test/code siêu lớn.',
  },
];

const IDE_BADGE_META: Record<string, { color: string; tag: string }> = {
  sublime: { color: '#f97316', tag: 'Ctrl+B Plugin' },
  codeblocks: { color: '#22c55e', tag: 'Chuẩn HSG / C++' },
  devcpp: { color: '#3b82f6', tag: 'Nhẹ & Quen thuộc' },
  vscode: { color: '#0ea5e9', tag: 'Auto tasks.json' },
  clion: { color: '#ec4899', tag: 'JetBrains C++' },
  notepadpp: { color: '#84cc16', tag: 'Siêu nhanh' },
  custom: { color: '#a855f7', tag: 'Tùy chỉnh .exe' },
};

function getIdeElectronApi(): Record<string, any> | null {
  if (typeof window === 'undefined') return null;
  const api = (window as any).electronAPI;
  if (!api || typeof api.launchExternalIde !== 'function') return null;
  return api;
}

export const ExternalIdeModal: React.FC<ExternalIdeModalProps> = ({
  isOpen,
  onClose,
  problemCode,
  problemTitle,
  code,
  sampleInput,
  inputFileName,
  genCode,
  bruteCode,
  syncSession,
  onSyncSessionChange,
  onImportLocalCode,
}) => {
  const electronApi = getIdeElectronApi();
  const isElectronBridge = Boolean(electronApi);

  const [ides, setIdes] = useState<DetectedIdeInfo[]>(DEFAULT_IDE_CATALOG);
  const [detecting, setDetecting] = useState(false);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [openCompanion, setOpenCompanion] = useState<boolean>(true);
  const [installingSublime, setInstallingSublime] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const modalScopeRef = useRef<HTMLDivElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const safeCodeName = (problemCode || 'SOLUTION').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 40) || 'SOLUTION';
  const safeInpName = inputFileName || `${safeCodeName.toLowerCase()}.inp`;

  const loadDetectedIdes = useCallback(async () => {
    if (!electronApi?.detectIdes) {
      setIdes(DEFAULT_IDE_CATALOG);
      return;
    }
    setDetecting(true);
    try {
      const res = await electronApi.detectIdes();
      const list: DetectedIdeInfo[] = Array.isArray(res)
        ? res
        : Array.isArray(res?.ides)
          ? res.ides
          : DEFAULT_IDE_CATALOG;
      if (list.length > 0) {
        setIdes(list);
      }
    } catch {
      setIdes(DEFAULT_IDE_CATALOG);
    } finally {
      setDetecting(false);
    }
  }, [electronApi]);

  useEffect(() => {
    if (!isOpen) return;
    setStatusBanner(null);
    void loadDetectedIdes();
  }, [isOpen, loadDetectedIdes]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  useGSAP(
    () => {
      if (!isOpen || !modalScopeRef.current) return;
      const skip =
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true';
      if (skip) return;
      gsap.fromTo(
        '.ext-ide-modal-card',
        { autoAlpha: 0, scale: 0.98, y: 12 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity,visibility' }
      );
    },
    { scope: modalScopeRef, dependencies: [isOpen], revertOnUpdate: true }
  );

  if (!isOpen) return null;

  const handleLaunchIde = async (ide: DetectedIdeInfo) => {
    if (!electronApi?.launchExternalIde) {
      setStatusBanner({
        type: 'info',
        text: 'Tính năng tự khởi chạy IDE & Thanh Nổi Always-On-Top khả dụng trên ChauCaoJudge Desktop App. Ở trình duyệt, bạn có thể dùng nút Tải file .cpp & Nạp lại ở bên dưới.',
      });
      return;
    }
    setLaunchingId(ide.id);
    setStatusBanner(null);
    try {
      const res = await electronApi.launchExternalIde({
        ideId: ide.id,
        exePath: ide.exePath || undefined,
        problemCode: safeCodeName,
        problemTitle,
        code,
        sampleInput,
        inputFileName: safeInpName,
        genCode,
        bruteCode,
        openCompanion,
      });
      if (!res?.ok) {
        setStatusBanner({
          type: 'error',
          text: res?.error || `Không thể mở ${ide.name}. Hãy thử chọn lại đường dẫn .exe tùy chỉnh.`,
        });
        return;
      }
      const nextSession: ExternalIdeSyncSession = {
        active: true,
        ideId: ide.id,
        ideName: res.ideName || ide.name,
        problemCode: safeCodeName,
        workspaceDir: res.workspaceDir || '',
        solutionPath: res.solutionPath || '',
        companionOpen: Boolean(res.companionOpened ?? openCompanion),
        lastSyncedAt: new Date().toLocaleTimeString(),
      };
      onSyncSessionChange(nextSession);
      setStatusBanner({
        type: 'success',
        text: `Đã mở ${nextSession.ideName} & bật đồng bộ 2 chiều với ${safeCodeName}.cpp! Mọi lần nhấn Ctrl+S sẽ tự cập nhật vào ChauCaoJudge.`,
      });
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || `Lỗi khi khởi chạy ${ide.name}.` });
    } finally {
      setLaunchingId(null);
    }
  };

  const handlePickCustomExe = async () => {
    if (!electronApi?.pickCustomIde) {
      setStatusBanner({
        type: 'info',
        text: 'Chọn file .exe tùy chỉnh khả dụng trên ứng dụng Desktop (Electron).',
      });
      return;
    }
    setStatusBanner(null);
    try {
      const picked = await electronApi.pickCustomIde();
      if (picked?.canceled) return;
      if (picked?.exePath) {
        if (Array.isArray(picked.ides) && picked.ides.length > 0) {
          setIdes(picked.ides);
        } else {
          await loadDetectedIdes();
        }
        setStatusBanner({
          type: 'success',
          text: `Đã lưu IDE tùy chỉnh: ${picked.exePath}`,
        });
      } else if (picked?.error) {
        setStatusBanner({ type: 'error', text: picked.error });
      }
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || 'Không thể mở hộp thoại chọn tệp .exe.' });
    }
  };

  const handleInstallSublimePlugin = async () => {
    if (!electronApi?.installSublimePlugin) {
      setStatusBanner({
        type: 'info',
        text: 'Cài tự động ChauCaoJudge.sublime-build (Ctrl+B Submit/Run) khả dụng trên ứng dụng Desktop.',
      });
      return;
    }
    setInstallingSublime(true);
    setStatusBanner(null);
    try {
      const res = await electronApi.installSublimePlugin();
      if (res?.ok) {
        setStatusBanner({
          type: 'success',
          text: res.message || `Đã cài Plugin Sublime Text thành công (${res.filePath || 'ChauCaoJudge.sublime-build'})! Nhấn Ctrl+Shift+B trong Sublime để chọn Submit / Run.`,
        });
      } else {
        setStatusBanner({
          type: 'error',
          text: res?.error || 'Không tìm thấy thư mục Packages/User của Sublime Text.',
        });
      }
    } catch (err: any) {
      setStatusBanner({ type: 'error', text: err?.message || 'Lỗi khi cài Plugin Sublime Text.' });
    } finally {
      setInstallingSublime(false);
    }
  };

  const handleToggleCompanionLive = async (nextVal: boolean) => {
    setOpenCompanion(nextVal);
    if (electronApi?.toggleIdeCompanion && syncSession?.active) {
      try {
        await electronApi.toggleIdeCompanion(nextVal, {
          problemCode: safeCodeName,
          statusText: 'Đang đồng bộ 2 chiều',
          tone: 'idle',
        });
        onSyncSessionChange({ ...syncSession, companionOpen: nextVal });
      } catch {
        // ignore transient IPC error
      }
    }
  };

  const handleStopSync = async () => {
    try {
      if (electronApi?.stopIdeWatch) await electronApi.stopIdeWatch();
      if (electronApi?.toggleIdeCompanion) await electronApi.toggleIdeCompanion(false);
    } catch {
      // ignore
    }
    onSyncSessionChange(null);
    setStatusBanner({ type: 'info', text: 'Đã ngắt đồng bộ IDE ngoài và đóng Thanh Nổi.' });
  };

  const handleOpenFolder = async () => {
    if (electronApi?.openIdeWorkspaceFolder && syncSession?.workspaceDir) {
      await electronApi.openIdeWorkspaceFolder(syncSession.workspaceDir);
    }
  };

  // Web Browser Fallback: Download .cpp + .inp
  const handleDownloadWorkspaceFiles = () => {
    const triggerDl = (filename: string, content: string) => {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    };
    triggerDl(`${safeCodeName}.cpp`, code || '');
    if (sampleInput) {
      window.setTimeout(() => triggerDl(safeInpName, sampleInput), 180);
    }
    setStatusBanner({
      type: 'success',
      text: `Đã tải xuống ${safeCodeName}.cpp${sampleInput ? ` và ${safeInpName}` : ''}! Mở file trong IDE yêu thích rồi nạp lại khi làm xong.`,
    });
  };

  const handleImportLocalCpp = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 512 * 1024) {
      setStatusBanner({ type: 'error', text: 'Tệp mã nguồn quá lớn (tối đa 512 KB).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result ?? '');
      onImportLocalCode(txt, file.name);
      setStatusBanner({
        type: 'success',
        text: `Đã nạp mã nguồn từ "${file.name}" (${txt.length.toLocaleString('vi-VN')} ký tự) vào trình soạn thảo!`,
      });
    };
    reader.readAsText(file, 'utf-8');
  };

  const getIdeIcon = (id: string, color: string) => {
    if (id === 'sublime') return <Terminal size={18} style={{ color }} />;
    if (id === 'codeblocks') return <Layers size={18} style={{ color }} />;
    if (id === 'devcpp') return <Cpu size={18} style={{ color }} />;
    if (id === 'vscode') return <Code2 size={18} style={{ color }} />;
    return <FileCode2 size={18} style={{ color }} />;
  };

  return (
    <div
      ref={modalScopeRef}
      className="modal-overlay"
      data-testid="external-ide-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Kết Nối IDE Ngoài & Plugin Submit"
      style={{ zIndex: 2550, padding: '20px' }}
      onClick={onClose}
    >
      <div
        className="glass-panel ext-ide-modal-card"
        style={{
          width: '100%',
          maxWidth: '820px',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          padding: 0,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '15px 20px',
            background: 'var(--bg-surface-elevated)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.2), rgba(168, 85, 247, 0.2))',
                border: '1px solid rgba(56, 189, 248, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-cyan)',
                flexShrink: 0,
              }}
            >
              <Plug size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.06rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Kết Nối IDE Ngoài & Plugin Submit ({safeCodeName}.cpp)
              </h3>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                Code bằng Sublime Text, Code::Blocks, Dev-C++, VS Code với đồng bộ 2 chiều & Thanh Nổi Submit
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isElectronBridge && (
              <button
                type="button"
                className="btn btn-outline btn-xs ccj-pressable"
                onClick={() => void loadDetectedIdes()}
                disabled={detecting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '5px 9px' }}
                title="Quét lại các IDE đã cài trên máy"
              >
                <RefreshCw size={12} className={detecting ? 'animate-spin' : ''} /> Quét lại
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline btn-xs ccj-pressable"
              onClick={onClose}
              aria-label="Đóng hộp thoại IDE Ngoài"
              style={{ padding: '6px' }}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overscrollBehavior: 'contain',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          {/* Status Banner */}
          {statusBanner && (
            <div
              data-testid="external-ide-status-banner"
              style={{
                padding: '10px 13px',
                borderRadius: '11px',
                fontSize: '0.8rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background:
                  statusBanner.type === 'success'
                    ? 'rgba(16, 185, 129, 0.14)'
                    : statusBanner.type === 'error'
                      ? 'rgba(244, 63, 94, 0.14)'
                      : 'rgba(56, 189, 248, 0.12)',
                border: `1px solid ${
                  statusBanner.type === 'success'
                    ? 'rgba(16, 185, 129, 0.4)'
                    : statusBanner.type === 'error'
                      ? 'rgba(244, 63, 94, 0.4)'
                      : 'rgba(56, 189, 248, 0.35)'
                }`,
                color:
                  statusBanner.type === 'success'
                    ? 'var(--accent-emerald)'
                    : statusBanner.type === 'error'
                      ? 'var(--accent-rose)'
                      : 'var(--accent-cyan)',
              }}
            >
              {statusBanner.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
              <span>{statusBanner.text}</span>
            </div>
          )}

          {/* Active Live Sync Card */}
          {syncSession?.active && (
            <div
              data-testid="external-ide-active-sync"
              style={{
                padding: '12px 15px',
                borderRadius: '14px',
                background: 'rgba(16, 185, 129, 0.1)',
                border: '1.5px solid rgba(16, 185, 129, 0.42)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 800, color: 'var(--accent-emerald)' }}>
                  <span
                    style={{
                      width: '9px',
                      height: '9px',
                      borderRadius: '50%',
                      background: '#10b981',
                      boxShadow: '0 0 10px #10b981',
                      display: 'inline-block',
                    }}
                  />
                  Đang đồng bộ 2 chiều với {syncSession.problemCode}.cpp ({syncSession.ideName})
                </div>
                {syncSession.workspaceDir && (
                  <div style={{ fontSize: '0.73rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    📁 {syncSession.workspaceDir}
                    {syncSession.lastSyncedAt ? ` • Đồng bộ lúc ${syncSession.lastSyncedAt}` : ''}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {syncSession.workspaceDir && (
                  <button
                    type="button"
                    className="btn btn-outline btn-xs ccj-pressable"
                    onClick={() => void handleOpenFolder()}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <FolderOpen size={13} /> Mở thư mục
                  </button>
                )}
                <button
                  type="button"
                  data-testid="btn-stop-ide-sync"
                  className="btn btn-outline btn-xs ccj-pressable"
                  onClick={() => void handleStopSync()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', color: 'var(--accent-rose)', borderColor: 'rgba(244, 63, 94, 0.45)' }}
                >
                  <Square size={12} /> Ngắt đồng bộ
                </button>
              </div>
            </div>
          )}

          {/* Top Controls Strip: Always-On-Top HUD Toggle + Sublime Plugin Installer */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
              gap: '12px',
            }}
          >
            <label
              data-testid="toggle-always-on-top-hud"
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                background: 'var(--bg-surface-elevated)',
                border: `1.5px solid ${openCompanion ? 'rgba(99, 102, 241, 0.5)' : 'var(--border-subtle)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '9px' }}>
                <Sparkles size={16} style={{ color: 'var(--primary-light)', marginTop: '2px', flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    Ghim Thanh Nổi Submit / Chạy Thử trên IDE
                  </div>
                  <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Always-On-Top HUD nổi gọn góc phải màn hình: Nộp bài, Chạy thử, Sinh test & xem điểm ngay trên IDE ngoài.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={openCompanion}
                onChange={(e) => void handleToggleCompanionLive(e.target.checked)}
                style={{ width: '17px', height: '17px', accentColor: 'var(--primary)', flexShrink: 0 }}
              />
            </label>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Package size={15} style={{ color: '#f97316', flexShrink: 0 }} />
                  Plugin Ctrl+B cho Sublime Text
                </div>
                <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Tự cài <code style={{ fontFamily: 'var(--font-mono)' }}>ChauCaoJudge.sublime-build</code> để Submit/Run trực tiếp bằng phím tắt.
                </div>
              </div>
              <button
                type="button"
                data-testid="btn-install-sublime-plugin"
                className="btn btn-secondary btn-xs ccj-pressable"
                disabled={installingSublime}
                onClick={() => void handleInstallSublimePlugin()}
                style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700, padding: '6px 10px' }}
              >
                <Package size={13} /> {installingSublime ? 'Đang cài...' : 'Cài Plugin Ctrl+B'}
              </button>
            </div>
          </div>

          {/* IDE Cards Grid */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 800, color: 'var(--text-main)' }}>
                Chọn IDE lập trình C++ trên máy của bạn
              </span>
              <button
                type="button"
                data-testid="btn-pick-custom-ide"
                className="btn btn-outline btn-xs ccj-pressable"
                onClick={() => void handlePickCustomExe()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}
              >
                <FolderOpen size={13} /> + Chọn file .exe tùy chỉnh
              </button>
            </div>

            <div
              data-testid="external-ide-grid"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: '10px' }}
            >
              {ides.map((ide) => {
                const meta = IDE_BADGE_META[ide.id] || { color: '#6366f1', tag: 'External IDE' };
                const isThisActive = syncSession?.active && syncSession.ideId === ide.id;
                const isLaunching = launchingId === ide.id;
                return (
                  <div
                    key={ide.id}
                    data-testid={`ide-card-${ide.id}`}
                    className="theme-sharing-card"
                    style={{
                      padding: '12px 14px',
                      borderColor: isThisActive ? 'var(--accent-emerald)' : undefined,
                      boxShadow: isThisActive ? '0 0 0 2px rgba(16, 185, 129, 0.25)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                        <div
                          style={{
                            width: '34px',
                            height: '34px',
                            borderRadius: '9px',
                            background: `${meta.color}1c`,
                            border: `1px solid ${meta.color}44`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {getIdeIcon(ide.id, meta.color)}
                        </div>
                        <div>
                          <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-main)' }}>
                            {ide.name}
                          </div>
                          <span
                            style={{
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              color: meta.color,
                              background: `${meta.color}18`,
                              padding: '1px 6px',
                              borderRadius: '999px',
                            }}
                          >
                            {meta.tag}
                          </span>
                        </div>
                      </div>

                      {isElectronBridge && (
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            whiteSpace: 'nowrap',
                            background: ide.installed ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-app)',
                            color: ide.installed ? 'var(--accent-emerald)' : 'var(--text-muted)',
                            border: `1px solid ${ide.installed ? 'rgba(16, 185, 129, 0.35)' : 'var(--border-subtle)'}`,
                          }}
                        >
                          {ide.installed ? '✓ Đã cài đặt' : 'Chưa tìm thấy'}
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {ide.description || 'Mở nhanh tệp mã nguồn C++ và tự đồng bộ khi lưu (Ctrl+S).'}
                    </div>

                    {ide.exePath && (
                      <div
                        style={{
                          fontSize: '0.67rem',
                          fontFamily: 'var(--font-mono)',
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={ide.exePath}
                      >
                        {ide.exePath}
                      </div>
                    )}

                    <button
                      type="button"
                      data-testid={`btn-launch-ide-${ide.id}`}
                      className={`btn ${ide.installed || !isElectronBridge ? 'btn-primary' : 'btn-outline'} btn-xs ccj-pressable`}
                      disabled={isLaunching || (isElectronBridge && !ide.installed)}
                      onClick={() => void handleLaunchIde(ide)}
                      style={{
                        marginTop: 'auto',
                        width: '100%',
                        justifyContent: 'center',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '7px 10px',
                        fontWeight: 700,
                        fontSize: '0.76rem',
                      }}
                    >
                      <Rocket size={13} />
                      {isLaunching ? 'Đang khởi chạy...' : `Mở bằng ${ide.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Web Browser Fallback Bridge (also useful in Electron for quick manual export/import) */}
          <div
            data-testid="external-ide-web-fallback"
            style={{
              padding: '13px 15px',
              borderRadius: '14px',
              background: 'var(--bg-surface-elevated)',
              border: '1px dashed var(--border-medium)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ExternalLink size={14} style={{ color: 'var(--accent-amber)' }} />
                {isElectronBridge
                  ? 'Xuất / Nạp nhanh file thủ công'
                  : 'Chế độ Trình duyệt Web — Cầu nối File Thủ Công'}
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '3px', lineHeight: 1.45 }}>
                {isElectronBridge
                  ? 'Hoặc tải bộ file .cpp / .inp ra ngoài và nạp lại bất cứ lúc nào.'
                  : 'Tải nhanh file bài làm về mở bằng Sublime / Code::Blocks / Dev-C++, rồi nạp lại .cpp để nộp bài. Dùng ChauCaoJudge Desktop App để bật tự động đồng bộ Ctrl+S & Thanh Nổi Submit Always-On-Top!'}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <input
                ref={importFileRef}
                type="file"
                accept=".cpp,.cc,.cxx,.c,.h,.hpp,.txt"
                onChange={handleImportLocalCpp}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                data-testid="btn-download-ide-files"
                className="btn btn-outline btn-xs ccj-pressable"
                onClick={handleDownloadWorkspaceFiles}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 10px', fontWeight: 700 }}
              >
                <Download size={13} /> Tải {safeCodeName}.cpp &amp; {safeInpName}
              </button>
              <button
                type="button"
                data-testid="btn-import-ide-cpp"
                className="btn btn-secondary btn-xs ccj-pressable"
                onClick={() => importFileRef.current?.click()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 10px', fontWeight: 700 }}
              >
                <Upload size={13} /> Nạp lại file .cpp từ máy
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ExternalIdeModal;
