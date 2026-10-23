import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNetwork } from '../context/NetworkContext';
import { Download, RefreshCw, X, CheckCircle, AlertTriangle, ArrowUpCircle, Loader2, Sparkles, FolderOpen } from 'lucide-react';
import confetti from 'canvas-confetti';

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
          try {
            confetti({
              particleCount: 120,
              spread: 80,
              origin: { y: 0.6 }
            });
            setTimeout(() => {
              confetti({
                particleCount: 60,
                angle: 60,
                spread: 60,
                origin: { x: 0.1, y: 0.7 }
              });
              confetti({
                particleCount: 60,
                angle: 120,
                spread: 60,
                origin: { x: 0.9, y: 0.7 }
              });
            }, 350);
          } catch (e) {}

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

  // Fast auto-check when connected (2s after connection)
  useEffect(() => {
    if (!isConnected || !electronAPI?.checkForUpdate || !serverUrl) return;
    if (status !== 'idle') return;
    if (isExamActive()) return;

    const timer = setTimeout(() => {
      handleCheckUpdate(false);
    }, 2000);

    return () => clearTimeout(timer);
  }, [isConnected, serverUrl, handleCheckUpdate]);

  // Real-time update broadcast from Teacher Host via Socket.IO
  useEffect(() => {
    if (!socket) return;
    const onBroadcastUpdate = (data: any) => {
      if (isExamActive()) return;
      console.log('[Auto-Update] Received broadcast from server:', data);
      setDismissed(false);
      handleCheckUpdate(true);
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
    if (!electronAPI?.downloadUpdate || !serverUrl) return;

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

  // Don't render in non-Electron environments
  if (!electronAPI?.checkForUpdate) return null;

  // Don't render if dismissed or idle/checking
  if (dismissed && status !== 'downloading' && status !== 'downloaded' && status !== 'installing') return null;
  if (status === 'idle' || status === 'checking') return null;

  return (
    <div style={styles.toastOverlay}>
      <div style={styles.toastCard}>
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
                <ArrowUpCircle size={26} style={{ color: '#818cf8' }} />
              </div>

              <div style={{ flex: 1, paddingRight: 20 }}>
                <div style={styles.badgeTop}>
                  <Sparkles size={11} style={{ color: '#a5b4fc' }} />
                  <span>BẢN CẬP NHẬT MỚI</span>
                </div>

                <h3 style={styles.cardTitle}>
                  Phiên bản v{updateInfo.latestVersion || updateInfo.manifest?.version} đã sẵn sàng
                </h3>

                <p style={styles.cardDesc}>
                  Máy chủ đã phát hành bản cập nhật mới (đang dùng: v{currentVersion || '1.0.0'}). Bạn nên cập nhật để đồng bộ tốt nhất.
                </p>

                {updateInfo.fileSizeMB && (
                  <div style={styles.metaRow}>
                    <span>Dung lượng: <strong>{updateInfo.fileSizeMB} MB</strong></span>
                    <span>•</span>
                    <span style={{ color: '#34d399' }}>Tải nội bộ tốc độ cao</span>
                  </div>
                )}
              </div>
            </div>

            <div style={styles.actionRow}>
              <button style={styles.btnPrimary} onClick={handleDownload}>
                <Download size={15} />
                Cập nhật ngay
              </button>
              <button style={styles.btnSecondary} onClick={handleSkipThisVersion} title="Không hiện lại thông báo cho phiên bản này">
                Bỏ qua bản này
              </button>
            </div>
          </div>
        )}

        {/* 2. DOWNLOADING */}
        {status === 'downloading' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <Loader2 size={24} style={{ color: '#818cf8', animation: 'spin 1s linear infinite', flexShrink: 0 }} />
              <div>
                <h4 style={styles.cardTitle}>Đang tải bản cập nhật...</h4>
                <div style={styles.cardDesc}>Quá trình tải đang diễn ra trong nền, bạn vẫn có thể sử dụng bình thường.</div>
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
                <CheckCircle size={24} style={{ color: '#34d399' }} />
              </div>
              <div style={{ flex: 1 }}>
                <h4 style={styles.cardTitle}>Đã tải xong bộ cài đặt mới!</h4>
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
            <Loader2 size={28} style={{ color: '#fbbf24', animation: 'spin 1s linear infinite', flexShrink: 0 }} />
            <div>
              <h4 style={styles.cardTitle}>Đang tiến hành cập nhật...</h4>
              <p style={{ ...styles.cardDesc, margin: 0 }}>
                Hệ thống đang cài đặt bản mới trong nền và sẽ tự khởi động lại trong giây lát.
              </p>
            </div>
          </div>
        )}

        {/* 5. ERROR */}
        {status === 'error' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 12 }}>
              <div style={styles.iconBoxRed}>
                <AlertTriangle size={22} style={{ color: '#f87171' }} />
              </div>
              <div style={{ flex: 1, paddingRight: 20 }}>
                <h4 style={{ ...styles.cardTitle, color: '#f87171' }}>Sự cố cập nhật</h4>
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
            <CheckCircle size={24} style={{ color: '#34d399', flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 600, color: '#f1f5f9', fontSize: 14 }}>Đang dùng phiên bản mới nhất</div>
              <div style={{ color: 'rgba(255, 255, 255, 0.55)', fontSize: 12 }}>Phiên bản hiện tại: v{currentVersion}</div>
            </div>
          </div>
        )}

        {/* 7. JUST UPDATED SUCCESS */}
        {status === 'success-updated' && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={styles.iconBoxGreen}>
              <CheckCircle size={24} style={{ color: '#34d399' }} />
            </div>
            <div style={{ flex: 1, paddingRight: 16 }}>
              <h4 style={{ ...styles.cardTitle, color: '#34d399' }}>Nâng cấp thành công!</h4>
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
// Inline Styles (Floating non-blocking toast)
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
    background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.98), rgba(20, 29, 52, 0.98))',
    border: '1px solid rgba(99, 102, 241, 0.35)',
    borderRadius: 16,
    padding: '18px 20px',
    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65), 0 0 35px rgba(99, 102, 241, 0.15)',
    backdropFilter: 'blur(16px)',
    position: 'relative',
    animation: 'modalFadeIn 0.25s cubic-bezier(0.16, 1, 0.3, 1)'
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    background: 'rgba(255, 255, 255, 0.06)',
    border: 'none',
    borderRadius: 8,
    padding: '6px',
    cursor: 'pointer',
    color: 'rgba(255, 255, 255, 0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    transition: 'all 0.2s'
  },
  iconBoxIndigo: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'rgba(99, 102, 241, 0.15)',
    border: '1px solid rgba(99, 102, 241, 0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  iconBoxGreen: {
    width: 44,
    height: 44,
    borderRadius: 12,
    background: 'rgba(16, 185, 129, 0.15)',
    border: '1px solid rgba(16, 185, 129, 0.3)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  },
  iconBoxRed: {
    width: 40,
    height: 40,
    borderRadius: 10,
    background: 'rgba(239, 68, 68, 0.15)',
    border: '1px solid rgba(239, 68, 68, 0.3)',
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
    borderRadius: 6,
    background: 'rgba(99, 102, 241, 0.2)',
    border: '1px solid rgba(99, 102, 241, 0.3)',
    color: '#c7d2fe',
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '0.04em',
    marginBottom: 6
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: '#f8fafc',
    margin: '0 0 4px 0',
    lineHeight: 1.4
  },
  cardDesc: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.65)',
    lineHeight: 1.5,
    margin: '0 0 8px 0'
  },
  metaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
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
    background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
    color: '#fff',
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
    boxShadow: '0 4px 15px rgba(99, 102, 241, 0.35)',
    transition: 'all 0.2s'
  },
  btnSuccess: {
    flex: 1,
    background: 'linear-gradient(135deg, #059669, #10b981)',
    color: '#fff',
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
    boxShadow: '0 4px 15px rgba(16, 185, 129, 0.35)',
    transition: 'all 0.2s'
  },
  btnSecondary: {
    background: 'rgba(255, 255, 255, 0.08)',
    color: 'rgba(255, 255, 255, 0.75)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: 10,
    padding: '9px 14px',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    transition: 'all 0.2s'
  },
  progressBar: {
    width: '100%',
    height: 8,
    background: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 4,
    overflow: 'hidden'
  },
  progressFill: {
    height: '100%',
    background: 'linear-gradient(90deg, #6366f1, #34d399)',
    borderRadius: 4,
    transition: 'width 0.2s ease'
  },
  progressStats: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.55)',
    marginTop: 8,
    fontFamily: 'monospace'
  }
};
