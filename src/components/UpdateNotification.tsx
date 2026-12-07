import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useNetwork } from '../context/NetworkContext';
import { Download, RefreshCw, X, CheckCircle, AlertTriangle, ArrowUpCircle, Loader2, Sparkles, FolderOpen, Globe, Wifi } from 'lucide-react';

interface UpdateInfo {
  updateAvailable: boolean;
  latestVersion?: string;
  clientVersion?: string;
  fileName?: string;
  fileSize?: number;
  fileSizeMB?: string;
  message?: string;
  manifest?: any;
}

interface DownloadProgress {
  percent: number;
  downloadedMB: string;
  totalMB: string;
  version: string;
}

type UpdateStatus = 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error' | 'up-to-date' | 'success-updated';

function isTunnelEndpoint(rawUrl: string): boolean {
  if (!rawUrl) return false;
  try {
    const normalized = rawUrl.startsWith('http://') || rawUrl.startsWith('https://') ? rawUrl : `http://${rawUrl}`;
    const parsed = new URL(normalized);
    if (parsed.protocol === 'https:') return true;
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.local') || host.endsWith('.lan')) {
      return false;
    }
    const ipv4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
    if (ipv4) {
      const a = Number(ipv4[1]);
      const b = Number(ipv4[2]);
      if (
        a === 10 ||
        a === 127 ||
        (a === 192 && b === 168) ||
        (a === 172 && b >= 16 && b <= 31) ||
        (a === 169 && b === 254)
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export const UpdateNotification: React.FC = () => {
  const { serverUrl, isConnected, socket } = useNetwork();
  const [status, setStatus] = useState<UpdateStatus>('idle');
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [dismissed, setDismissed] = useState(false);
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [updatedVersion, setUpdatedVersion] = useState<string>('');
  const [autoInstallCountdown, setAutoInstallCountdown] = useState<number | null>(null);

  const electronAPI = (window as any).electronAPI;
  const timerRef = useRef<any>(null);
  const statusRef = useRef<UpdateStatus>(status);
  statusRef.current = status;
  const lastAutoCheckRef = useRef<number>(0);
  const isTunnel = useMemo(() => isTunnelEndpoint(serverUrl), [serverUrl]);

  // Helper check if student is actively taking an exam or solving a problem
  const isExamActive = () => {
    try {
      const hash = window.location.hash || '';
      return hash.includes('/student/exam') || hash.includes('/student/problem');
    } catch {
      return false;
    }
  };

  // Get current version on mount & check if app just updated
  useEffect(() => {
    if (electronAPI?.getAppVersion) {
      electronAPI.getAppVersion().then((v: string) => setCurrentVersion(v));
    }
    if (electronAPI?.checkJustUpdated) {
      electronAPI.checkJustUpdated().then((res: any) => {
        if (res?.justUpdated) {
          setUpdatedVersion(res.version || res.targetVersion || '');
          setStatus('success-updated');
          setDismissed(false);

          // Auto-dismiss success toast after 6 seconds
          setTimeout(() => {
            setStatus('idle');
          }, 6000);
        }
      });
    }
  }, []);

  // Listen for download progress
  useEffect(() => {
    if (electronAPI?.onUpdateProgress) {
      const unsubscribe = electronAPI.onUpdateProgress((data: DownloadProgress) => {
        setProgress(data);
      });
      return typeof unsubscribe === 'function' ? unsubscribe : undefined;
    }
  }, []);

  // Check update logic
  const handleCheckUpdate = useCallback(async (isManual = false) => {
    if (!electronAPI?.checkForUpdate || !serverUrl) return;

    // Do not disrupt active exams on auto-checks
    if (!isManual && isExamActive()) {
      return;
    }

    setStatus('checking');
    setErrorMessage('');

    try {
      const result = await electronAPI.checkForUpdate(serverUrl);

      if (!result.success) {
        if (isManual) {
          setErrorMessage(result.error || 'Không thể kiểm tra bản cập nhật.');
          setStatus('error');
        } else {
          setStatus('idle');
        }
        return;
      }

      setUpdateInfo(result);

      if (result.updateAvailable) {
        const targetVer = result.manifest?.version || result.latestVersion;
        // Kiểm tra xem người dùng đã chọn bỏ qua phiên bản này hay chưa
        if (!isManual && targetVer && localStorage.getItem(`ccj_skip_update_${targetVer}`) === 'true') {
          setStatus('idle');
          return;
        }

        setStatus('available');
        setDismissed(false);
      } else {
        if (isManual) {
          setStatus('up-to-date');
          setDismissed(false);
          setTimeout(() => setStatus('idle'), 4000);
        } else {
          setStatus('idle');
        }
      }
    } catch (err: any) {
      if (isManual) {
        setErrorMessage(err.message || 'Lỗi kết nối máy chủ cập nhật.');
        setStatus('error');
      } else {
        setStatus('idle');
      }
    }
  }, [serverUrl]);

  // Fast auto-check when connected (2s after connection) + periodic/focus re-check so late admin updates are never missed
  useEffect(() => {
    if (!isConnected || !electronAPI?.checkForUpdate || !serverUrl) return;

    const runAutoCheckIfReady = (minGapMs = 0) => {
      if (isExamActive()) return;
      const cur = statusRef.current;
      if (cur === 'checking' || cur === 'downloading' || cur === 'downloaded' || cur === 'installing' || cur === 'available') {
        return;
      }
      const now = Date.now();
      if (minGapMs > 0 && now - lastAutoCheckRef.current < minGapMs) return;
      lastAutoCheckRef.current = now;
      handleCheckUpdate(false);
    };

    const initialTimer = setTimeout(() => {
      runAutoCheckIfReady(0);
    }, 2000);

    const periodicTimer = setInterval(() => {
      runAutoCheckIfReady(170000);
    }, 180000);

    const onWindowFocus = () => {
      runAutoCheckIfReady(60000);
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(periodicTimer);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [isConnected, serverUrl, handleCheckUpdate]);

  // Real-time update broadcast from Teacher Host via Socket.IO (works on BOTH Electron Desktop & Web Browser!)
  useEffect(() => {
    if (!socket) return;
    const onBroadcastUpdate = (data: any) => {
      if (isExamActive()) return;
      console.log('[Auto-Update] Received broadcast from server:', data);
      const broadcastVer = data?.version ? String(data.version) : '';
      if (broadcastVer) {
        try { localStorage.removeItem(`ccj_skip_update_${broadcastVer}`); } catch {}
      }
      setDismissed(false);
      if (electronAPI?.checkForUpdate) {
        handleCheckUpdate(true);
      } else if (broadcastVer) {
        setUpdateInfo({
          updateAvailable: true,
          latestVersion: broadcastVer,
          fileName: data?.fileName,
          fileSize: data?.fileSize,
          fileSizeMB: data?.fileSizeMB,
          message: `Giáo viên vừa phát hành phiên bản mới v${broadcastVer}.`
        });
        setStatus('available');
      }
    };
    socket.on('system:update_available', onBroadcastUpdate);
    return () => {
      socket.off('system:update_available', onBroadcastUpdate);
    };
  }, [socket, handleCheckUpdate]);

  // Listen for manual check trigger from Settings or Navbar
  useEffect(() => {
    const handleManualTrigger = () => {
      setDismissed(false);
      handleCheckUpdate(true);
    };
    window.addEventListener('check-app-update-now', handleManualTrigger);
    return () => {
      window.removeEventListener('check-app-update-now', handleManualTrigger);
    };
  }, [handleCheckUpdate]);

  const handleDownload = useCallback(async () => {
    if (!serverUrl) return;
    if (!electronAPI?.downloadUpdate) {
      // Browser fallback: trigger direct download from Admin's LAN/Tunnel server
      window.open(`${serverUrl}/api/update/download?platform=win32`, '_blank', 'noopener,noreferrer');
      setDismissed(true);
      setStatus('idle');
      return;
    }

    setStatus('downloading');
    setProgress({ percent: 0, downloadedMB: '0', totalMB: '0', version: '' });

    try {
      const result = await electronAPI.downloadUpdate(serverUrl);

      if (result.success) {
        setStatus('downloaded');
        // Countdown 4 seconds before auto-restarting to install
        setAutoInstallCountdown(4);
      } else {
        setErrorMessage(result.error || 'Lỗi khi tải bản cập nhật.');
        setStatus('error');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Lỗi không xác định.');
      setStatus('error');
    }
  }, [serverUrl]);

  const handleInstall = useCallback(async () => {
    if (!electronAPI?.installUpdate) return;

    setStatus('installing');

    try {
      const result = await electronAPI.installUpdate();
      if (!result.success) {
        setErrorMessage(result.error || 'Lỗi khi cài đặt.');
        setStatus('error');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Lỗi khi cài đặt.');
      setStatus('error');
    }
  }, []);

  const handleOpenInstaller = useCallback(async () => {
    if (!electronAPI?.openInstaller) return;
    try {
      const res = await electronAPI.openInstaller();
      if (res?.success) {
        setStatus('idle');
        setDismissed(true);
      } else {
        setErrorMessage(res?.error || 'Không thể mở file cài đặt.');
        setStatus('error');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Lỗi khi mở file cài đặt.');
      setStatus('error');
    }
  }, []);

  // Auto-install countdown effect
  useEffect(() => {
    if (status === 'downloaded' && autoInstallCountdown !== null) {
      if (autoInstallCountdown > 0) {
        timerRef.current = setTimeout(() => {
          setAutoInstallCountdown(prev => (prev !== null ? prev - 1 : null));
        }, 1000);
      } else {
        handleInstall();
      }
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [status, autoInstallCountdown, handleInstall]);

  const handleDismiss = () => {
    setDismissed(true);
    if (status === 'up-to-date') setStatus('idle');
  };

  const handleSkipThisVersion = () => {
    const targetVer = updateInfo?.latestVersion || updateInfo?.manifest?.version;
    if (targetVer) {
      localStorage.setItem(`ccj_skip_update_${targetVer}`, 'true');
    }
    setDismissed(true);
    setStatus('idle');
  };

  // Don't render if dismissed or idle/checking
  if (dismissed && status !== 'downloading' && status !== 'downloaded' && status !== 'installing') return null;
  if (status === 'idle' || status === 'checking') return null;

  const transportLabel = isTunnel ? 'Tải qua máy chủ Tunnel' : 'Tải nội bộ LAN tốc độ cao';

  return (
    <div style={styles.toastOverlay}>
      <div className="update-toast-card" style={styles.toastCard}>
        {/* Close button */}
        {status !== 'downloading' && status !== 'installing' && status !== 'downloaded' && (
          <button
            style={styles.closeBtn}
            onClick={handleDismiss}
            title="Đóng thông báo"
          >
            <X size={16} />
          </button>
        )}

        {/* 1. UPDATE AVAILABLE: SLEEK FLOATING CARD */}
        {status === 'available' && updateInfo && (
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <div style={styles.iconBoxIndigo}>
                <ArrowUpCircle size={26} style={{ color: 'var(--primary)' }} />
              </div>

              <div style={{ flex: 1, paddingRight: 20 }}>
                <div style={styles.badgeTop}>
                  <Sparkles size={11} style={{ color: 'var(--primary)' }} />
                  <span>BẢN CẬP NHẬT MỚI</span>
                </div>

                <h3 style={styles.cardTitle}>
                  Phiên bản v{updateInfo.latestVersion || updateInfo.manifest?.version} đã sẵn sàng
                </h3>

                <p style={styles.cardDesc}>
                  Máy chủ đã phát hành bản cập nhật mới (đang dùng: v{currentVersion || '1.9.0'}). Bạn nên cập nhật để đồng bộ tốt nhất.
                </p>

                {updateInfo.fileSizeMB && (
                  <div style={styles.metaRow}>
                    <span>Dung lượng: <strong style={{ color: 'var(--text-main)' }}>{updateInfo.fileSizeMB} MB</strong></span>
                    <span>•</span>
                    <span style={{ color: 'var(--status-ac-text)', display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600 }}>
                      {isTunnel ? <Globe size={12} /> : <Wifi size={12} />}
                      {transportLabel}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div style={styles.actionRow}>
              <button className="btn btn-primary" style={styles.btnPrimary} onClick={handleDownload}>
                <Download size={15} />
                Cập nhật ngay
              </button>
              <button className="btn btn-outline" style={styles.btnSecondary} onClick={handleSkipThisVersion} title="Không hiện lại thông báo cho phiên bản này">
                Bỏ qua bản này
              </button>
            </div>
          </div>
        )}

        {/* 2. DOWNLOADING */}
        {status === 'downloading' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <Loader2 size={24} style={{ color: 'var(--primary)', animation: 'spin 1s linear infinite', flexShrink: 0 }} />
              <div>
                <h4 style={styles.cardTitle}>
                  {isTunnel ? 'Đang tải bản cập nhật qua Tunnel...' : 'Đang tải bản cập nhật qua LAN...'}
                </h4>
                <div style={styles.cardDesc}>
                  {isTunnel
                    ? 'Tự động nối tiếp nếu mạng chập chờn — bạn vẫn có thể sử dụng bình thường.'
                    : 'Quá trình tải đang diễn ra trong nền, bạn vẫn có thể sử dụng bình thường.'}
                </div>
              </div>
            </div>

            <div style={styles.progressBar}>
              <div
                style={{
                  ...styles.progressFill,
                  width: `${progress?.percent || 0}%`
                }}
              />
            </div>
            <div style={styles.progressStats}>
              <span>{progress?.percent || 0}%</span>
              <span>{progress?.downloadedMB || '0'} / {progress?.totalMB || '?'} MB</span>
            </div>
          </div>
        )}

        {/* 3. DOWNLOADED -> READY TO INSTALL */}
        {status === 'downloaded' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
              <div style={styles.iconBoxGreen}>
                <CheckCircle size={24} style={{ color: 'var(--status-ac-text)' }} />
              </div>
              <div style={{ flex: 1 }}>
                <h4 style={styles.cardTitle}>Đã tải & xác minh toàn vẹn SHA-256!</h4>
                <p style={styles.cardDesc}>
                  Hệ thống chuẩn bị cài đặt bản mới (tự động cập nhật sau <strong>{autoInstallCountdown ?? 4}s</strong>)...
                </p>
              </div>
            </div>

            <div style={styles.actionRow}>
              <button style={styles.btnSuccess} onClick={handleInstall}>
                <RefreshCw size={15} />
                Cập nhật và khởi động lại ngay ({autoInstallCountdown ?? 4}s)
              </button>
              <button style={styles.btnSecondary} onClick={handleDismiss}>
                Để sau
              </button>
            </div>
          </div>
        )}

        {/* 4. INSTALLING */}
        {status === 'installing' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <Loader2 size={28} style={{ color: 'var(--accent-amber)', animation: 'spin 1s linear infinite', flexShrink: 0 }} />
            <div>
              <h4 style={styles.cardTitle}>Đang tiến hành cập nhật...</h4>
              <p style={{ ...styles.cardDesc, margin: 0 }}>
                Hệ thống đang lưu an toàn dữ liệu và cài đặt bản mới trong nền.
              </p>
            </div>
          </div>
        )}

        {/* 5. ERROR */}
        {status === 'error' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
              <div style={styles.iconBoxRed}>
                <AlertTriangle size={22} style={{ color: 'var(--status-wa-text)' }} />
              </div>
              <div style={{ flex: 1, paddingRight: 20 }}>
                <h4 style={{ ...styles.cardTitle, color: 'var(--status-wa-text)' }}>Sự cố cập nhật</h4>
                <p style={styles.cardDesc}>{errorMessage || 'Không thể hoàn tất cập nhật.'}</p>
              </div>
            </div>

            <div style={styles.actionRow}>
              {electronAPI?.openInstaller && (
                <button style={styles.btnSecondary} onClick={handleOpenInstaller}>
                  <FolderOpen size={14} /> Mở file cài đặt
                </button>
              )}
              <button style={styles.btnPrimary} onClick={() => handleCheckUpdate(true)}>
                <RefreshCw size={14} /> Thử lại
              </button>
              <button style={styles.btnSecondary} onClick={handleDismiss}>
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* 6. UP TO DATE */}
        {status === 'up-to-date' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <CheckCircle size={24} style={{ color: 'var(--status-ac-text)', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: 14 }}>Đang dùng phiên bản mới nhất</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>Phiên bản hiện tại: v{currentVersion}</div>
            </div>
          </div>
        )}

        {/* 7. JUST UPDATED SUCCESS (Compact 3D Flipping Badge + Self-Drawing SVG Checkmark) */}
        {status === 'success-updated' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="update3d-badge-scene" aria-hidden="true">
              <div className="update3d-badge-disc">
                <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                  <path
                    className="update3d-check-path"
                    d="M6.5 14.8L11.6 19.8L21.5 9.2"
                    stroke="#ffffff"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>
            <div style={{ flex: 1, paddingRight: 16 }}>
              <h4 style={{ ...styles.cardTitle, color: 'var(--status-ac-text)' }}>Nâng cấp thành công!</h4>
              <p style={{ ...styles.cardDesc, margin: '4px 0 0 0' }}>
                ChauCaoJudge đã được cập nhật lên phiên bản <strong>v{updatedVersion || currentVersion}</strong>.
              </p>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes modalFadeIn {
          from { opacity: 0; transform: translateY(12px) scale(0.97); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
      `}</style>
    </div>
  );
};

// ========================================
// Theme-Adaptive Styles (Dark / Light / Cozy Pastel Bento)
// ========================================
const styles: Record<string, React.CSSProperties> = {
  toastOverlay: {
    position: 'fixed',
    bottom: 24,
    right: 24,
    zIndex: 99999,
    maxWidth: 440,
    width: 'calc(100vw - 48px)',
    pointerEvents: 'auto'
  },
  toastCard: {
    background: 'var(--bg-surface)',
    color: 'var(--text-main)',
    border: '1px solid var(--border-medium)',
    borderRadius: 'var(--radius-xl, 16px)',
    padding: '18px 20px',
    boxShadow: 'var(--shadow-lg)',
    position: 'relative',
    animation: 'modalFadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    background: 'var(--bg-surface-elevated)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 8,
    padding: '6px',
    cursor: 'pointer',
    color: 'var(--text-secondary)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
  },
  iconBoxIndigo: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'var(--primary-subtle)',
    border: '1px solid var(--border-medium)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  iconBoxGreen: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'var(--status-ac-bg)',
    border: '1px solid var(--status-ac-border)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  iconBoxRed: {
    width: 40,
    height: 40,
    borderRadius: 10,
    background: 'var(--status-wa-bg)',
    border: '1px solid var(--status-wa-border)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  badgeTop: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '2px 8px',
    borderRadius: 9999,
    background: 'var(--primary-subtle)',
    border: '1px solid var(--border-medium)',
    color: 'var(--primary)',
    fontSize: 10,
    fontWeight: 600,
    letterSpacing: '0.04em',
    marginBottom: 6
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 600,
    color: 'var(--text-main)',
    margin: '0 0 4px 0',
    lineHeight: 1.4
  },
  cardDesc: {
    fontSize: 13,
    color: 'var(--text-secondary)',
    lineHeight: 1.5,
    margin: '0 0 8px 0'
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    fontSize: 12,
    color: 'var(--text-muted)',
    marginBottom: 14
  },
  actionRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    marginTop: 12
  },
  btnPrimary: {
    flex: 1,
    background: 'var(--primary)',
    color: '#ffffff',
    border: 'none',
    borderRadius: 10,
    padding: '9px 16px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    boxShadow: 'var(--shadow-sm)',
    transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
  },
  btnSuccess: {
    flex: 1,
    background: 'var(--accent-emerald)',
    color: '#ffffff',
    border: 'none',
    borderRadius: 10,
    padding: '9px 16px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    boxShadow: 'var(--shadow-sm)',
    transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
  },
  btnSecondary: {
    background: 'var(--bg-surface-elevated)',
    color: 'var(--text-secondary)',
    border: '1px solid var(--border-medium)',
    borderRadius: 10,
    padding: '9px 14px',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
  },
  progressBar: {
    width: '100%',
    height: 8,
    background: 'var(--bg-surface-elevated)',
    border: '1px solid var(--border-subtle)',
    borderRadius: 9999,
    overflow: 'hidden'
  },
  progressFill: {
    height: '100%',
    background: 'linear-gradient(90deg, var(--primary), var(--accent-emerald))',
    borderRadius: 9999,
    transition: 'width 0.2s ease'
  },
  progressStats: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 12,
    color: 'var(--text-secondary)',
    marginTop: 8,
    fontFamily: 'var(--font-mono)'
  }
};
