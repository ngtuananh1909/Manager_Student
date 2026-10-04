import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useNetwork } from '../context/NetworkContext';
import { useAuth } from '../context/AuthContext';
import { Lock, AlertTriangle, Send, CheckCircle2 } from 'lucide-react';

export const StudentBroadcaster: React.FC = () => {
  const { socket } = useNetwork();
  const { user } = useAuth();
  const location = useLocation();

  const [lockState, setLockState] = useState<{ isLocked: boolean; reason?: string; lockedAt?: number } | null>(null);
  const [remoteAlert, setRemoteAlert] = useState<{ message: string; from: string; level: string; timestamp: number } | null>(null);
  const [pingSent, setPingSent] = useState(false);
  const [pingMessage, setPingMessage] = useState('Em đã kiểm tra lại máy, xin thầy/cô mở khóa giúp em ạ.');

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

  // Global continuous frame streaming loop
  useEffect(() => {
    if (!socket || !user) return;

    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 270;

    let isCapturingActive = false;

    const handleCaptureState = (data: any) => {
      if (data && data.active !== undefined) {
        isCapturingActive = !!data.active;
      }
    };

    socket.on('monitor:capture_state', handleCaptureState);

    const captureAndEmit = async () => {
      if (!isCapturingActive) return;

      try {
        // 1. Electron Desktop OS Screen capture
        if ((window as any).electronAPI?.captureScreenThumbnail) {
          const res = await (window as any).electronAPI.captureScreenThumbnail({ width: 480, height: 270 });
          if (res && res.success && res.frame) {
            socket.emit('student:screen_frame', { frame: res.frame });
            return;
          }
        }

        // 2. Web Browser Canvas snapshot
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Background
        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, 480, 270);

        // Header Titlebar
        ctx.fillStyle = '#131b2e';
        ctx.fillRect(0, 0, 480, 28);

        // Traffic dots
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(14, 14, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(26, 14, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#10b981'; ctx.beginPath(); ctx.arc(38, 14, 4, 0, Math.PI * 2); ctx.fill();

        // Title
        ctx.fillStyle = '#94a3b8';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`SchoolJudge LAN • ${user.fullName || user.username}`, 52, 18);

        // Timestamp
        const nowStr = new Date().toLocaleTimeString();
        ctx.fillStyle = '#64748b';
        ctx.font = '11px monospace';
        ctx.fillText(nowStr, 405, 18);

        // Check active coding activity from Monaco Editor
        const activity = (window as any).__studentCodeActivity;

        if (activity && typeof activity.code === 'string') {
          // Gutter
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(0, 28, 38, 218);

          // Editor Banner
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(38, 28, 442, 22);
          ctx.fillStyle = '#38bdf8';
          ctx.font = 'bold 10px sans-serif';
          const title = activity.problemTitle || activity.problemCode || 'Làm bài';
          ctx.fillText(`💻 BÀI: ${title}`, 46, 43);

          // Code lines preview
          ctx.font = '11px monospace';
          const rawLines = activity.code.split('\n');
          const lines = rawLines.slice(0, 11);

          lines.forEach((line: string, idx: number) => {
            const y = 68 + idx * 16;
            ctx.fillStyle = '#475569';
            ctx.fillText(String(idx + 1).padStart(2, ' '), 10, y);

            const trimmed = line.trim();
            if (trimmed.startsWith('//') || trimmed.startsWith('/*')) ctx.fillStyle = '#6ee7b7';
            else if (trimmed.includes('#include') || trimmed.includes('#define')) ctx.fillStyle = '#f472b6';
            else if (trimmed.includes('int ') || trimmed.includes('void ') || trimmed.includes('return ')) ctx.fillStyle = '#38bdf8';
            else if (trimmed.includes('cin') || trimmed.includes('cout') || trimmed.includes('for(') || trimmed.includes('while(')) ctx.fillStyle = '#fbbf24';
            else ctx.fillStyle = '#e2e8f0';

            ctx.fillText(line.substring(0, 50), 44, y);
          });

          // Bottom Bar
          ctx.fillStyle = '#131b2e';
          ctx.fillRect(0, 246, 480, 24);
          ctx.fillStyle = '#10b981';
          ctx.font = '11px sans-serif';
          ctx.fillText(`🟢 Đang gõ code • ${rawLines.length} dòng • ${(user as any).className || user.classId || 'Học sinh'}`, 12, 262);
        } else {
          // Route / Navigation state card
          const path = location.pathname;
          let viewDesc = 'Không gian làm việc';
          if (path.startsWith('/contests')) viewDesc = 'Phòng Thi & Danh Sách Đề';
          else if (path.startsWith('/roadmap')) viewDesc = 'Lộ Trình Thuật Toán';
          else if (path.startsWith('/arena')) viewDesc = 'Đấu Trường 1v1';
          else if (path.startsWith('/leaderboard')) viewDesc = 'Bảng Xếp Hạng';
          else if (path.startsWith('/submissions')) viewDesc = 'Lịch Sử Nộp Bài';
          else if (path.startsWith('/badges')) viewDesc = 'Huy Hiệu & Thành Tích';

          // Center Card
          ctx.fillStyle = '#111827';
          ctx.strokeStyle = '#1f2937';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(40, 55, 400, 165, 8);
          ctx.fill();
          ctx.stroke();

          // Icon representation
          ctx.fillStyle = '#3b82f6';
          ctx.beginPath();
          ctx.arc(240, 95, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚡', 240, 101);

          // Text
          ctx.textAlign = 'center';
          ctx.fillStyle = '#f3f4f6';
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText(viewDesc, 240, 135);

          ctx.fillStyle = '#9ca3af';
          ctx.font = '11px sans-serif';
          ctx.fillText(`Thí sinh: ${user.fullName} (${user.username})`, 240, 155);
          ctx.fillText(`Lớp: ${(user as any).className || user.classId || 'Mặc định'} • Thiết bị Web LAN`, 240, 175);

          ctx.textAlign = 'left';

          // Bottom Bar
          ctx.fillStyle = '#131b2e';
          ctx.fillRect(0, 246, 480, 24);
          ctx.fillStyle = '#10b981';
          ctx.font = '11px sans-serif';
          ctx.fillText(`🟢 Đang trực tuyến • ${(user as any).className || user.classId || 'Học sinh'}`, 12, 262);
        }

        const frame = canvas.toDataURL('image/jpeg', 0.6);
        socket.emit('student:screen_frame', { frame });
      } catch {}
    };

    // Initial capture immediately
    captureAndEmit();
    const interval = setInterval(captureAndEmit, 2500);

    return () => {
      clearInterval(interval);
      socket.off('monitor:capture_state', handleCaptureState);
    };
  }, [socket, user, location.pathname]);

  const handleSendPing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !user) return;
    socket.emit('student:ping_teacher', { message: pingMessage });
    setPingSent(true);
  };

  return (
    <>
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
              <div style={{ fontWeight: 800, fontSize: '0.9rem', marginBottom: '4px' }}>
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
                  fontWeight: 700,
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
            backdropFilter: 'blur(16px)',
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

            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f87171', marginBottom: '10px' }}>
              BÀI LÀM ĐANG TẠM DỪNG
            </h2>

            <p style={{ color: '#94a3b8', fontSize: '0.92rem', lineHeight: 1.5, marginBottom: '20px' }}>
              {lockState.reason || 'Giáo viên quản nhiệm phòng thi đã tạm khóa bài thi của bạn.'}
            </p>

            <div style={{ background: 'rgba(0,0,0,0.3)', padding: '14px', borderRadius: '8px', marginBottom: '24px', textAlign: 'left', fontSize: '0.82rem', color: '#cbd5e1' }}>
              <div>• Không tự ý đóng trình duyệt hoặc tắt ứng dụng.</div>
              <div style={{ marginTop: '4px' }}>• Mọi thao tác và hình ảnh vẫn đang được giám sát trực tiếp.</div>
              <div style={{ marginTop: '4px' }}>• Bạn có thể gửi tin nhắn xin mở khóa phía dưới.</div>
            </div>

            {pingSent ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#34d399', fontWeight: 700, fontSize: '0.9rem' }}>
                <CheckCircle2 size={18} /> Đã gửi yêu cầu mở khóa đến giáo viên!
              </div>
            ) : (
              <form onSubmit={handleSendPing} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <input 
                  type="text"
                  value={pingMessage}
                  onChange={e => setPingMessage(e.target.value)}
                  placeholder="Lời nhắn đến thầy/cô..."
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
                    fontWeight: 700,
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
    </>
  );
};
