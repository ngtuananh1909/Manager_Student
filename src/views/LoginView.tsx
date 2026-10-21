import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { apiFetch } from '../lib/api';
import { 
  Code2, 
  User, 
  Key, 
  Globe, 
  Wifi, 
  ArrowRight, 
  AlertCircle, 
  RefreshCw,
  SlidersHorizontal,
  ShieldCheck,
  Users,
  Download
} from 'lucide-react';
import { isElectron } from '../lib/api';
import { LANDiscoveryModal } from '../components/LANDiscoveryModal';
import { resetDeviceRole } from './DeviceRoleSetup';

export const LoginView: React.FC = () => {
  const { login, register } = useAuth();
  const { networkMode, serverUrl, isConnected, latency } = useNetwork();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [availableClasses, setAvailableClasses] = useState<{ id: string; name: string }[]>([]);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showNetworkModal, setShowNetworkModal] = useState(false);

  useEffect(() => {
    if (serverUrl) {
      apiFetch(`${serverUrl}/api/classes`)
        .then(r => r.ok ? r.json() : [])
        .then(data => {
          if (Array.isArray(data)) setAvailableClasses(data);
        })
        .catch(() => {});
    }
  }, [serverUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim()) return;

    setIsSubmitting(true);
    setErrorMsg('');

    const res = mode === 'register'
      ? await register({ 
          username, 
          password, 
          fullName, 
          className: className.trim(), 
          joinCode: className.trim() 
        })
      : await login(username, password);
    setIsSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Đăng nhập không thành công');
    }
  };

  return (
    <div style={{ 
      flex: 1, 
      display: 'flex', 
      flexDirection: 'column', 
      alignItems: 'center', 
      justifyContent: 'center', 
      padding: '24px', 
      overflowY: 'auto',
      position: 'relative'
    }}>
      {/* Ambient Radial Spotlight */}
      <div style={{
        position: 'absolute',
        width: '500px',
        height: '500px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(99, 102, 241, 0.16) 0%, rgba(6, 182, 212, 0.05) 50%, transparent 70%)',
        filter: 'blur(50px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      {/* Login Card */}
      <div 
        className="glass-panel animate-scale-in" 
        style={{ 
          width: '100%', 
          maxWidth: '430px', 
          padding: '38px 34px',
          position: 'relative',
          zIndex: 1
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <div className="brand-logo-box" style={{ 
            width: '68px', 
            height: '68px', 
            borderRadius: '16px', 
            marginBottom: '14px',
            padding: '4px',
            boxShadow: 'var(--shadow-md)'
          }}>
            <img src="./logo.jpg" alt="THPT Trí Đức" className="brand-logo-img" />
          </div>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--primary-light)', letterSpacing: '0.04em', marginBottom: '4px' }}>
            TRƯỜNG THPT TRÍ ĐỨC
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '6px' }}>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-main)' }}>
              {mode === 'login' ? 'Đăng nhập SchoolJudge' : 'Đăng ký học sinh'}
            </h2>
            <span style={{ 
              fontSize: '0.68rem', 
              padding: '2px 7px', 
              borderRadius: '5px', 
              fontWeight: 700,
              background: 'rgba(6, 182, 212, 0.15)',
              color: 'var(--accent-cyan)',
              border: '1px solid rgba(6, 182, 212, 0.3)',
              fontFamily: 'var(--font-mono)'
            }}>
              C++11
            </span>
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', lineHeight: 1.45 }}>
            {mode === 'login' ? 'Ứng dụng tự động nhận diện vai trò (Giáo viên / Học sinh) theo tài khoản của bạn' : 'Hệ thống thi đấu và chấm bài lập trình nội bộ trường học'}
          </p>
        </div>

        {/* Network Mode Status Pill */}
        <div 
          onClick={() => setShowNetworkModal(true)}
          className="glass-card"
          style={{ 
            padding: '9px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '20px',
            cursor: 'pointer',
            fontSize: '0.8rem',
            background: 'rgba(0, 0, 0, 0.25)',
            borderColor: isConnected ? 'rgba(16, 185, 129, 0.25)' : 'rgba(244, 63, 94, 0.25)'
          }}
          title="Bấm để cấu hình chế độ kết nối mạng LAN hoặc Internet"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {networkMode === 'lan' ? (
              <Wifi size={14} style={{ color: 'var(--accent-emerald)' }} className={isConnected ? "animate-pulse-subtle" : ""} />
            ) : (
              <Globe size={14} style={{ color: 'var(--accent-cyan)' }} className={isConnected ? "animate-pulse-subtle" : ""} />
            )}
            <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
              {networkMode === 'lan' ? 'Mạng LAN phòng máy' : 'Internet từ xa'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ 
              width: '7px', 
              height: '7px', 
              borderRadius: '50%', 
              background: isConnected ? 'var(--accent-emerald)' : 'var(--accent-rose)',
              boxShadow: isConnected ? '0 0 8px rgba(16, 185, 129, 0.6)' : 'none'
            }} />
            <span style={{ color: isConnected ? 'var(--accent-emerald)' : 'var(--accent-rose)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
              {isConnected ? (latency !== null ? `${latency}ms` : 'Online') : 'Offline'}
            </span>
          </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div 
            className="animate-slide-down"
            style={{ 
              background: 'rgba(244, 63, 94, 0.1)', 
              border: '1px solid rgba(244, 63, 94, 0.3)', 
              padding: '10px 14px', 
              borderRadius: 'var(--radius-md)',
              color: 'var(--accent-rose)',
              fontSize: '0.82rem',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            <AlertCircle size={16} /> {errorMsg}
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {mode === 'register' && (
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                HỌ VÀ TÊN
              </label>
              <input
                type="text"
                className="input-field"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={100}
                required
              />
            </div>
          )}
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, letterSpacing: '0.04em', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>
              Tên Đăng Nhập / Mã Thí Sinh
            </label>
            <div style={{ position: 'relative' }}>
              <User size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="text"
                className="input-field"
                placeholder="VD: admin hoặc nguyenvana"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                style={{ paddingLeft: '38px' }}
                required
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, letterSpacing: '0.04em', color: 'var(--text-muted)', display: 'block', marginBottom: '6px', textTransform: 'uppercase' }}>
              Mật Khẩu
            </label>
            <div style={{ position: 'relative' }}>
              <Key size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type="password"
                className="input-field"
                placeholder="Nhập mật khẩu của bạn"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingLeft: '38px' }}
                maxLength={128}
                required
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                LỚP HỌC (Ví dụ: 11C7, 10A1...)
              </label>
              <div style={{ position: 'relative' }}>
                <Users size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  list="school-class-datalist"
                  className="input-field"
                  placeholder="Nhập hoặc chọn tên lớp (vd: 11C7, 10A1...)"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  style={{ paddingLeft: '38px' }}
                  maxLength={30}
                  required
                />
                <datalist id="school-class-datalist">
                  {availableClasses.map(c => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '4px', lineHeight: 1.4 }}>
                💡 Nhập đúng tên lớp của bạn để được phân loại tham gia các kỳ thi dành cho lớp mình.
              </div>
            </div>
          )}

          <button 
            type="submit" 
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '6px', padding: '12px', fontSize: '0.92rem' }}
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <RefreshCw size={15} className="animate-spin" /> Đang xác thực...
              </>
            ) : (
              <>
                {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'} <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <div style={{ marginTop: '22px', textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ fontSize: '0.78rem', width: '100%', marginBottom: '8px' }}
            onClick={() => {
              setMode(current => current === 'login' ? 'register' : 'login');
              setErrorMsg('');
            }}
          >
            {mode === 'login' ? 'Đăng ký bằng mã tham gia lớp' : 'Đã có tài khoản? Đăng nhập'}
          </button>
          <button 
            className="btn btn-outline btn-sm"
            style={{ fontSize: '0.78rem', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
            onClick={() => setShowNetworkModal(true)}
          >
            <SlidersHorizontal size={13} />
            Cấu Hình Kết Nối Mạng (LAN / Internet)
          </button>

          {/* Device Role Badge & Quick Switch */}
          <div style={{
            marginTop: '12px',
            padding: '8px 12px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.8rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Cấu hình máy:</span>
              <span style={{ 
                fontWeight: 700, 
                color: localStorage.getItem('schooljudge_device_role') === 'host' ? 'var(--primary-light)' : 'var(--accent-emerald)' 
              }}>
                {localStorage.getItem('schooljudge_device_role') === 'host' ? '👨‍🏫 Máy Chủ Giáo Viên' : '🎓 Máy Trạm Học Sinh'}
              </span>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ fontSize: '0.72rem', padding: '3px 8px' }}
              onClick={async () => {
                if (confirm('Bạn có muốn đổi vai trò máy tính này (Máy Chủ Giáo Viên / Máy Trạm Học Sinh)? Ứng dụng sẽ chuyển về màn hình thiết lập vai trò.')) {
                  await resetDeviceRole();
                }
              }}
            >
              Đổi Vai Trò
            </button>
          </div>
        </div>

        {/* Banner Tải App Desktop khi người dùng truy cập từ Web */}
        {!isElectron() && (
          <div style={{
            marginTop: '16px',
            padding: '14px 16px',
            background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.12), rgba(6, 182, 212, 0.12))',
            border: '1px solid rgba(59, 130, 246, 0.35)',
            borderRadius: 'var(--radius-md)',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
              💻 Bạn đang truy cập trên trình duyệt Web?
            </div>
            <a
              href={`${serverUrl || ''}/api/update/download`}
              download
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                width: '100%',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.84rem',
                padding: '9px 16px',
                background: 'linear-gradient(135deg, #2563eb, #0284c7)',
                color: '#ffffff',
                boxShadow: '0 2px 10px rgba(37, 99, 235, 0.35)'
              }}
              title="Tải ứng dụng cài đặt ChauCaoJudge Desktop cho máy tính Windows (.exe)"
            >
              <Download size={15} />
              Tải Cài Đặt ChauCaoJudge Desktop (.exe)
            </a>
          </div>
        )}
      </div>

      <LANDiscoveryModal isOpen={showNetworkModal} onClose={() => setShowNetworkModal(false)} />
    </div>
  );
};
export default LoginView;
