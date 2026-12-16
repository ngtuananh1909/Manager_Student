import React, { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useNetwork } from '../context/NetworkContext';
import { useAuth } from '../context/AuthContext';
import { Lock, AlertTriangle, Send, CheckCircle2, Video, VideoOff, Minimize2, Maximize2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { ConfirmModal } from './ui';

export const StudentBroadcaster: React.FC = () => {
  const { serverUrl, socket } = useNetwork();
  const { user } = useAuth();
  const location = useLocation();

  const [lockState, setLockState] = useState<{ isLocked: boolean; reason?: string; lockedAt?: number } | null>(null);
  const [remoteAlert, setRemoteAlert] = useState<{ message: string; from: string; level: string; timestamp: number } | null>(null);
  const [pingSent, setPingSent] = useState(false);
  const [pingMessage, setPingMessage] = useState('Em đã kiểm tra lại máy, xin thầy/cô mở khóa giúp em ạ.');

  // Web Screen Sharing states
  const [isCapturingActive, setIsCapturingActive] = useState(false);
  const [isSharingScreen, setIsSharingScreen] = useState(false);
  const [showStopShareConfirm, setShowStopShareConfirm] = useState(false);
  const [isSharePillMinimized, setIsSharePillMinimized] = useState<boolean>(() => {
    try {
      return localStorage.getItem('student_screen_pill_minimized') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSharePill = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsSharePillMinimized(prev => {
      const next = !prev;
      try {
        localStorage.setItem('student_screen_pill_minimized', String(next));
      } catch {}
      return next;
    });
  };

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pathnameRef = useRef<string>(location.pathname);
  pathnameRef.current = location.pathname;

  const isElectronApp = typeof window !== 'undefined' && !!(window as any).electronAPI?.captureScreenThumbnail;
  const isWindowsElectron = isElectronApp && (window as any).electronAPI?.getPlatform?.() === 'win32';

  // Check initial lock status on mount or page refresh
  useEffect(() => {
    if (!user || user.role !== 'user') return;
    apiFetch(`${serverUrl}/api/student/exam-lock-status`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && data.isLocked) {
          setLockState(data);
        }
      })
      .catch(() => {});
  }, [user, serverUrl]);

  // Handle Web Screen Sharing
  const handleStartScreenShare = async () => {
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        alert('Trình duyệt hiện tại không hỗ trợ tính năng chia sẻ màn hình Web.');
        return;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: 'always',
          displaySurface: 'monitor',
          frameRate: { ideal: 30, max: 30 }
        } as any,
        audio: false
      });

      // HOTFIX 1: BẮT BUỘC CHIA SẺ TOÀN MÀN HÌNH (BLOCK TAB/WINDOW SHARE)
      const videoTrack = stream.getVideoTracks()[0];
      const settings: any = videoTrack?.getSettings ? videoTrack.getSettings() : {};
      if (settings?.displaySurface && settings.displaySurface !== 'monitor') {
        stream.getTracks().forEach(t => t.stop());
        if (socket) {
          socket.emit('student:burst_triggered', {
            reason: 'INVALID_SCREEN_SHARE',
            details: 'Học sinh chọn chia sẻ Cửa sổ/Tab thay vì Toàn màn hình (Entire Screen)'
          });
        }
        alert('⚠️ Bắt buộc phải chọn chia sẻ TOÀN MÀN HÌNH (Entire Screen)!\n\nKhông được phép chỉ chia sẻ Cửa sổ hoặc Thẻ trình duyệt. Vui lòng bấm "Chia sẻ màn hình" lại và chọn tab "Toàn bộ màn hình" (Entire Screen).');
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      }
      setIsSharingScreen(true);

      if (videoTrack) {
        videoTrack.onended = () => {
          setIsSharingScreen(false);
          streamRef.current = null;
          if (videoRef.current) videoRef.current.srcObject = null;
        };
      }
    } catch (err: any) {
      console.warn('Student screen share was cancelled or denied:', err);
    }
  };

  const handleStopScreenShare = () => {
    setShowStopShareConfirm(true);
  };

  const confirmStopScreenShare = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsSharingScreen(false);
    setShowStopShareConfirm(false);
  };

  // Cleanup media tracks on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Listen for lock state and remote alerts
  useEffect(() => {
    if (!socket) return;

    const handleLock = (data: any) => {
      if (data && data.isLocked) {
        setLockState(data);
        setPingSent(false);
      } else {
        setLockState(null);
      }
    };

    const handleAlert = (data: any) => {
      if (!data) return;
      setRemoteAlert(data);
      // Play alert audio beep
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
          }
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.3);
          gain.gain.setValueAtTime(0.2, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        }
      } catch {}
      // Auto-dismiss alert after 10s
      setTimeout(() => setRemoteAlert(null), 10000);
    };

    socket.on('student:lock_state', handleLock);
    socket.on('student:received_alert', handleAlert);

    return () => {
      socket.off('student:lock_state', handleLock);
      socket.off('student:received_alert', handleAlert);
    };
  }, [socket]);

  // Global zero-lag Binary JPEG frame streaming loop with Pagination Culling, Focus Boost & In-Flight Backpressure
  useEffect(() => {
    if (!socket || !user || user.role !== 'user') return;

    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 180;

    let monitorActive = false;
    let monitorPaused = false;
    let gridFps = 1;
    let focusFps = 30;
    let focusUserId: string | null = null;
    let activePageUserIds: string[] | null = null;

    let isCapturingInProgress = false;
    let inFlightAckUntil = 0;
    let timerId: any = null;
    let isDisposed = false;

    // Auto-Burst state (Alt+Tab, blur, large paste -> brief focus quality boost without exceeding budget)
    let burstUntil = 0;
    let activeBurstReason: string | null = null;

    const canvasToJpegBuffer = (srcCanvas: HTMLCanvasElement, qualityRatio: number): Promise<ArrayBuffer | null> => {
      return new Promise((resolve) => {
        try {
          srcCanvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(null);
                return;
              }
              blob.arrayBuffer().then(resolve).catch(() => resolve(null));
            },
            'image/jpeg',
            Math.max(0.1, Math.min(0.95, qualityRatio))
          );
        } catch {
          resolve(null);
        }
      });
    };

    const getActiveWindowName = (): string => {
      const isWindowFocused = typeof document !== 'undefined' && document.hasFocus() && !document.hidden;
      if (!isWindowFocused) {
        return '⚠️ [RỜI CỬA SỔ PHÒNG THI]';
      }
      const activity = (window as any).__studentCodeActivity;
      if (activity && typeof activity.code === 'string') {
        const prob = activity.problemCode || activity.problemTitle || 'Làm bài';
        return `💻 Code: ${prob}`;
      }
      const p = pathnameRef.current || '';
      if (p.startsWith('/contests')) return 'ChauCaoJudge [Phòng Thi]';
      if (p.startsWith('/roadmap')) return 'ChauCaoJudge [Lộ Trình]';
      if (p.startsWith('/arena')) return 'ChauCaoJudge [Đấu Trường]';
      return 'ChauCaoJudge [Làm Bài]';
    };

    const isThisStudentFocused = (): boolean => Boolean(focusUserId && focusUserId === user.id);

    const shouldStreamNow = (): boolean => {
      if (!monitorActive || monitorPaused) return false;
      if (isThisStudentFocused()) return true;
      if (Array.isArray(activePageUserIds) && !activePageUserIds.includes(user.id)) {
        return false;
      }
      return true;
    };

    const getEffectiveIntervalMs = (): number => {
      if (isThisStudentFocused()) {
        const safeFocusFps = Math.max(1, Math.min(30, focusFps || 30));
        return Math.max(33, Math.round(1000 / safeFocusFps));
      }
      const safeFps = Math.max(0.25, Math.min(30, gridFps || 1));
      const gridInterval = Math.max(33, Math.round(1000 / safeFps));
      if (Date.now() < burstUntil) {
        return Math.min(500, gridInterval); // At least 2 FPS during 5s alert burst
      }
      return gridInterval;
    };

    const emitBinaryFrame = (
      frameData: ArrayBuffer | Uint8Array,
      isFocusedState: boolean,
      currentFps: number,
      burstReason: string | null
    ) => {
      const ts = Date.now();
      // Backpressure guard: skip next frame until server acknowledges (max 2.5s failsafe timeout)
      inFlightAckUntil = ts + 2500;
      socket.emit(
        'monitor:screen_frame',
        {
          userId: user.id,
          username: user.username,
          fullName: user.fullName,
          frame: frameData,
          mime: 'image/jpeg',
          ts,
          isFocus: isFocusedState,
          fps: currentFps,
          activeWindow: getActiveWindowName(),
          burstReason
        },
        () => {
          inFlightAckUntil = 0;
        }
      );
    };

    const scheduleNextCapture = (customDelay?: number) => {
      if (isDisposed) return;
      if (timerId) {
        clearTimeout(timerId);
        timerId = null;
      }
      if (!shouldStreamNow()) return;

      const intervalMs = getEffectiveIntervalMs();
      const delay = typeof customDelay === 'number' ? customDelay : intervalMs;
      timerId = setTimeout(async () => {
        if (isDisposed || !shouldStreamNow()) return;
        const startTime = Date.now();
        // IMPORTANT: In Electron (OS desktopCapturer) or active WebRTC desktop share,
        // NEVER skip capture when document.hidden === true so Alt+Tabbing students remain visible!
        const canCaptureWhileHidden = isElectronApp || Boolean(streamRef.current);
        if (canCaptureWhileHidden || typeof document === 'undefined' || !document.hidden) {
          await captureAndEmit();
        }
        const elapsed = Date.now() - startTime;
        const nextDelay = Math.max(10, getEffectiveIntervalMs() - elapsed);
        scheduleNextCapture(nextDelay);
      }, delay);
    };

    const triggerAutoBurst = (reason: 'ALT_TAB' | 'BLUR' | 'PASTE_LARGE' | 'INVALID_SCREEN_SHARE', details: string) => {
      burstUntil = Date.now() + 5000;
      activeBurstReason = reason;
      socket.emit('student:burst_triggered', { reason, details });
      if (shouldStreamNow()) {
        scheduleNextCapture(0);
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerAutoBurst('ALT_TAB', 'Thí sinh vừa chuyển tab hoặc thu nhỏ cửa sổ thi');
      }
    };

    const handleWindowBlur = () => {
      triggerAutoBurst('BLUR', 'Mất tiêu điểm cửa sổ thi (mở app ngoài hoặc click ra ngoài)');
    };

    const handlePaste = (e: ClipboardEvent) => {
      const pastedText = e.clipboardData?.getData('text') || '';
      if (pastedText.length > 50) {
        triggerAutoBurst('PASTE_LARGE', `Dán đoạn mã dài (${pastedText.length} ký tự)`);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('paste', handlePaste);

    const handleMonitorConfig = (cfg: any) => {
      if (!cfg || typeof cfg !== 'object') return;
      const wasStreaming = shouldStreamNow();
      const prevGridFps = gridFps;
      const prevFocusFps = focusFps;
      if (cfg.active !== undefined) monitorActive = Boolean(cfg.active);
      if (cfg.paused !== undefined) monitorPaused = Boolean(cfg.paused);
      if (typeof cfg.fps === 'number' && cfg.fps > 0) gridFps = cfg.fps;
      if (typeof cfg.focusFps === 'number' && cfg.focusFps > 0) focusFps = cfg.focusFps;
      if ('focusUserId' in cfg) focusUserId = cfg.focusUserId ? String(cfg.focusUserId) : null;
      if ('activePageUserIds' in cfg) {
        activePageUserIds = Array.isArray(cfg.activePageUserIds) ? cfg.activePageUserIds.map(String) : null;
      }

      const nowStreaming = shouldStreamNow();
      setIsCapturingActive(nowStreaming);
      if (!nowStreaming) {
        if (timerId) {
          clearTimeout(timerId);
          timerId = null;
        }
      } else if (!wasStreaming || isThisStudentFocused() || gridFps !== prevGridFps || focusFps !== prevFocusFps) {
        scheduleNextCapture(0);
      }
    };

    // Backward-compatible listener for legacy monitor:capture_state events
    const handleLegacyCaptureState = (data: any) => {
      if (!data || typeof data !== 'object') return;
      if (data.active === false) {
        monitorActive = false;
        setIsCapturingActive(false);
        if (timerId) {
          clearTimeout(timerId);
          timerId = null;
        }
      } else if (data.active === true && !monitorActive) {
        monitorActive = true;
        setIsCapturingActive(shouldStreamNow());
        scheduleNextCapture(0);
      }
    };

    socket.on('monitor:config', handleMonitorConfig);
    socket.on('monitor:capture_state', handleLegacyCaptureState);

    const captureAndEmit = async () => {
      if (!shouldStreamNow() || isCapturingInProgress) return;
      // Backpressure: skip capture if previous frame has not been acked by server yet
      if (Date.now() < inFlightAckUntil) return;

      isCapturingInProgress = true;
      try {
        const focused = isThisStudentFocused();
        const isBurstActive = Date.now() < burstUntil;
        const targetWidth = focused ? 960 : 320;
        const targetHeight = focused ? 540 : 180;
        const targetQualityInt = focused ? 70 : 50;
        const currentFps = focused ? focusFps : gridFps;
        const burstReason = isBurstActive ? activeBurstReason : null;

        // 1. Electron Native OS Desktop Capture -> Binary JPEG Buffer (~8–15 KB grid, ~35–60 KB focus)
        if ((window as any).electronAPI?.captureScreenThumbnail) {
          const res = await (window as any).electronAPI.captureScreenThumbnail({
            width: targetWidth,
            height: targetHeight,
            quality: targetQualityInt,
            isFocus: focused,
            format: 'jpeg-binary'
          });
          if (res && res.success && res.buffer) {
            emitBinaryFrame(res.buffer, focused, currentFps, burstReason);
            return;
          }
        }

        if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
          canvas.width = targetWidth;
          canvas.height = targetHeight;
        }
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // 2. Web Screen Stream (WebRTC DisplayMedia) -> Binary JPEG ArrayBuffer
        if (videoRef.current && streamRef.current && videoRef.current.readyState >= 2) {
          ctx.drawImage(videoRef.current, 0, 0, targetWidth, targetHeight);
          const buf = await canvasToJpegBuffer(canvas, targetQualityInt / 100);
          if (buf && buf.byteLength > 32) {
            emitBinaryFrame(buf, focused, currentFps, burstReason);
          }
          return;
        }

        // 3. Browser Fallback Snapshot Canvas -> Binary JPEG ArrayBuffer
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, targetWidth, targetHeight);

        ctx.fillStyle = '#131b2e';
        ctx.fillRect(0, 0, targetWidth, 24);
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`ChauCaoJudge • ${user.fullName || user.username}`, 10, 16);

        const activity = (window as any).__studentCodeActivity;
        if (activity && typeof activity.code === 'string') {
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(`Code: ${activity.problemTitle || activity.problemCode || 'Làm bài'}`, 10, 40);
          ctx.font = '10px monospace';
          ctx.fillStyle = '#e2e8f0';
          const lines = activity.code.split('\n').slice(0, Math.floor((targetHeight - 62) / 13));
          lines.forEach((line: string, idx: number) => {
            ctx.fillText(line.substring(0, 56), 10, 56 + idx * 13);
          });
        } else {
          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(getActiveWindowName(), 10, 60);
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '11px sans-serif';
          ctx.fillText(`@${user.username} • ${new Date().toLocaleTimeString()}`, 10, 82);
        }

        const buf = await canvasToJpegBuffer(canvas, targetQualityInt / 100);
        if (buf && buf.byteLength > 32) {
          emitBinaryFrame(buf, focused, currentFps, burstReason);
        }
      } catch {
        // Ignore transient capture errors
      } finally {
        isCapturingInProgress = false;
      }
    };

    return () => {
      isDisposed = true;
      if (timerId) clearTimeout(timerId);
      socket.off('monitor:config', handleMonitorConfig);
      socket.off('monitor:capture_state', handleLegacyCaptureState);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('paste', handlePaste);
    };
  }, [socket, user, isElectronApp]);

  const handleSendPing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !user) return;
    socket.emit('student:ping_teacher', { message: pingMessage });
    setPingSent(true);
  };

  return (
    <>
      {/* Hidden Video element for Web DisplayMedia stream capture */}
      <video ref={videoRef} autoPlay playsInline muted style={{ display: 'none' }} />

      {/* Web / Linux Screen Share Prompt Banner */}
      {isCapturingActive && !isSharingScreen && !isWindowsElectron && (
        <div
          style={{
            position: 'fixed',
            top: '12px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 99998,
            maxWidth: 'calc(100vw - 24px)',
            boxSizing: 'border-box',
            background: 'rgba(15, 23, 42, 0.95)',
            border: '1px solid rgba(245, 158, 11, 0.5)',
            borderRadius: '30px',
            padding: '8px 18px',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: '12px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.5), 0 0 20px rgba(245, 158, 11, 0.2)',
            animation: 'slide-down 0.3s ease-out'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#fbbf24', fontSize: '0.85rem', fontWeight: 600 }}>
            <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#fbbf24' }} />
            Giám thị yêu cầu giám sát: Hãy chọn <b>"Toàn bộ màn hình" (Entire Screen)</b> khi chia sẻ:
          </div>
          <button
            type="button"
            onClick={handleStartScreenShare}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#f59e0b',
              color: '#000',
              fontWeight: 600,
              fontSize: '0.8rem',
              padding: '6px 14px',
              borderRadius: '20px',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <Video size={14} /> Bật Chia Sẻ Toàn Màn Hình
          </button>
        </div>
      )}

      {/* Screen Sharing Active Indicator Pill for Student */}
      {isSharingScreen && (
        isSharePillMinimized ? (
          <div
            onClick={toggleSharePill}
            title="Đang chia sẻ màn hình với giám thị. Nhấp để mở rộng."
            style={{
              position: 'fixed',
              bottom: '8px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 99998,
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              color: '#34d399',
              borderRadius: '20px',
              padding: '3px 10px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.74rem',
              fontWeight: 600,
              boxShadow: '0 4px 14px rgba(0,0,0,0.4), 0 0 8px rgba(16, 185, 129, 0.15)',
              cursor: 'pointer',
              userSelect: 'none',
              whiteSpace: 'nowrap',
              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
            }}
          >
            <span
              className="animate-pulse"
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#10b981',
                display: 'inline-block',
                flexShrink: 0
              }}
            />
            <span>Đang chia sẻ MH</span>
            <span
              style={{
                color: '#94a3b8',
                display: 'inline-flex',
                alignItems: 'center',
                padding: '2px',
                marginLeft: '2px'
              }}
            >
              <Maximize2 size={11} />
            </span>
          </div>
        ) : (
          <div
            style={{
              position: 'fixed',
              bottom: '8px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 99998,
              background: 'rgba(15, 23, 42, 0.92)',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              color: '#34d399',
              borderRadius: '20px',
              padding: '4px 12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.76rem',
              fontWeight: 600,
              boxShadow: '0 4px 16px rgba(0,0,0,0.45), 0 0 10px rgba(16, 185, 129, 0.15)',
              userSelect: 'none',
              whiteSpace: 'nowrap',
              transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
            }}
          >
            <span
              className="animate-pulse"
              style={{
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                background: '#10b981',
                display: 'inline-block',
                flexShrink: 0
              }}
            />
            <span>Đang truyền toàn bộ màn hình cho giám thị</span>

            {/* Nút thu nhỏ */}
            <button
              type="button"
              onClick={toggleSharePill}
              title="Thu nhỏ thanh thông báo để tránh ấn nhầm"
              style={{
                background: 'rgba(255, 255, 255, 0.08)',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                marginLeft: '4px',
                padding: '2px 8px',
                borderRadius: '12px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '0.7rem',
                fontWeight: 500,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
              }}
              onMouseEnter={e => {
                e.currentTarget.style.color = '#fff';
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.16)';
              }}
              onMouseLeave={e => {
                e.currentTarget.style.color = '#94a3b8';
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.08)';
              }}
            >
              <Minimize2 size={11} />
              <span>Thu nhỏ</span>
            </button>

            {/* Nút dừng chia sẻ */}
            <button
              type="button"
              onClick={handleStopScreenShare}
              title="Dừng chia sẻ màn hình"
              style={{
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                marginLeft: '2px',
                padding: '2px',
                display: 'inline-flex',
                alignItems: 'center',
                borderRadius: '4px',
                transition: 'color 0.15s'
              }}
              onMouseEnter={e => (e.currentTarget.style.color = '#ef4444')}
              onMouseLeave={e => (e.currentTarget.style.color = '#94a3b8')}
            >
              <VideoOff size={13} />
            </button>
          </div>
        )
      )}

      {/* Remote Alert Banner */}
      {remoteAlert && (
        <div
          style={{
            position: 'fixed',
            top: '20px',
            right: '20px',
            maxWidth: '420px',
            zIndex: 99999,
            background: remoteAlert.level === 'urgent' ? '#dc2626' : '#d97706',
            color: '#fff',
            borderRadius: '10px',
            padding: '16px 20px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
            border: '1px solid rgba(255,255,255,0.2)',
            animation: 'slide-in 0.3s cubic-bezier(0.16, 1, 0.3, 1)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
            <AlertTriangle size={24} style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '4px' }}>
                THÔNG BÁO TỪ GIÁO VIÊN ({remoteAlert.from})
              </div>
              <div style={{ fontSize: '0.86rem', lineHeight: 1.45, opacity: 0.95 }}>
                {remoteAlert.message}
              </div>
              <button
                onClick={() => setRemoteAlert(null)}
                style={{
                  marginTop: '10px',
                  background: 'rgba(255,255,255,0.25)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '4px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lock Screen Modal */}
      {lockState && lockState.isLocked && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999999,
            background: 'rgba(10, 14, 26, 0.95)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '520px',
              background: '#131b2e',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              borderRadius: '16px',
              padding: '36px 32px',
              boxShadow: '0 24px 60px rgba(0,0,0,0.8), 0 0 30px rgba(239,68,68,0.2)',
              textAlign: 'center'
            }}
          >
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '50%',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '2px solid #ef4444',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '20px',
                color: '#ef4444'
              }}
            >
              <Lock size={32} />
            </div>

            <h2 style={{ fontSize: '1.4rem', fontWeight: 600, color: '#f87171', marginBottom: '10px' }}>
              BÀI LÀM ĐANG TẠM DỪNG
            </h2>

            <p style={{ color: '#94a3b8', fontSize: '0.92rem', lineHeight: 1.5, marginBottom: '20px' }}>
              {lockState.reason || 'Giáo viên quản nhiệm phòng thi đã tạm khóa bài thi của bạn.'}
            </p>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '14px', borderRadius: '8px', marginBottom: '24px', textAlign: 'left', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              <div>• Không tự ý đóng trình duyệt hoặc tắt ứng dụng.</div>
              <div style={{ marginTop: '4px' }}>• Mọi thao tác và hình ảnh vẫn đang được giám sát trực tiếp.</div>
              <div style={{ marginTop: '4px' }}>• Bạn có thể gửi tin nhắn xin mở khóa phía dưới.</div>
            </div>

            {pingSent ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#34d399', fontWeight: 600, fontSize: '0.9rem' }}>
                <CheckCircle2 size={18} /> Đã gửi yêu cầu mở khóa đến giáo viên!
              </div>
            ) : (
              <form onSubmit={handleSendPing} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input
                  type="text"
                  value={pingMessage}
                  onChange={e => setPingMessage(e.target.value)}
                  placeholder="Lời nhắn đến thầy/cô"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    background: '#1e293b',
                    border: '1px solid #334155',
                    color: '#fff',
                    fontSize: '0.86rem'
                  }}
                />
                <button
                  type="submit"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '10px 20px',
                    borderRadius: '8px',
                    background: '#3b82f6',
                    border: 'none',
                    color: '#fff',
                    fontWeight: 600,
                    fontSize: '0.88rem',
                    cursor: 'pointer'
                  }}
                >
                  <Send size={15} /> Gửi Xin Mở Khóa
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={showStopShareConfirm}
        title="Dừng chia sẻ màn hình?"
        description="Giám thị có thể nhắc nhở hoặc khóa bài thi nếu phát hiện ngắt chia sẻ màn hình."
        confirmLabel="Dừng chia sẻ"
        cancelLabel="Tiếp tục chia sẻ"
        variant="warning"
        onConfirm={confirmStopScreenShare}
        onCancel={() => setShowStopShareConfirm(false)}
      />
    </>
  );
};
