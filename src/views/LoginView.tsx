import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';
import { apiFetch, downloadDesktopApp } from '../lib/api';
import {
  User,
  Key,
  Globe,
  Wifi,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  SlidersHorizontal,
  Users,
  Download,
  Lightbulb,
  ShieldCheck,
  GraduationCap,
  Monitor,
  Eye,
  EyeOff
} from 'lucide-react';
import { isElectron } from '../lib/api';
import { LANDiscoveryModal } from '../components/LANDiscoveryModal';
import { ThemeSwitcher } from '../components/ThemeSwitcher';
import { Tilt3DCard } from '../components/Tilt3DCard';
import { StatusBanner } from '../components/ui';
import { useTheme, isReducedMotionActive } from '../context/ThemeContext';
import { resetDeviceRole } from './DeviceRoleSetup';

const LOGIN_PHI = (1 + Math.sqrt(5)) / 2;
const LOGIN_ICO_NORM = Math.hypot(1, LOGIN_PHI);
const LOGIN_ICO_VERTS = [
  [-1, LOGIN_PHI, 0], [1, LOGIN_PHI, 0], [-1, -LOGIN_PHI, 0], [1, -LOGIN_PHI, 0],
  [0, -1, LOGIN_PHI], [0, 1, LOGIN_PHI], [0, -1, -LOGIN_PHI], [0, 1, -LOGIN_PHI],
  [LOGIN_PHI, 0, -1], [LOGIN_PHI, 0, 1], [-LOGIN_PHI, 0, -1], [-LOGIN_PHI, 0, 1],
].map(([x, y, z]) => ({ x: x / LOGIN_ICO_NORM, y: y / LOGIN_ICO_NORM, z: z / LOGIN_ICO_NORM }));

