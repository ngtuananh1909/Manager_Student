import React, { useState, useRef, useEffect } from 'react';
import { useNetwork } from '../context/NetworkContext';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { Tilt3DCard } from '../components/Tilt3DCard';
import {
  Server,
  Laptop,
  Check,
  ArrowRight,
  School,
  Info,
  Shield,
  Zap
} from 'lucide-react';

interface Props {
  onSelectRole: (role: 'host' | 'student') => void;
}

export async function resetDeviceRole(): Promise<void> {
  localStorage.removeItem('schooljudge_device_role');
  localStorage.removeItem('schooljudge_access_token');
  localStorage.removeItem('schooljudge_user');
  localStorage.removeItem('schooljudge_lan_url');

  if ((window as any).electronAPI?.setAppRole) {
    try {
      await (window as any).electronAPI.setAppRole(null);
    } catch (e) {
      console.error('Lỗi khi xóa vai trò trên Electron:', e);
    }
  }

  window.dispatchEvent(new Event('schooljudge_device_role_changed'));
  window.location.reload();
}

export async function saveDeviceRole(role: 'host' | 'student'): Promise<void> {
  localStorage.setItem('schooljudge_device_role', role);
  if (role === 'host') {
    localStorage.setItem('schooljudge_lan_url', 'http://localhost:4000');
  } else {
    localStorage.setItem('schooljudge_lan_url', 'https://chaucaojudge.xyz');
  }

  if ((window as any).electronAPI?.setAppRole) {
    try {
      await (window as any).electronAPI.setAppRole(role);
    } catch (e) {
      console.error('Lỗi khi lưu vai trò trên Electron:', e);
    }
  }

  window.dispatchEvent(new Event('schooljudge_device_role_changed'));
}

