import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { resetDeviceRole } from './DeviceRoleSetup';
import { StatusBanner } from '../components/ui';
import { ArrowRight, RotateCcw } from 'lucide-react';

export const FirstRunSetup: React.FC = () => {
  const { setupFirstAdmin } = useAuth();
  const { serverUrl } = useNetwork();

  const [serverName, setServerName] = useState('Phòng Máy Chấm C++ Nội Bộ - THPT Chuyên');
  const [fullName, setFullName] = useState('Thầy Nguyễn Văn Nam');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [className, setClassName] = useState('10 Tin Học');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!username.trim() || !password.trim()) {
      setErrorMsg('Vui lòng điền tên đăng nhập và mật khẩu quản trị');
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Mật khẩu xác nhận không khớp');
      return;
    }

    setIsSubmitting(true);
    const res = await setupFirstAdmin({
      username,
      password,
      fullName,
      serverName,
      className
    });
    setIsSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Khởi tạo thất bại');
    }
  };

  return (
    <div style={{
      flex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      overflowY: 'auto',
      background: 'var(--ccj-surface, var(--bg-app))',
      fontFamily: "var(--ccj-font-sans, 'Instrument Sans', var(--font-sans))"
    }}>
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '580px',
          padding: '32px 36px',
          background: 'var(--ccj-surface-container, var(--bg-surface))',
          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
          borderRadius: 'var(--radius-lg, 12px)'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div className="brand-logo-box" style={{
            width: '64px',
            height: '64px',
            borderRadius: '16px',
            padding: '4px',
            boxShadow: 'var(--shadow-md)',
            marginBottom: '12px'
          }}>
            <img src="./logo.jpg" alt="THPT Trí Đức" className="brand-logo-img" />
          </div>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--ccj-primary, var(--primary-light))', marginBottom: '4px' }}>
            Trường THPT Trí Đức
          </div>
          <h2 style={{
            fontFamily: "var(--ccj-font-display, 'Red Hat Text', var(--font-sans))",
            fontSize: '1.45rem',
            color: 'var(--ccj-on-surface, var(--text-main))',
            marginBottom: '6px'
          }}>
            Khởi Tạo Hệ Thống Lần Đầu (First-Run Setup)
          </h2>
          <p style={{ color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontSize: '0.88rem', maxWidth: '460px', margin: '0 auto' }}>
            Cơ sở dữ liệu đang trống hoàn toàn. Hãy tạo tài khoản Quản trị viên / Giáo viên đầu tiên để quản lý bài tập và phòng máy.
          </p>
        </div>

        {/* Local g++ & SQLite readiness note */}
        <div style={{ marginBottom: '18px' }}>
          <StatusBanner
            variant="info"
            title="Sẵn sàng môi trường chấm bài cục bộ"
            message="Hệ thống sử dụng cơ sở dữ liệu SQLite nội bộ và trình biên dịch g++ Sandbox để chấm C++ hoàn toàn ngoại tuyến trong phòng máy LAN."
          />
        </div>

        {errorMsg && (
          <div style={{ marginBottom: '18px' }}>
            <StatusBanner variant="error" title="Không thể khởi tạo hệ thống" message={errorMsg} />
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              TÊN PHÒNG MÁY CHỦ
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type="text"
                className="input-field"
                value={serverName}
                onChange={(e) => setServerName(e.target.value)}
                placeholder="Ví dụ: Phòng Máy Chấm C++ - THPT Chuyên"
                autoFocus
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                HỌ VÀ TÊN GIÁO VIÊN
              </label>
              <input
                type="text"
                className="input-field"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Thầy Nguyễn Văn Nam"
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                TÊN LỚP HỌC KHỞI TẠO
              </label>
              <input
                type="text"
                className="input-field"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="10 Tin Học"
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                TÊN ĐĂNG NHẬP ADMIN
              </label>
              <input
                type="text"
                className="input-field"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="admin"
                required
              />
            </div>

            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                MẬT KHẨU QUẢN TRỊ
              </label>
              <input
                type="password"
                className="input-field"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu quản trị"
                maxLength={128}
                required
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
              XÁC NHẬN MẬT KHẨU QUẢN TRỊ
            </label>
            <input
              type="password"
              className="input-field"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Nhập lại mật khẩu"
                maxLength={128}
              required
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', marginTop: '10px', padding: '12px' }}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Đang khởi tạo hệ thống' : 'Hoàn Tất Khởi Tạo & Vào Giao Diện Quản Trị'} <ArrowRight size={16} />
          </button>
        </form>

        <div style={{
          marginTop: '18px',
          paddingTop: '14px',
          borderTop: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
          fontSize: '0.78rem',
          color: 'var(--ccj-on-surface-variant, var(--text-muted))'
        }}>
          <span>
            Máy chủ:{' '}
            <code style={{ fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))" }}>{serverUrl}</code>
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void resetDeviceRole()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.78rem',
              borderColor: 'var(--ccj-outline-variant, var(--border-medium))'
            }}
          >
            <RotateCcw size={13} /> Đổi vai trò thiết bị
          </button>
        </div>
      </div>
    </div>
  );
};