const LOGIN_ICO_EDGES: ReadonlyArray<[number, number]> = [
  [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
  [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
  [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
  [4, 9], [2, 4], [6, 2], [8, 6], [9, 8],
  [1, 9], [5, 4], [11, 2], [10, 6], [7, 8],
  [5, 9], [11, 4], [10, 2], [7, 6], [1, 8],
];

const LOGIN_OCTA_VERTS = [
  { x: 0, y: -1.2, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1.2, z: 0 },
];
const LOGIN_OCTA_EDGES: ReadonlyArray<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4], [5, 1], [5, 2], [5, 3], [5, 4], [1, 2], [2, 3], [3, 4], [4, 1],
];

export const LoginView: React.FC = () => {
  const { login, register } = useAuth();
  const { networkMode, serverUrl, isConnected, latency } = useNetwork();
  const { theme, ui3dLevel } = useTheme();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [availableClasses, setAvailableClasses] = useState<{ id: string; name: string }[]>([]);
  const [confirmResetRole, setConfirmResetRole] = useState(false);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const canvas3dRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ nx: number; ny: number }>({ nx: 0, ny: 0 });
  const canvasEnabled = ui3dLevel !== 'off' && !isReducedMotionActive();

  const handleBackdropPointer = (e: React.MouseEvent<HTMLDivElement>) => {
    const nx = (e.clientX / Math.max(1, window.innerWidth)) - 0.5;
    const ny = (e.clientY / Math.max(1, window.innerHeight)) - 0.5;
    pointerRef.current.nx = nx;
    pointerRef.current.ny = ny;
    const el = backdropRef.current;
    if (!el) return;
    if (document.documentElement.getAttribute('data-ui-3d') === 'off') return;
    const dx = nx * 18;
    const dy = ny * 18;
    el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
  };

  // Interactive 60fps 3D Wireframe Icosahedron + Connected Constellation Canvas
  useEffect(() => {
    if (!canvasEnabled) return;
    const canvas = canvas3dRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const nodes = Array.from({ length: 44 }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.42,
      r: 1.6 + (idx % 3) * 0.9,
      depth: 0.4 + Math.random() * 0.9,
    }));

    const orbs = [
      { x: 0.18, y: 0.28, r: 165, phase: 0 },
      { x: 0.82, y: 0.25, r: 190, phase: 2.1 },
      { x: 0.78, y: 0.78, r: 155, phase: 4.0 },
      { x: 0.2, y: 0.76, r: 145, phase: 5.2 },
    ];

    const isCozy = theme === 'cozy';
    const isLight = theme === 'light';
    const wirePrimary = isCozy ? 'rgba(180, 67, 108, 0.34)' : isLight ? 'rgba(79, 70, 229, 0.28)' : 'rgba(129, 140, 248, 0.42)';
    const wireSecondary = isCozy ? 'rgba(114, 80, 163, 0.34)' : isLight ? 'rgba(2, 132, 199, 0.3)' : 'rgba(34, 211, 238, 0.46)';
    const nodeColor = isCozy ? 'rgba(180, 67, 108, 0.52)' : isLight ? 'rgba(79, 70, 229, 0.45)' : 'rgba(56, 189, 248, 0.78)';
    const lineRgb = isCozy ? '155, 123, 216' : isLight ? '79, 70, 229' : '99, 102, 241';
    const orbColors = isCozy
      ? ['rgba(249, 168, 184, 0.26)', 'rgba(156, 226, 190, 0.26)', 'rgba(212, 179, 247, 0.26)', 'rgba(253, 224, 141, 0.26)']
      : isLight
        ? ['rgba(99, 102, 241, 0.12)', 'rgba(14, 165, 233, 0.12)', 'rgba(168, 85, 247, 0.1)', 'rgba(16, 185, 129, 0.1)']
        : ['rgba(99, 102, 241, 0.18)', 'rgba(6, 182, 212, 0.16)', 'rgba(168, 85, 247, 0.16)', 'rgba(56, 189, 248, 0.14)'];

    const projectPoly = (
      verts: ReadonlyArray<{ x: number; y: number; z: number }>,
      edges: ReadonlyArray<[number, number]>,
      cx: number,
      cy: number,
      radius: number,
      rx: number,
      ry: number,
      strokeColor: string,
      vertexColor: string
    ) => {
      const fov = 560;
      const pts = verts.map((v) => {
        const cy1 = Math.cos(rx), sy1 = Math.sin(rx);
        const y1 = v.y * cy1 - v.z * sy1;
        const z1 = v.y * sy1 + v.z * cy1;
        const cx1 = Math.cos(ry), sx1 = Math.sin(ry);
        const x2 = v.x * cx1 + z1 * sx1;
        const z2 = -v.x * sx1 + z1 * cx1;
        const sc = fov / (z2 * radius + fov + 110);
        return { x: cx + x2 * radius * sc, y: cy + y1 * radius * sc };
      });
      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      for (const [a, b] of edges) {
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
      }
      ctx.stroke();

      ctx.fillStyle = vertexColor;
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const start = performance.now();
    const render = (now: number) => {
      const t = (now - start) * 0.001;
      const { nx, ny } = pointerRef.current;
      ctx.clearRect(0, 0, width, height);

      // 1. Drifting luminous atmosphere orbs
      orbs.forEach((orb, idx) => {
        const ox = orb.x * width + Math.sin(t * 0.45 + orb.phase) * 34 + nx * 26;
        const oy = orb.y * height + Math.cos(t * 0.38 + orb.phase) * 26 + ny * 22;
        const g = ctx.createRadialGradient(ox, oy, 8, ox, oy, orb.r);
        g.addColorStop(0, orbColors[idx % orbColors.length]);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      });

      // 2. Connected Parallax Constellation Nodes
      for (const n of nodes) {
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < -20) n.x = width + 20;
        if (n.x > width + 20) n.x = -20;
        if (n.y < -20) n.y = height + 20;
        if (n.y > height + 20) n.y = -20;
      }

      const maxDist = 148;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        const ax = a.x + nx * 36 * a.depth;
        const ay = a.y + ny * 36 * a.depth;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const bx = b.x + nx * 36 * b.depth;
          const by = b.y + ny * 36 * b.depth;
          const dist = Math.hypot(ax - bx, ay - by);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * (isCozy || isLight ? 0.24 : 0.32);
            ctx.strokeStyle = `rgba(${lineRgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
        ctx.fillStyle = nodeColor;
        ctx.beginPath();
        ctx.arc(ax, ay, a.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. True 3D Rotating Wireframe Icosahedron (left-side hero) + Octahedron (right-side accent)
      projectPoly(
        LOGIN_ICO_VERTS,
        LOGIN_ICO_EDGES,
        width * 0.2 + nx * 42,
        height * 0.48 + ny * 32,
        Math.min(width, height) * 0.2,
        t * 0.34 + ny * 1.1,
        t * 0.48 + nx * 1.3,
        wirePrimary,
        nodeColor
      );

      projectPoly(
        LOGIN_OCTA_VERTS,
        LOGIN_OCTA_EDGES,
        width * 0.82 - nx * 36,
        height * 0.54 - ny * 28,
        Math.min(width, height) * 0.145,
        -t * 0.44 - ny * 0.9,
        t * 0.56 - nx * 1.1,
        wireSecondary,
        nodeColor
      );

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [canvasEnabled, theme]);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showNetworkModal, setShowNetworkModal] = useState(false);
  const [isDownloadingDesktop, setIsDownloadingDesktop] = useState(false);
  const [desktopDownloadNotice, setDesktopDownloadNotice] = useState<string | null>(null);
  const isHostRole = localStorage.getItem('schooljudge_device_role') === 'host';
  const effectiveMode = isHostRole ? 'login' : mode;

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

    if (effectiveMode === 'register' && !fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ và tên.');
      return;
    }
    if (!username.trim()) {
      setErrorMsg('Vui lòng nhập tên đăng nhập hoặc mã thí sinh.');
      return;
    }
    if (!password.trim()) {
      setErrorMsg('Vui lòng nhập mật khẩu.');
      return;
    }
    if (effectiveMode === 'register' && !className.trim()) {
      setErrorMsg('Vui lòng nhập hoặc chọn lớp học.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    const res = effectiveMode === 'register'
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
      const rawErr = res.error || '';
      const isNetworkErr =
        rawErr.includes('Failed to fetch') ||
        rawErr.includes('NetworkError') ||
        rawErr.includes('Load failed') ||
        rawErr.toLowerCase().includes('fetch');
      if (isNetworkErr) {
        setErrorMsg('Không thể kết nối tới máy chủ. Vui lòng kiểm tra server hoặc địa chỉ IP.');
      } else if (!isConnected && (!rawErr || rawErr === 'Sai tên đăng nhập hoặc mật khẩu')) {
        setErrorMsg('Không thể kết nối tới máy chủ hoặc máy chủ phản hồi lỗi. Vui lòng kiểm tra cấu hình mạng.');
      } else {
        setErrorMsg(rawErr || (effectiveMode === 'register' ? 'Đăng ký không thành công' : 'Đăng nhập không thành công'));
      }
    }
  };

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
        padding: '16px 12px',
        overflowX: 'hidden',
        position: 'relative',
        zIndex: 1
      }}
    >
      {/* Interactive 60fps 3D Wireframe Icosahedron & Parallax Constellation Canvas */}
      {canvasEnabled && (
        <canvas
          ref={canvas3dRef}
          className="login3d-canvas"
          data-testid="login-3d-canvas"
          aria-hidden="true"
        />
      )}

      {/* Pure-CSS 3D Geometric / Clay Floating Backdrop (reacts gently to pointer) */}
      <div ref={backdropRef} className="auth3d-backdrop" aria-hidden="true">
        <div className="auth3d-shape auth3d-cube" style={{ top: '14%', left: '10%' }} />
        <div className="auth3d-shape auth3d-ring" style={{ top: '18%', right: '11%' }} />
        <div className="auth3d-shape auth3d-ring" style={{ bottom: '14%', left: '13%', width: '92px', height: '92px' }} />
        <div className="auth3d-shape auth3d-cube" style={{ bottom: '16%', right: '12%', width: '58px', height: '58px', animationDelay: '-3s' }} />
      </div>

      {/* Login Card with Magnetic 3D Tilt & Specular Glare */}
      <Tilt3DCard
        maxTilt={4.5}
        className="glass-panel animate-scale-in"
        style={{
          width: '100%',
          maxWidth: '430px',
          padding: '22px 20px',
          margin: 'auto 0',
          position: 'relative',
          zIndex: 1
        }}
      >
        {/* Brand Header */}
        <div style={{ textAlign: 'center', marginBottom: '16px' }}>
          <div className="brand-logo-box" style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            marginBottom: '10px',
            padding: '3px',
            boxShadow: 'var(--shadow-md)'
          }}>
            <img src="./logo.jpg" alt="THPT Trí Đức" className="brand-logo-img" />
          </div>
          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ccj-primary, var(--primary-light))', marginBottom: '4px' }}>
            Trường THPT Trí Đức
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '6px' }}>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 600, fontFamily: 'var(--font-display)', color: 'var(--ccj-on-surface, var(--text-main))' }}>
              {effectiveMode === 'login' ? 'Đăng nhập ChauCaoJudge' : 'Đăng ký học sinh'}
            </h2>
            <span style={{
              fontSize: '0.68rem',
              padding: '2px 7px',
              borderRadius: '5px',
              fontWeight: 600,
              background: 'rgba(6, 182, 212, 0.15)',
              color: 'var(--accent-cyan)',
              border: '1px solid rgba(6, 182, 212, 0.3)',
              fontFamily: 'var(--font-mono)'
            }}>
              C++11
            </span>
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', lineHeight: 1.45 }}>
            {effectiveMode === 'login' ? 'Ứng dụng tự động nhận diện vai trò (Giáo viên / Học sinh) theo tài khoản của bạn' : 'Hệ thống thi đấu và chấm bài lập trình nội bộ trường học'}
          </p>
        </div>

        {/* Network Mode Status Pill */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => setShowNetworkModal(true)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setShowNetworkModal(true);
            }
          }}
          className="glass-card login-network-pill"
          style={{
            padding: '8px 12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '14px',
            cursor: 'pointer',
            fontSize: '0.8rem',
            background: 'rgba(0, 0, 0, 0.25)',
            borderColor: isConnected ? 'rgba(16, 185, 129, 0.25)' : 'rgba(244, 63, 94, 0.25)'
          }}
          title="Bấm để cấu hình chế độ kết nối mạng LAN hoặc Internet"
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {networkMode === 'lan' ? (
              <Wifi size={14} style={{ color: 'var(--accent-emerald)' }} />
            ) : (
              <Globe size={14} style={{ color: 'var(--accent-cyan)' }} />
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
            <span style={{ color: isConnected ? 'var(--ccj-success, var(--accent-emerald))' : 'var(--ccj-error, var(--accent-rose))', fontWeight: 600, fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums' }}>
              {isConnected ? (latency !== null ? `${latency}ms` : 'Online') : 'Offline'}
            </span>
          </div>
        </div>

        {/* Offline / Server Unreachable Banner */}
        {!isConnected && (
          <div style={{ marginBottom: '16px' }}>
            <StatusBanner
              variant="warning"
              title="Chưa kết nối được máy chủ"
              message={`Không thể liên hệ ${serverUrl || 'máy chủ'}. Kiểm tra địa chỉ LAN hoặc chế độ Internet.`}
              actionLabel="Cấu hình mạng"
              onAction={() => setShowNetworkModal(true)}
            />
          </div>
        )}

        {/* Error Alert */}
        {errorMsg && (
          <div style={{ marginBottom: '18px' }}>
            <StatusBanner variant="error" title="Đăng nhập không thành công" message={errorMsg} />
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {effectiveMode === 'register' && (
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
                autoFocus
                required
              />
            </div>
          )}
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-muted))', display: 'block', marginBottom: '6px' }}>
              Tên đăng nhập / Mã thí sinh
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
                autoFocus={effectiveMode === 'login'}
                required
              />
            </div>
          </div>

          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-muted))', display: 'block', marginBottom: '6px' }}>
              Mật khẩu
            </label>
            <div style={{ position: 'relative' }}>
              <Key size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
              <input
                type={showPassword ? 'text' : 'password'}
                className="input-field"
                placeholder="Nhập mật khẩu của bạn"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ paddingLeft: '38px', paddingRight: '40px' }}
                maxLength={128}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(prev => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                title={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '28px',
                  height: '28px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: 'transparent',
                  border: 'none',
                  borderRadius: 'var(--radius-sm, 6px)',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 0,
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {effectiveMode === 'register' && (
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
              <div style={{ fontSize: '0.74rem', color: 'var(--ccj-outline, var(--text-muted))', marginTop: '4px', lineHeight: 1.4, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Lightbulb size={16} style={{ flexShrink: 0, color: 'var(--ccj-warning, var(--accent-amber))' }} />
                <span>Nhập đúng tên lớp của bạn để được phân loại tham gia các kỳ thi dành cho lớp mình.</span>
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
                {effectiveMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'} <ArrowRight size={16} />
              </>
            )}
          </button>
        </form>

        <div style={{ marginTop: '14px', textAlign: 'center' }}>
          {!isHostRole && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.78rem', width: '100%', marginBottom: '8px' }}
              onClick={() => {
                setMode(current => current === 'login' ? 'register' : 'login');
                setErrorMsg('');
              }}
            >
              {effectiveMode === 'login' ? 'Đăng ký bằng mã tham gia lớp' : 'Đã có tài khoản? Đăng nhập'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-outline btn-sm"
            style={{ fontSize: '0.78rem', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px' }}
            onClick={() => setShowNetworkModal(true)}
          >
            <SlidersHorizontal size={13} />
            Cấu Hình Kết Nối Mạng (LAN / Internet)
          </button>

          {/* Device Role Badge & Quick Switch */}
          <div className="login-role-box" style={{
            marginTop: '12px',
            padding: '8px 12px',
            background: 'rgba(255, 255, 255, 0.03)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '0.8rem'
          }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
              <span style={{ color: 'var(--text-muted)' }}>Cấu hình máy:</span>
              <span style={{
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: isHostRole ? 'var(--ccj-primary, var(--primary-light))' : 'var(--ccj-success, var(--accent-emerald))'
              }}>
                {isHostRole ? (
                  <>
                    <ShieldCheck size={16} /> Máy Chủ Giáo Viên
                  </>
                ) : (
                  <>
                    <GraduationCap size={16} /> Máy Trạm Học Sinh
                  </>
                )}
              </span>
            </div>
            {confirmResetRole ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                  onClick={async () => {
                    setConfirmResetRole(false);
                    await resetDeviceRole();
                  }}
                >
                  Xác nhận
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                  onClick={() => setConfirmResetRole(false)}
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ fontSize: '0.72rem', padding: '3px 8px', flexShrink: 0 }}
                onClick={() => setConfirmResetRole(true)}
              >
                Đổi Vai Trò
              </button>
            )}
          </div>
        </div>

        {/* Compact secondary desktop app download banner for web students */}
        {!isElectron() && !isHostRole && (
          <div className="login-download-banner" style={{
            marginTop: '12px',
            padding: '10px 12px',
            background: 'var(--ccj-surface-low, var(--bg-surface))',
            border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
            borderRadius: 'var(--radius-md)',
            textAlign: 'center'
          }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-secondary))', marginBottom: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Monitor size={14} />
              <span>Bạn đang truy cập trên trình duyệt Web?</span>
            </div>
            <button
              type="button"
              disabled={isDownloadingDesktop}
              onClick={async () => {
                if (isDownloadingDesktop) return;
                setIsDownloadingDesktop(true);
                setDesktopDownloadNotice(null);
                const res = await downloadDesktopApp(serverUrl);
                setIsDownloadingDesktop(false);
                if (!res.ok && res.message) {
                  setDesktopDownloadNotice(res.message);
                }
              }}
              className="btn btn-outline btn-sm cozy-btn-download"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                width: '100%',
                fontWeight: 600,
                fontSize: '0.78rem',
                padding: '8px 12px',
                height: 'auto',
                minHeight: '36px',
                whiteSpace: 'normal',
                textAlign: 'center',
                lineHeight: 1.35
              }}
              title="Tải ứng dụng cài đặt ChauCaoJudge Desktop cho máy tính (.exe / .AppImage)"
            >
              <Download size={14} style={{ flexShrink: 0 }} />
              <span>{isDownloadingDesktop ? 'Đang kiểm tra bộ cài...' : 'Tải Cài Đặt ChauCaoJudge Desktop (.exe)'}</span>
            </button>
            {desktopDownloadNotice && (
              <div role="status" style={{ marginTop: '8px', fontSize: '0.76rem', color: 'var(--accent-amber)', textAlign: 'left' }}>
                {desktopDownloadNotice}
              </div>
            )}
          </div>
        )}
      </Tilt3DCard>

      {/* 3-Way Theme Switcher placed after login card in DOM so Tab order stays inside the form */}
      <div className="prelogin-theme-bar">
        <ThemeSwitcher variant="segmented" />
      </div>

      <LANDiscoveryModal isOpen={showNetworkModal} onClose={() => setShowNetworkModal(false)} />
    </div>
  );
};
export default LoginView;