export const DeviceRoleSetup: React.FC<Props> = ({ onSelectRole }) => {
  const { scanForServers } = useNetwork();
  const [selectedRole, setSelectedRole] = useState<'host' | 'student' | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const hostBtnRef = useRef<HTMLButtonElement | null>(null);
  const studentBtnRef = useRef<HTMLButtonElement | null>(null);

  const handleBackdropPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = backdropRef.current;
    if (!el || document.documentElement.getAttribute('data-ui-3d') === 'off') return;
    const dx = ((e.clientX / window.innerWidth) - 0.5) * 16;
    const dy = ((e.clientY / window.innerHeight) - 0.5) * 16;
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  const handleConfirm = async (role: 'host' | 'student') => {
    if (isProcessing) return;
    setIsProcessing(true);
    setSelectedRole(role);

    await saveDeviceRole(role);

    if (role === 'student') {
      scanForServers();
    }

    setTimeout(() => {
      onSelectRole(role);
    }, 280);
  };

  // Keyboard shortcuts: 1/2 to pick role directly, ArrowLeft/ArrowRight to switch focus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isProcessing) return;
      if (e.key === '1') {
        e.preventDefault();
        handleConfirm('host');
      } else if (e.key === '2') {
        e.preventDefault();
        handleConfirm('student');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setSelectedRole('host');
        hostBtnRef.current?.focus();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setSelectedRole('student');
        studentBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isProcessing]);

  return (
    <div
      onMouseMove={handleBackdropPointer}
      style={{
        minHeight: '100dvh',
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: '24px 16px',
        overflowX: 'hidden',
        position: 'relative',
        zIndex: 1
      }}
    >
      {/* 3-Way Theme Switcher accessible before login */}
      <div className="prelogin-theme-bar">
        <ThemeSwitcher variant="segmented" />
      </div>

      {/* Pure-CSS 3D Geometric / Clay Floating Backdrop */}
      <div ref={backdropRef} className="auth3d-backdrop" aria-hidden="true">
        <div className="auth3d-shape auth3d-cube" style={{ top: '12%', left: '8%' }} />
        <div className="auth3d-shape auth3d-ring" style={{ top: '16%', right: '9%' }} />
        <div className="auth3d-shape auth3d-ring" style={{ bottom: '12%', left: '10%', width: '88px', height: '88px' }} />
        <div className="auth3d-shape auth3d-cube" style={{ bottom: '14%', right: '11%', width: '56px', height: '56px', animationDelay: '-3s' }} />
      </div>

      <div style={{ width: '100%', maxWidth: '840px', margin: 'auto 0', position: 'relative', zIndex: 1 }} className="animate-scale-in">
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '36px' }}>
          <div className="brand-logo-box" style={{
            width: '72px',
            height: '72px',
            borderRadius: '18px',
            marginBottom: '14px',
            padding: '4px',
            boxShadow: 'var(--shadow-md)'
          }}>
            <img src="./logo.jpg" alt="THPT Trí Đức" className="brand-logo-img" />
          </div>
          <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ccj-primary, var(--primary-light))', marginBottom: '4px' }}>
            Trường THPT Trí Đức • ChauCaoJudge LAN
          </div>

          <h1 style={{ fontSize: '1.75rem', fontWeight: 600, fontFamily: 'var(--font-display)', marginBottom: '10px', color: 'var(--ccj-on-surface, var(--text-main))' }}>
            Thiết Lập Vai Trò Máy Tính
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', maxWidth: '540px', margin: '0 auto', lineHeight: 1.55 }}>
            Ứng dụng vận hành độc lập trong mạng nội bộ (LAN). Vui lòng xác định cấu hình cho thiết bị này trong phòng máy:
          </p>
        </div>

        {/* 2 Role Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', gap: '20px', marginBottom: '28px' }}>

          {/* Option 1: Teacher Server */}
          <Tilt3DCard
            maxTilt={5.5}
            className="glass-card bento-tile bento-tile-taro cozy-sticker-interactive"
            style={{
              padding: '30px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              cursor: 'pointer',
              border: selectedRole === 'host'
                ? '2px solid var(--ccj-primary, var(--primary-light))'
                : '1px solid var(--ccj-outline-variant, var(--border-subtle))',
              background: selectedRole === 'host'
                ? 'var(--primary-subtle)'
                : 'var(--ccj-surface-container, var(--bg-surface))',
              boxShadow: selectedRole === 'host' ? '0 0 25px rgba(99, 102, 241, 0.25)' : undefined,
              borderRadius: 'var(--radius-lg)',
              transition: 'border-color 180ms ease, background-color 180ms ease, transform 180ms ease'
            }}
            onClick={() => handleConfirm('host')}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                <div style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '14px',
                  background: 'rgba(99, 102, 241, 0.15)',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--primary-light)'
                }}>
                  <Server size={24} />
                </div>
                <span
                  className="badge"
                  style={{
                    background: 'rgba(99, 102, 241, 0.15)',
                    color: 'var(--primary-light)',
                    border: '1px solid rgba(99, 102, 241, 0.35)',
                    textTransform: 'none',
                    letterSpacing: 'normal'
                  }}
                >
                  Máy chủ điều hành
                </span>
              </div>

              <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '10px', color: 'var(--text-main)' }}>
                Máy Chủ Giáo Viên
              </h2>

              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '20px', lineHeight: 1.55 }}>
                Dành cho máy Giáo viên hoặc Giám thị. Lưu trữ đề thi, cơ sở dữ liệu và máy chấm C++.
              </p>

              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Tự động kích hoạt bộ chấm bài C++ (g++ Sandbox)</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Quản lý kho đề, trích xuất đề Word/PDF nhanh chóng</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Phát tín hiệu khám phá UDP mạng LAN cho học sinh</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Bảng xếp hạng trực tiếp và giám sát phòng thi</span>
                </div>
              </div>
            </div>

            <button
              ref={hostBtnRef}
              autoFocus
              className="btn btn-primary"
              style={{ width: '100%', padding: '12px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              onClick={(e) => { e.stopPropagation(); handleConfirm('host'); }}
            >
              Chọn Làm Máy Chủ Giáo Viên <ArrowRight size={16} />
            </button>
          </Tilt3DCard>

          {/* Option 2: Student Client */}
          <Tilt3DCard
            maxTilt={5.5}
            className="glass-card bento-tile bento-tile-matcha cozy-sticker-interactive"
            style={{
              padding: '30px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              cursor: 'pointer',
              border: selectedRole === 'student'
                ? '2px solid var(--ccj-success, var(--accent-emerald))'
                : '1px solid var(--ccj-outline-variant, var(--border-subtle))',
              background: selectedRole === 'student'
                ? 'var(--ccj-success-container, var(--status-ac-bg))'
                : 'var(--ccj-surface-container, var(--bg-surface))',
              boxShadow: selectedRole === 'student' ? '0 0 25px rgba(16, 185, 129, 0.25)' : undefined,
              borderRadius: 'var(--radius-lg)',
              transition: 'border-color 180ms ease, background-color 180ms ease, transform 180ms ease'
            }}
            onClick={() => handleConfirm('student')}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
                <div style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '14px',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-emerald)'
                }}>
                  <Laptop size={24} />
                </div>
                <span
                  className="badge badge-ac"
                  style={{ textTransform: 'none', letterSpacing: 'normal' }}
                >
                  Máy Trạm Học Sinh
                </span>
              </div>

              <h2 style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '10px', color: 'var(--text-main)' }}>
                Máy Trạm Học Sinh
              </h2>

              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginBottom: '20px', lineHeight: 1.55 }}>
                Dành cho máy tính Học sinh trong phòng máy. Nhẹ, nhanh, không cần cài thêm phần mềm lập trình.
              </p>

              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Không yêu cầu cài đặt MinGW hay Code::Blocks</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Tự động dò tìm máy chủ giáo viên qua mạng LAN</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Đọc đề thi Word/PDF và viết mã trong Monaco Editor</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Check size={12} style={{ color: 'var(--accent-emerald)' }} />
                  </div>
                  <span>Nộp bài và nhận phản hồi chấm điểm thời gian thực</span>
                </div>
              </div>
            </div>

            <button
              ref={studentBtnRef}
              className="btn btn-success"
              style={{
                width: '100%',
                padding: '12px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
              onClick={(e) => { e.stopPropagation(); handleConfirm('student'); }}
            >
              Chọn Làm Máy Trạm Học Sinh <ArrowRight size={16} />
            </button>
          </Tilt3DCard>
        </div>

        {/* Footer Note */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          fontSize: '0.82rem',
          color: 'var(--text-muted)'
        }}>
          <Info size={15} style={{ color: 'var(--primary-light)' }} />
          <span>Bạn có thể chuyển đổi lại cấu hình vai trò bất kỳ lúc nào trong cài đặt kết nối mạng.</span>
        </div>
      </div>
    </div>
  );
};
export default DeviceRoleSetup;
