import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { StatusBar } from './StatusBar';
import { StudentBroadcaster } from './StudentBroadcaster';
import { 
  Code2, 
  Trophy, 
  BarChart3, 
  Layers, 
  Sparkles, 
  Users, 
  Activity, 
  ShieldAlert, 
  School, 
  Settings, 
  LogOut,
  LineChart,
  ChevronRight,
  Compass,
  FlaskConical,
  Swords,
  GraduationCap,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Search,
  CornerDownLeft,
  X
} from 'lucide-react';
import { isElectron } from '../lib/api';

interface Props {
  activeTab?: string;
  setActiveTab?: (tab: string) => void;
  children: React.ReactNode;
}

interface NavItem {
  id: string;
  path: string;
  label: string;
  icon: React.ReactNode;
  shortcut?: string;
}

export const DesktopShell: React.FC<Props> = ({ activeTab, setActiveTab, children }) => {
  const { role, user, logout } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const currentPath = location.pathname;

  // Persistent Sidebar Expanded State
  const [isSidebarExpanded, setIsSidebarExpanded] = useState<boolean>(() => {
    const saved = localStorage.getItem('schooljudge_sidebar_expanded');
    return saved !== null ? saved === 'true' : true;
  });

  // Persistent Theme State ('dark' | 'light')
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('schooljudge_theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  // Command Palette (Ctrl+K) State
  const [isCmdOpen, setIsCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [cmdSelectedIndex, setCmdSelectedIndex] = useState(0);
  const cmdInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('schooljudge_theme', theme);
    window.dispatchEvent(new CustomEvent('schooljudge-theme-change', { detail: { theme } }));
  }, [theme]);

  const toggleTheme = () => {
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  };

  const toggleSidebar = () => {
    setIsSidebarExpanded(prev => {
      const next = !prev;
      localStorage.setItem('schooljudge_sidebar_expanded', String(next));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 190);
      return next;
    });
  };

  // Student Navigation Tabs
  const studentNav: NavItem[] = [
    { id: 'contests', path: '/contests', label: 'Kỳ Thi & Kiểm Tra', icon: <Trophy size={18} />, shortcut: '1' },
    { id: 'problems', path: '/problems', label: 'Kho Bài Tập & Luyện Tập', icon: <Code2 size={18} />, shortcut: '2' },
    { id: 'roadmap', path: '/roadmap', label: 'Lộ Trình Thuật Toán', icon: <Compass size={18} />, shortcut: '3' },
    { id: 'arena', path: '/arena', label: 'Đấu Trường 1v1', icon: <Swords size={18} />, shortcut: '4' },
    { id: 'sandbox', path: '/sandbox', label: 'Tự Luyện & Test Ground', icon: <FlaskConical size={18} />, shortcut: '5' },
    { id: 'leaderboard', path: '/leaderboard', label: 'Bảng Xếp Hạng', icon: <BarChart3 size={18} />, shortcut: '6' },
    { id: 'submissions', path: '/submissions', label: 'Lịch Sử Nộp Bài', icon: <Layers size={18} />, shortcut: '7' },
    { id: 'badges', path: '/badges', label: 'Huy Hiệu & Thành Tích', icon: <Sparkles size={18} />, shortcut: '8' },
    { id: 'transcript', path: '/transcript', label: 'Học Bạ & Báo Cáo Điểm', icon: <GraduationCap size={18} />, shortcut: '9' },
  ];

  // Teacher Navigation Tabs
  const teacherNav: NavItem[] = [
    { id: 'contests-manage', path: '/teacher/contests', label: 'Kỳ Thi & Ca Thi', icon: <Trophy size={18} />, shortcut: '1' },
    { id: 'students', path: '/teacher/students', label: 'Quản Lý Học Sinh', icon: <Users size={18} />, shortcut: '2' },
    { id: 'problems-manage', path: '/teacher/problems', label: 'Ngân Hàng Đề & Test', icon: <Layers size={18} />, shortcut: '3' },
    { id: 'roadmap-manage', path: '/teacher/roadmap', label: 'Lộ Trình Học Tập', icon: <Compass size={18} />, shortcut: '4' },
    { id: 'live-monitor', path: '/teacher/live-monitor', label: 'Giám Sát Phòng Thi Live', icon: <Activity size={18} />, shortcut: '5' },
    { id: 'leaderboard', path: '/teacher/leaderboard', label: 'Bảng Xếp Hạng & Rating', icon: <BarChart3 size={18} />, shortcut: '6' },
    { id: 'anti-cheat', path: '/teacher/anti-cheat', label: 'Cảnh Báo Gian Lận', icon: <ShieldAlert size={18} />, shortcut: '7' },
    { id: 'classes', path: '/teacher/classes', label: 'Quản Lý Lớp Học', icon: <School size={18} />, shortcut: '8' },
    { id: 'achievements-manage', path: '/teacher/achievements', label: 'Danh Hiệu & Đổi Quà', icon: <Sparkles size={18} /> },
    { id: 'statistics', path: '/teacher/statistics', label: 'Báo Cáo Thống Kê', icon: <LineChart size={18} />, shortcut: '9' },
    { id: 'settings', path: '/teacher/settings', label: 'Cấu Hình Máy Chấm (Sandbox)', icon: <Settings size={18} />, shortcut: '0' },
  ];

  const currentNavItems = role === 'host' ? teacherNav : studentNav;

  // Determine active item
  const activeItem = currentNavItems.find(item => {
    if (currentPath === item.path) return true;
    if (item.path !== '/' && currentPath.startsWith(item.path)) return true;
    if (activeTab && item.id === activeTab) return true;
    return false;
  });

  const activeTitle = activeItem 
    ? activeItem.label 
    : (currentPath.includes('/problem') || activeTab === 'problem-detail' ? 'Môi Trường Làm Bài Thi' : 'Không gian làm việc');

  const handleNavClick = (item: NavItem) => {
    if (setActiveTab) setActiveTab(item.id);
    navigate(item.path);
  };

  const handleBrandClick = () => {
    const defaultPath = role === 'host' ? '/teacher/contests' : '/contests';
    if (setActiveTab) setActiveTab(role === 'host' ? 'contests-manage' : 'contests');
    navigate(defaultPath);
  };

  // Command Palette Items
  const commandActions = [
    ...currentNavItems.map(item => ({
      id: `nav:${item.id}`,
      label: `Đi tới: ${item.label}`,
      category: role === 'host' ? 'Phân hệ Giáo Viên' : 'Phân hệ Học Sinh',
      icon: item.icon,
      action: () => {
        handleNavClick(item);
        setIsCmdOpen(false);
      }
    })),
    {
      id: 'act:theme',
      label: theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Light Mode)' : 'Chuyển sang Giao diện Tối (Dark Mode)',
      category: 'Giao diện & Hệ thống',
      icon: theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
      action: () => {
        toggleTheme();
        setIsCmdOpen(false);
      }
    },
    {
      id: 'act:sidebar',
      label: isSidebarExpanded ? 'Thu gọn Thanh điều hướng bên trái' : 'Mở rộng Thanh điều hướng bên trái',
      category: 'Giao diện & Hệ thống',
      icon: isSidebarExpanded ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />,
      action: () => {
        toggleSidebar();
        setIsCmdOpen(false);
      }
    }
  ];

  const filteredCommands = commandActions.filter(item =>
    item.label.toLowerCase().includes(cmdQuery.toLowerCase().trim()) ||
    item.category.toLowerCase().includes(cmdQuery.toLowerCase().trim())
  );

  // Global Ctrl+K & Alt+1..9 shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCmdOpen(prev => !prev);
        setCmdQuery('');
        setCmdSelectedIndex(0);
      } else if (e.key === 'Escape' && isCmdOpen) {
        setIsCmdOpen(false);
      } else if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const matched = currentNavItems.find(n => n.shortcut === e.key);
        if (matched) {
          e.preventDefault();
          handleNavClick(matched);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCmdOpen, currentNavItems]);

  useEffect(() => {
    if (isCmdOpen) {
      setTimeout(() => cmdInputRef.current?.focus(), 40);
    }
  }, [isCmdOpen]);

  return (
    <div className="desktop-layout-root">
      {/* LEFT COLLAPSIBLE ACTIVITY RAIL */}
      <aside className={`activity-rail ${isSidebarExpanded ? 'expanded' : ''}`} aria-label="Activity Rail">
        <div className="rail-top">
          {/* Top App Brand with THPT Trí Đức Logo */}
          <div 
            className="rail-brand-wrap" 
            title="ChauCaoJudge LAN — Trường THPT Trí Đức"
            onClick={handleBrandClick}
            style={{ cursor: 'pointer' }}
          >
            <div className="rail-brand-icon">
              <img src="./logo.jpg" alt="THPT Trí Đức" className="brand-logo-img" />
            </div>
            {isSidebarExpanded && (
              <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <div style={{ fontWeight: 800, fontSize: '0.88rem', color: 'var(--text-main)', letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  ChauCao<span style={{ color: 'var(--primary-light)' }}>Judge</span>
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  THPT Trí Đức • C++ LAN
                </div>
              </div>
            )}
          </div>

          <div className="rail-divider" />

          {/* Primary Navigation Icons */}
          <nav className="rail-nav-group">
            {currentNavItems.map((item) => {
              const isActive = activeItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`rail-item ${isActive ? 'active' : ''}`}
                  onClick={() => handleNavClick(item)}
                  title={isSidebarExpanded ? undefined : `${item.label}${item.shortcut ? ` (Alt+${item.shortcut})` : ''}`}
                >
                  <span style={{ display: 'inline-flex', flexShrink: 0 }}>{item.icon}</span>
                  {isSidebarExpanded && <span className="rail-item-label">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Controls & User Profile */}
        <div className="rail-bottom">
          {/* Theme Switcher */}
          <button
            type="button"
            onClick={toggleTheme}
            className="rail-item"
            title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Light Mode)' : 'Chuyển sang Giao diện Tối (Dark Mode)'}
          >
            {theme === 'dark' ? <Sun size={17} style={{ flexShrink: 0, color: 'var(--accent-amber)' }} /> : <Moon size={17} style={{ flexShrink: 0, color: 'var(--primary)' }} />}
            {isSidebarExpanded && (
              <span className="rail-item-label" style={{ fontSize: '0.78rem' }}>
                {theme === 'dark' ? 'Giao diện Sáng' : 'Giao diện Tối'}
              </span>
            )}
          </button>

          {/* Collapse / Expand Sidebar Toggle */}
          <button
            type="button"
            onClick={toggleSidebar}
            className="rail-item"
            title={isSidebarExpanded ? 'Thu gọn thanh điều hướng' : 'Mở rộng thanh điều hướng'}
          >
            {isSidebarExpanded ? <PanelLeftClose size={17} style={{ flexShrink: 0 }} /> : <PanelLeftOpen size={17} style={{ flexShrink: 0 }} />}
            {isSidebarExpanded && <span className="rail-item-label" style={{ fontSize: '0.78rem' }}>Thu gọn menu</span>}
          </button>

          <div className="rail-divider" />

          <div className="rail-user-container" style={{ width: '100%', position: 'relative' }}>
            <button
              type="button"
              className="rail-item"
              onClick={() => setShowUserMenu(!showUserMenu)}
              title={user ? `${user.fullName || user.username} (${role === 'host' ? 'Giáo Viên' : 'Học Sinh'})` : 'Tài khoản'}
              style={{ width: isSidebarExpanded ? '100%' : '38px', justifyContent: isSidebarExpanded ? 'flex-start' : 'center', padding: isSidebarExpanded ? '0 8px' : 0 }}
            >
              <div className="user-avatar-dot">
                {(user?.fullName || user?.username || 'U').charAt(0).toUpperCase()}
              </div>
              {isSidebarExpanded && (
                <div style={{ flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user?.fullName || user?.username}
                  </div>
                  <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>
                    {role === 'host' ? 'Giáo Viên / Host' : 'Học Sinh'}
                  </div>
                </div>
              )}
            </button>

            {/* Quick User Dropdown */}
            {showUserMenu && (
              <div className="rail-user-menu glass-panel animate-fade-in">
                <div className="rail-user-header">
                  <div className="rail-user-fullname">{user?.fullName || user?.username}</div>
                  <div className="rail-user-role-label">
                    {role === 'host' ? 'Máy Chủ Giáo Viên' : 'Học Sinh / Thí Sinh'}
                  </div>
                </div>
                <div className="rail-menu-divider" />
                <button
                  type="button"
                  className="rail-menu-action logout-action"
                  onClick={() => { setShowUserMenu(false); logout(); }}
                >
                  <LogOut size={14} />
                  <span>Đăng Xuất Tài Khoản</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* MAIN VIEWPORT CONTAINER */}
      <div className="desktop-main-wrapper">
        {/* Sub-header / Window Top Context Bar */}
        <header className="desktop-view-header">
          <div className="view-header-title-group">
            <span className="view-header-crumb" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: 'var(--primary-light)' }}>
              <img src="./logo.jpg" alt="" style={{ width: '16px', height: '16px', borderRadius: '3px', objectFit: 'contain', background: '#fff' }} />
              ChauCaoJudge
            </span>
            <ChevronRight size={14} className="crumb-separator" />
            <h1 className="view-header-title">{activeTitle}</h1>
          </div>

          <div className="view-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {!isElectron() && (
              <a
                href="/api/update/download"
                download
                className="btn btn-primary btn-sm"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  textDecoration: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  padding: '4px 10px'
                }}
                title="Tải ứng dụng ChauCaoJudge Desktop cho máy tính (.exe)"
              >
                <Download size={13} />
                <span>Tải App Desktop</span>
              </a>
            )}

            {/* Interactive Quick Command Palette Button */}
            <button
              type="button"
              className="shortcut-pill"
              onClick={() => {
                setIsCmdOpen(true);
                setCmdQuery('');
                setCmdSelectedIndex(0);
              }}
              style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              title="Mở bảng điều hướng nhanh (Ctrl+K)"
            >
              <Search size={12} />
              <span>Tìm nhanh</span>
              <kbd>Ctrl</kbd>+<kbd>K</kbd>
            </button>

            {/* Quick Theme Switch Button */}
            <button
              type="button"
              onClick={toggleTheme}
              className="btn btn-ghost btn-sm"
              style={{ padding: '4px 8px', minHeight: '26px' }}
              title={theme === 'dark' ? 'Đổi sang chế độ Sáng' : 'Đổi sang chế độ Tối'}
            >
              {theme === 'dark' ? <Sun size={13} color="var(--accent-amber)" /> : <Moon size={13} color="var(--primary)" />}
            </button>
          </div>
        </header>

        {/* Dynamic Workspace */}
        <main className="desktop-workspace">
          {children}
        </main>

        {/* Bottom Persistent Status Bar */}
        <StatusBar />
      </div>

      {/* Command Palette Modal (Ctrl+K) */}
      {isCmdOpen && (
        <div className="modal-overlay" onClick={() => setIsCmdOpen(false)} style={{ alignItems: 'flex-start', paddingTop: '12vh' }}>
          <div className="cmdk-modal" onClick={e => e.stopPropagation()}>
            <div className="cmdk-input-wrap">
              <Search size={16} style={{ color: 'var(--primary-light)' }} />
              <input
                ref={cmdInputRef}
                type="text"
                className="cmdk-input"
                placeholder="Nhập tên màn hình hoặc lệnh nhanh (ví dụ: Kỳ thi, Bảng xếp hạng, Giao diện Sáng)..."
                value={cmdQuery}
                onChange={e => {
                  setCmdQuery(e.target.value);
                  setCmdSelectedIndex(0);
                }}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCmdSelectedIndex(i => Math.min(i + 1, Math.max(0, filteredCommands.length - 1)));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCmdSelectedIndex(i => Math.max(i - 1, 0));
                  } else if (e.key === 'Enter' && filteredCommands[cmdSelectedIndex]) {
                    e.preventDefault();
                    filteredCommands[cmdSelectedIndex].action();
                  }
                }}
              />
              <button className="btn btn-ghost btn-icon" onClick={() => setIsCmdOpen(false)} style={{ minHeight: '24px', minWidth: '24px', padding: '2px' }}>
                <X size={14} />
              </button>
            </div>

            <div className="cmdk-list">
              {filteredCommands.length === 0 ? (
                <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                  Không tìm thấy lệnh hoặc màn hình phù hợp với "{cmdQuery}".
                </div>
              ) : (
                filteredCommands.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    className={`cmdk-item ${idx === cmdSelectedIndex ? 'active' : ''}`}
                    onMouseEnter={() => setCmdSelectedIndex(idx)}
                    onClick={cmd.action}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {cmd.icon}
                      <span>{cmd.label}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      <span>{cmd.category}</span>
                      <CornerDownLeft size={12} />
                    </div>
                  </button>
                ))
              )}
            </div>

            <div style={{ padding: '8px 14px', background: 'var(--bg-surface-elevated)', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              <span>↑↓ để di chuyển • Enter để chọn • Esc để đóng</span>
              <span>ChauCaoJudge Command Palette</span>
            </div>
          </div>
        </div>
      )}

      {/* Global Student Monitor Broadcaster */}
      {role === 'user' && <StudentBroadcaster />}
    </div>
  );
};
export default DesktopShell;
