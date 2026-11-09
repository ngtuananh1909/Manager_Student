const ROADMAP_TOPICS_LIST = [
  { id: 'topic-1', title: 'Khái niệm biến & Nhập/Xuất cơ bản (Phase 0)' },
  { id: 'topic-2', title: 'Cấu trúc rẽ nhánh if-else (Phase 0)' },
  { id: 'topic-3', title: 'Vòng lặp cơ bản for/while (Phase 0)' },
  { id: 'topic-4', title: 'Lý thuyết số cơ bản & Toán nhập môn (Phase 1)' },
  { id: 'topic-5', title: 'Mảng 1 chiều & Đếm phân phối (Phase 2)' },
  { id: 'topic-6', title: 'Mảng cộng dồn Prefix Sum (Phase 2)' },
  { id: 'topic-7', title: 'Mảng 2 chiều & Ma trận (Phase 2)' },
  { id: 'topic-8', title: 'Xử lý chuỗi ký tự cơ bản (Phase 2)' },
  { id: 'topic-9', title: 'Thuật toán sắp xếp & Tìm kiếm (Phase 3)' },
  { id: 'topic-10', title: 'Hai con trỏ & Sliding Window (Phase 3)' },
  { id: 'topic-11', title: 'Thuật toán tham lam Greedy (Phase 3)' },
  { id: 'topic-12', title: 'Đệ quy & Quay lui Backtracking (Phase 4)' },
  { id: 'topic-13', title: 'Cấu trúc dữ liệu Vector, Stack, Queue, Set, Map (Phase 5)' },
  { id: 'topic-14', title: 'Chặt nhị phân kết quả & Sàng số nguyên tố (Phase 6)' },
  { id: 'topic-15', title: 'Quy hoạch động 1 chiều cơ bản (Phase 7)' },
  { id: 'topic-16', title: 'Quy hoạch động Balo & Dãy con tăng dài nhất (Phase 7)' },
  { id: 'topic-17', title: 'Quy hoạch động trên lưới & Tiling (Phase 7)' },
  { id: 'topic-18', title: 'Đồ thị cơ bản BFS / DFS & Đường đi ngắn nhất (Phase 8)' },
  { id: 'topic-19', title: 'Cây khung nhỏ nhất MST (Phase 8)' },
  { id: 'topic-20', title: 'Cấu trúc dữ liệu nâng cao Segment Tree (Phase 9)' }
];

import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api';
import { DiagnosticsInfo } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { 
  Server, 
  Cpu, 
  ShieldCheck, 
  Settings, 
  RefreshCw, 
  Save, 
  CheckCircle, 
  AlertTriangle, 
  Radio, 
  Clock, 
  Wifi,
  ArrowUpCircle,
  FolderOpen,
  UploadCloud,
  ShieldAlert
} from 'lucide-react';

export const JudgeSettings: React.FC = () => {
  const { serverUrl } = useNetwork();
  const [diag, setDiag] = useState<DiagnosticsInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [compilerPath, setCompilerPath] = useState('');
  const [serverName, setServerName] = useState('');
  const [contestMode, setContestMode] = useState(false);
  const [freezeScoreboard, setFreezeScoreboard] = useState(false);
  const [submissionMode, setSubmissionMode] = useState<'direct' | 'batch'>('direct');
  const [submissionsClosed, setSubmissionsClosed] = useState(false);
  const [deviceRegistrationEnabled, setDeviceRegistrationEnabled] = useState(false);
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [deviceListInfo, setDeviceListInfo] = useState<{ totalRegistered: number; duplicateCount: number; unreliableCount: number; devices: any[] } | null>(null);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const fetchRegisteredDevices = async () => {
    setLoadingDevices(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/system/registered-devices`);
      if (res.ok) {
        const data = await res.json();
        setDeviceListInfo(data);
      }
    } catch (e) {} finally {
      setLoadingDevices(false);
    }
  };

  const handleResetSingleDevice = async (userId: string, name: string) => {
    if (!window.confirm(`Xác nhận ĐẶT LẠI MÁY cho "${name}"?\n\nDữ liệu mã phần cứng và MachineGuid đã lưu sẽ bị xóa để học sinh đăng ký máy mới.`)) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${userId}/reset-device`, { method: 'POST' });
      if (res.ok) {
        alert(`Đã đặt lại máy cho "${name}".`);
        fetchRegisteredDevices();
      } else {
        const body = await res.json().catch(() => ({}));
        alert(`Lỗi: ${body.error || 'Không thể đặt lại máy'}`);
      }
    } catch (e: any) {
      alert('Lỗi: ' + e.message);
    }
  };
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Auto-Update State
  const [currentAppVersion, setCurrentAppVersion] = useState<string>('1.0.8');
  const [updateServerInfo, setUpdateServerInfo] = useState<any>(null);
  const [publishMessage, setPublishMessage] = useState<string>('');

  // Anti-Rote Config States
  const [antiRoteStartDate, setAntiRoteStartDate] = useState('2026-10-24');
  const [canonicalHashRatio, setCanonicalHashRatio] = useState(0.30);
  const [minTokenThreshold, setMinTokenThreshold] = useState(25);
  const [consecutiveFails, setConsecutiveFails] = useState(8);
  const [inactivityDays, setInactivityDays] = useState(7);
  const [antiRoteSavedSuccess, setAntiRoteSavedSuccess] = useState(false);
  const [topicAntiRoteEnabled, setTopicAntiRoteEnabled] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchDiagnostics();
    fetchUpdateInfo();
    fetchAntiRoteConfig();
    if ((window as any).electronAPI?.getAppVersion) {
      (window as any).electronAPI.getAppVersion().then((v: string) => setCurrentAppVersion(v));
    }
  }, [serverUrl]);

  const fetchAntiRoteConfig = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/config`);
      if (res.ok) {
        const cfg = await res.json();
        if (cfg.anti_rote_start_date) setAntiRoteStartDate(cfg.anti_rote_start_date);
        if (cfg.canonical_hash_ratio !== undefined) setCanonicalHashRatio(cfg.canonical_hash_ratio);
        if (cfg.min_token_threshold_for_hash) setMinTokenThreshold(cfg.min_token_threshold_for_hash);
        if (cfg.red_flag_consecutive_fails) setConsecutiveFails(cfg.red_flag_consecutive_fails);
        if (cfg.red_flag_inactivity_days) setInactivityDays(cfg.red_flag_inactivity_days);
        if (cfg.topic_anti_rote_enabled) setTopicAntiRoteEnabled(cfg.topic_anti_rote_enabled);
      }
    } catch (e) {}
  };

  const handleSaveAntiRoteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          anti_rote_start_date: antiRoteStartDate,
          canonical_hash_ratio: Number(canonicalHashRatio),
          min_token_threshold_for_hash: Number(minTokenThreshold),
          red_flag_consecutive_fails: Number(consecutiveFails),
          red_flag_inactivity_days: Number(inactivityDays),
          topic_anti_rote_enabled: topicAntiRoteEnabled
        })
      });
      if (res.ok) {
        setAntiRoteSavedSuccess(true);
        setTimeout(() => setAntiRoteSavedSuccess(false), 2500);
      }
    } catch (err: any) {
      alert('Lỗi lưu cấu hình Anti-Rote: ' + err.message);
    }
  };

  const fetchUpdateInfo = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/update/info`);
      if (res.ok) {
        const info = await res.json();
        setUpdateServerInfo(info);
      }
    } catch (e) {}
  };

  const handlePublishUpdate = async () => {
    const electronAPI = (window as any).electronAPI;
    if (!electronAPI?.publishUpdateFile) {
      alert('Chức năng này chỉ khả dụng khi chạy trên ứng dụng ChauCaoJudge LAN Desktop.');
      return;
    }

    try {
      const res = await electronAPI.publishUpdateFile();
      if (res.canceled) return;

      if (res.success) {
        setPublishMessage(`Đã phát hành thành công: ${res.fileName} (${res.sizeMB} MB)`);
        fetchUpdateInfo();

        // Broadcast to all students via server
        await apiFetch(`${serverUrl}/api/update/broadcast`, { method: 'POST' });
        setTimeout(() => setPublishMessage(''), 5000);
      } else {
        alert('Lỗi phát hành file: ' + (res.error || 'Lỗi không xác định'));
      }
    } catch (err: any) {
      alert('Lỗi: ' + err.message);
    }
  };

  const handleOpenUpdatesFolder = async () => {
    const electronAPI = (window as any).electronAPI;
    if (electronAPI?.openUpdatesFolder) {
      await electronAPI.openUpdatesFolder();
    } else {
      alert('Chức năng này chỉ khả dụng trên ứng dụng Desktop.');
    }
  };

  const handleTriggerCheckUpdate = () => {
    window.dispatchEvent(new Event('check-app-update-now'));
  };

  const fetchDiagnostics = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/diagnostics`);
      if (res.ok) {
        const data: DiagnosticsInfo = await res.json();
        setDiag(data);
        setCompilerPath(data.settings.compilerPath || 'g++');
        setServerName(data.settings.serverName || 'Phòng Máy Chấm C++ Nội Bộ');
        setContestMode(data.settings.contestMode === true || data.settings.contestMode === 'true' || data.settings.contestMode === 1);
        setFreezeScoreboard(data.settings.freezeScoreboard === true || data.settings.freezeScoreboard === 'true');
        setSubmissionMode(data.settings.submissionMode || 'direct');
        setSubmissionsClosed(data.settings.submissionsClosed === true || data.settings.submissionsClosed === 'true');
        setDeviceRegistrationEnabled(data.settings.device_registration_enabled === true || data.settings.device_registration_enabled === 'true');
        fetchRegisteredDevices();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch(`${serverUrl}/api/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverName,
          compilerPath,
          contestMode,
          freezeScoreboard,
          submissionMode,
          submissionsClosed,
          device_registration_enabled: deviceRegistrationEnabled
        })
      });
      if (res.ok) {
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 2500);
        fetchDiagnostics();
      }
    } catch (e) {
      alert('Lỗi cập nhật cấu hình: ' + e);
    }
  };

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Server size={24} style={{ color: 'var(--primary-light)' }} />
            <h2 style={{ fontSize: '1.4rem' }}>Cấu Hình Máy Chấm & Môi Trường Sandbox</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem' }}>
            Quản lý trình biên dịch C++, chế độ bảo mật Sandbox Docker / Native, và Chế độ thi đấu (Contest Mode)
          </p>
        </div>

        <button className="btn btn-outline btn-sm" onClick={fetchDiagnostics}>
          <RefreshCw size={14} /> Kiểm tra lại
        </button>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang kiểm tra hệ thống...</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Diagnostic Status Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {/* Docker Status */}
            <div className="glass-card" style={{ 
              borderLeft: `4px solid ${diag?.hasDocker ? 'var(--accent-emerald)' : 'var(--accent-amber)'}` 
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>DOCKER CONTAINER SANDBOX</span>
                {diag?.hasDocker ? (
                  <span className="badge badge-ac">Đang Hoạt Động</span>
                ) : (
                  <span className="badge badge-tle">Chưa Cài Đặt</span>
                )}
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                {diag?.hasDocker ? diag.dockerVersion : 'Sử dụng Native Watchdog Sandbox'}
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {diag?.hasDocker 
                  ? 'Cô lập tuyệt đối qua container gcc:latest, cgroups và không có quyền truy cập mạng' 
                  : 'Hệ thống tự động sử dụng Sandbox giới hạn thời gian & bộ nhớ trên tiến trình nội bộ'}
              </p>
            </div>

            {/* G++ Compiler Status */}
            <div className="glass-card" style={{ 
              borderLeft: `4px solid ${diag?.hasGpp ? 'var(--accent-emerald)' : 'var(--accent-cyan)'}` 
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>TRÌNH BIÊN DỊCH C++ (G++)</span>
                {diag?.hasGpp ? (
                  <span className="badge badge-ac">Đã Nhận Diện</span>
                ) : (
                  <span className="badge badge-tle">Chế Độ Giả Lập</span>
                )}
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                {diag?.hasGpp ? diag.gppVersion : 'Built-in Emulator / Fallback Active'}
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {diag?.hasGpp 
                  ? `Đường dẫn: ${diag.gppPath}` 
                  : 'Chế độ giả lập thông minh đang chạy sẵn sàng để thử nghiệm UI và chấm bài'}
              </p>
            </div>

            {/* LAN Beacon Status */}
            <div className="glass-card" style={{ borderLeft: '4px solid var(--primary)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>PHÁT BEACON MẠNG LAN</span>
                <span className="badge badge-ac">Đang Phát Sóng</span>
              </div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>
                Cổng UDP 41234 & HTTP 4000
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Các máy học sinh trong cùng mạng WiFi / mạng dây trường học có thể tự động dò thấy máy này
              </p>
            </div>
          </div>

          {/* Settings Form */}
          <form onSubmit={handleSaveSettings} className="glass-panel" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '1.15rem', marginBottom: '18px' }}>Cấu Hình Máy Chủ & Kỳ Thi</h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  TÊN PHÒNG MÁY CHỦ HIỂN THỊ TRÊN MẠNG LAN
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                  placeholder="Ví dụ: Phòng Máy 1 - Thầy Nam (10A1)"
                />
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  ĐƯỜNG DẪN TRÌNH BIÊN DỊCH G++ (NẾU CẦN CHỈ ĐỊNH)
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={compilerPath}
                  onChange={(e) => setCompilerPath(e.target.value)}
                  placeholder="g++ hoặc C:\MinGW\bin\g++.exe"
                />
              </div>
            </div>


            {/* Contest Mode Switches */}
            <div style={{ background: 'var(--bg-surface-elevated)', padding: '16px', borderRadius: 'var(--radius-md)', marginBottom: '20px' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '12px' }}>
                CHẾ ĐỘ THI ĐẤU (CONTEST MODE)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={contestMode}
                    onChange={(e) => setContestMode(e.target.checked)}
                  />
                  <span>
                    <strong>Kích hoạt Chế độ Thi đấu</strong> (Khóa xem kết quả test chi tiết của học sinh cho đến khi hết giờ thi)
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={freezeScoreboard}
                    onChange={(e) => setFreezeScoreboard(e.target.checked)}
                  />
                  <span>
                    <strong>Đóng băng Bảng Xếp Hạng (Freeze Scoreboard)</strong> (Ẩn cập nhật điểm trong 15 phút cuối trận thi để tăng kịch tính)
                  </span>
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                  <input
                    type="checkbox"
                    checked={submissionsClosed}
                    onChange={(e) => setSubmissionsClosed(e.target.checked)}
                  />
                  <span>
                    <strong style={{ color: submissionsClosed ? '#f87171' : 'inherit' }}>
                      Đóng cổng nộp bài (Khóa cổng nhận bài nộp)
                    </strong>{' '}
                    (Khi bật, học sinh không thể nộp thêm bài mới. Tắt đi để mở lại cổng nộp bài bình thường)
                  </span>
                </label>
              </div>
            {/* Device Registration Mode Switch */}
            <div style={{ background: 'var(--bg-surface-elevated)', padding: '16px', borderRadius: 'var(--radius-md)', marginBottom: '20px' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: '12px' }}>
                ĐĂNG KÝ THIẾT BỊ PHÒNG MÁY (DEVICE REGISTRATION)
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontSize: '0.88rem' }}>
                <input
                  type="checkbox"
                  checked={deviceRegistrationEnabled}
                  onChange={(e) => setDeviceRegistrationEnabled(e.target.checked)}
                />
                <span>
                  <strong>Bật Chế độ "Đăng ký máy"</strong> (Khi bật, lần đăng nhập đầu của mỗi tài khoản sẽ tự động lưu cặp mã phần cứng và MachineGuid Windows. Khi tắt, hệ thống không tự lưu thêm.)
                </span>
              </label>

              <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => {
                      fetchRegisteredDevices();
                      setShowDeviceModal(true);
                    }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    📋 Xem danh sách máy đã đăng ký {deviceListInfo ? `(${deviceListInfo.totalRegistered})` : ''}
                  </button>
                  {deviceListInfo && deviceListInfo.duplicateCount > 0 && (
                    <span style={{ fontSize: '0.82rem', color: '#f87171', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ⚠️ Có ${deviceListInfo.duplicateCount} máy trùng mã phần cứng!
                    </span>
                  )}
                  {deviceListInfo && deviceListInfo.unreliableCount > 0 && (
                    <span style={{ fontSize: '0.82rem', color: '#f59e0b', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                      ⚠️ Có ${deviceListInfo.unreliableCount} máy phần cứng không tin cậy
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                {savedSuccess && (
                  <span style={{ color: 'var(--accent-emerald)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={15} /> Đã lưu và áp dụng cấu hình thành công!
                  </span>
                )}
              </div>
              <button type="submit" className="btn btn-primary">
                <Save size={16} /> Lưu Thay Đổi Cấu Hình
              </button>
            </div>
                    </form>

          {/* ======================================================== */}
          {/* ANTI-ROTE LEARNING SYSTEM CONFIGURATION (HỌC THẬT)       */}
          {/* ======================================================== */}
          <form onSubmit={handleSaveAntiRoteConfig} className="glass-panel" style={{ padding: '24px', marginTop: '16px', borderLeft: '4px solid #f59e0b' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', margin: 0, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldAlert size={20} /> Cấu Hình Hệ Thống "Học Thật, Không Học Vẹt" (Anti-Rote)
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '4px 0 0 0' }}>
                  Thiết lập các ngưỡng phát hiện gian lận, cờ cảnh báo bế tắc và bảo vệ chuẩn độ thành thạo (Mastery)
                </p>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGÀY BẮT ĐẦU DẠY THỰC TẾ VỚI LỚP (START DATE)
                </label>
                <input
                  type="date"
                  className="input-field"
                  value={antiRoteStartDate}
                  onChange={(e) => setAntiRoteStartDate(e.target.value)}
                  style={{ width: '100%' }}
                />
                <p style={{ fontSize: '0.78rem', color: '#fbbf24', marginTop: '4px', fontStyle: 'italic' }}>
                  📌 <strong>Ghi chú quan trọng:</strong> Hãy đặt lại ngày này khi bắt đầu dạy thật với lớp để hệ thống bắt đầu tính ngày hoạt động chuẩn xác, tránh phạt thời gian trước đó.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG LỜI GIẢI CHUẨN PHỔ BIẾN (CANONICAL HASH RATIO)
                </label>
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="0.9"
                  className="input-field"
                  value={canonicalHashRatio}
                  onChange={(e) => setCanonicalHashRatio(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 0.30 (30%). Nếu ≥ 30% học sinh đạt AC có cùng hash chuẩn hóa thì coi là lời giải chuẩn ngắn, không tính là chép bài.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG TOKEN TỐI THIỂU ĐỂ SO HASH (TOKEN THRESHOLD)
                </label>
                <input
                  type="number"
                  min="10"
                  max="200"
                  className="input-field"
                  value={minTokenThreshold}
                  onChange={(e) => setMinTokenThreshold(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 25 tokens. Code dưới ngưỡng này không so hash để tránh báo động giả trên code mẫu ngắn.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG NỘP SAI LIÊN TIẾP KÍCH HOẠT CỜ ĐỎ
                </label>
                <input
                  type="number"
                  min="3"
                  max="30"
                  className="input-field"
                  value={consecutiveFails}
                  onChange={(e) => setConsecutiveFails(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 8 lần nộp sai liên tiếp không đạt AC sẽ ghi nhận Cờ Đỏ cảnh báo bế tắc cho giáo viên.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                  NGƯỠNG NGÀY KHÔNG NỘP BÀI KÍCH HOẠT CỜ ĐỎ
                </label>
                <input
                  type="number"
                  min="1"
                  max="60"
                  className="input-field"
                  value={inactivityDays}
                  onChange={(e) => setInactivityDays(Number(e.target.value))}
                />
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Mặc định 7 ngày. Tính từ ngày nộp gần nhất hoặc từ ngày bắt đầu dạy (tùy mốc nào mới hơn).
                </p>
              </div>
            </div>

            {/* Bật / Tắt theo từng chủ đề Roadmap */}
            <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-subtle)', paddingTop: '16px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#fbbf24', display: 'block' }}>
                    BẬT / TẮT TÍNH NĂNG ANTI-ROTE THEO CHỦ ĐỀ ROADMAP
                  </label>
                  <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                    Chủ đề được BẬT sẽ áp dụng 6 bước, thanh điểm Mastery, bài biến thể, tìm lỗi, kiểm tra. Chủ đề TẮT sẽ hiển thị tự do như roadmap cũ (không khóa học sinh).
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => {
                      const allTrue: Record<string, boolean> = {};
                      ROADMAP_TOPICS_LIST.forEach(t => allTrue[t.id] = true);
                      setTopicAntiRoteEnabled(allTrue);
                    }}
                  >
                    Bật tất cả
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={() => {
                      const phase03: Record<string, boolean> = {};
                      ROADMAP_TOPICS_LIST.forEach((t, idx) => phase03[t.id] = idx < 11);
                      setTopicAntiRoteEnabled(phase03);
                    }}
                  >
                    Mặc định (Phase 0-3)
                  </button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '8px', maxHeight: '250px', overflowY: 'auto', padding: '6px', background: 'rgba(0,0,0,0.15)', borderRadius: '8px' }}>
                {ROADMAP_TOPICS_LIST.map((topic, idx) => {
                  const isEnabled = topicAntiRoteEnabled[topic.id] !== undefined ? !!topicAntiRoteEnabled[topic.id] : (idx < 11);
                  return (
                    <label
                      key={topic.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '6px 10px',
                        borderRadius: '6px',
                        background: isEnabled ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 255, 255, 0.02)',
                        border: `1px solid ${isEnabled ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-subtle)'}`,
                        cursor: 'pointer',
                        fontSize: '0.78rem'
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={(e) => {
                          setTopicAntiRoteEnabled(prev => ({
                            ...prev,
                            [topic.id]: e.target.checked
                          }));
                        }}
                      />
                      <span style={{ color: isEnabled ? '#f8fafc' : 'var(--text-muted)' }}>
                        <strong style={{ color: isEnabled ? '#fbbf24' : 'inherit' }}>[{topic.id}]</strong> {topic.title}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                {antiRoteSavedSuccess && (
                  <span style={{ color: 'var(--accent-emerald)', fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <CheckCircle size={15} /> Đã lưu cấu hình Hệ thống Học thật thành công!
                  </span>
                )}
              </div>
              <button type="submit" className="btn btn-primary" style={{ background: '#d97706', borderColor: '#b45309' }}>
                <Save size={16} /> Lưu Cấu Hình Anti-Rote
              </button>
            </div>
          </form>

          {/* ======================================== */}
          {/* LAN AUTO-UPDATE MANAGEMENT CARD          */}
          {/* ======================================== */}
          <div className="glass-card" style={{ marginTop: '8px', borderLeft: '4px solid #6366f1' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ArrowUpCircle size={22} style={{ color: '#6366f1' }} />
                <div>
                  <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Cập Nhật Phần Mềm Tự Động Qua LAN</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '2px 0 0 0' }}>
                    Phát hành và phân phối bản cập nhật cho toàn bộ máy học sinh trong phòng máy
                  </p>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.2)', color: '#a5b4fc', border: '1px solid rgba(99, 102, 241, 0.4)' }}>
                  Phiên bản hiện tại: v{currentAppVersion}
                </span>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleTriggerCheckUpdate}
                  title="Kiểm tra bản cập nhật mới từ máy chủ"
                >
                  <RefreshCw size={13} /> Kiểm tra cập nhật
                </button>
              </div>
            </div>

            {publishMessage && (
              <div style={{
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                color: '#34d399',
                borderRadius: 'var(--radius-sm)',
                padding: '10px 14px',
                fontSize: '0.85rem',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <CheckCircle size={16} /> {publishMessage}
              </div>
            )}

            <div style={{
              background: 'var(--bg-surface-elevated)',
              padding: '16px',
              borderRadius: 'var(--radius-md)',
              marginBottom: '16px'
            }}>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '10px' }}>
                BẢN CẬP NHẬT ĐANG PHỤC VỤ MÁY CON (STUDENT CLIENTS)
              </div>
              
              {updateServerInfo?.latestInstaller ? (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.95rem', color: '#f1f5f9' }}>
                      {updateServerInfo.latestInstaller.fileName}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                      Phiên bản: <strong style={{ color: '#34d399' }}>v{updateServerInfo.latestInstaller.version}</strong> • Dung lượng: {updateServerInfo.latestInstaller.fileSizeMB} MB
                    </div>
                  </div>
                  <span className="badge badge-ac">Sẵn Sàng Phát Hành</span>
                </div>
              ) : (
                <div style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                  Chưa có bản cập nhật nào trong thư mục máy chủ. Hãy chọn file .exe hoặc copy vào thư mục updates.
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handlePublishUpdate}
                style={{ background: 'linear-gradient(135deg, #4f46e5, #7c3aed)' }}
              >
                <UploadCloud size={16} /> Chọn File .exe Để Phát Hành Cập Nhật
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={handleOpenUpdatesFolder}
              >
                <FolderOpen size={16} /> Mở Thư Mục Cập Nhật (Explorer)
              </button>
            </div>

            <div style={{
              marginTop: '16px',
              padding: '12px 14px',
              background: 'rgba(255, 255, 255, 0.03)',
              borderRadius: 'var(--radius-sm)',
              border: '1px dashed rgba(255, 255, 255, 0.1)',
              fontSize: '0.8rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.6
            }}>
              <strong style={{ color: 'var(--text-main)' }}>Quy trình cập nhật nhanh cho phòng máy:</strong><br />
              1. Tăng version trong <code>package.json</code> (ví dụ: <code>1.0.8</code> &rarr; <code>1.0.9</code>)<br />
              2. Chạy lệnh <code>npm run build:exe</code> để tạo bộ cài đặt mới trong thư mục <code>release/</code><br />
              3. Bấm nút <strong>"Chọn File .exe Để Phát Hành"</strong> ở trên &rarr; Hệ thống tự động đẩy thông báo sang toàn bộ máy học sinh để các máy tự cập nhật và khởi động lại!
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: DANH SÁCH MÁY ĐÃ ĐĂNG KÝ (QUẢN LÝ THIẾT BỊ) ── */}
      {showDeviceModal && (
        <div className="modal-overlay" onClick={() => setShowDeviceModal(false)}>
          <div 
            className="glass-panel" 
            style={{ width: '100%', maxWidth: '960px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '24px', borderRadius: '16px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  🖥️ DANH SÁCH MÁY ĐÃ ĐĂNG KÝ PHÒNG MÁY
                </h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Đối chiếu mã phần cứng (Mainboard+Disk+UUID) và MachineGuid Windows của từng tài khoản học sinh
                </div>
              </div>
              <button className="btn btn-outline btn-sm" onClick={() => setShowDeviceModal(false)}>
                ✕
              </button>
            </div>

            {/* Summary statistics bar */}
            {deviceListInfo && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '16px' }}>
                <div style={{ background: 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>TỔNG MÁY ĐÃ ĐĂNG KÝ</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                    {deviceListInfo.totalRegistered} tài khoản
                  </div>
                </div>
                <div style={{ background: deviceListInfo.duplicateCount > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${deviceListInfo.duplicateCount > 0 ? 'rgba(239,68,68,0.3)' : 'var(--border-subtle)'}` }}>
                  <div style={{ fontSize: '0.72rem', color: deviceListInfo.duplicateCount > 0 ? '#f87171' : 'var(--text-muted)' }}>TRÙNG MÃ PHẦN CỨNG</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: deviceListInfo.duplicateCount > 0 ? '#f87171' : 'var(--text-main)' }}>
                    {deviceListInfo.duplicateCount} tài khoản
                  </div>
                </div>
                <div style={{ background: deviceListInfo.unreliableCount > 0 ? 'rgba(245,158,11,0.1)' : 'rgba(255,255,255,0.03)', padding: '10px 14px', borderRadius: '8px', border: `1px solid ${deviceListInfo.unreliableCount > 0 ? 'rgba(245,158,11,0.3)' : 'var(--border-subtle)'}` }}>
                  <div style={{ fontSize: '0.72rem', color: deviceListInfo.unreliableCount > 0 ? '#f59e0b' : 'var(--text-muted)' }}>PHẦN CỨNG KHÔNG TIN CẬY</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: deviceListInfo.unreliableCount > 0 ? '#f59e0b' : 'var(--text-main)' }}>
                    {deviceListInfo.unreliableCount} máy
                  </div>
                </div>
              </div>
            )}

            {/* Device list table */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loadingDevices ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang tải danh sách thiết bị...</div>
              ) : !deviceListInfo || deviceListInfo.devices.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Chưa có thiết bị nào được đăng ký.</div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '8px 10px' }}>STT</th>
                      <th style={{ padding: '8px 10px' }}>Học sinh / Tài khoản</th>
                      <th style={{ padding: '8px 10px' }}>Lớp</th>
                      <th style={{ padding: '8px 10px' }}>Mã phần cứng (SHA)</th>
                      <th style={{ padding: '8px 10px' }}>MachineGuid (SHA)</th>
                      <th style={{ padding: '8px 10px' }}>Ngày đăng ký</th>
                      <th style={{ padding: '8px 10px' }}>Trạng thái</th>
                      <th style={{ padding: '8px 10px', textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deviceListInfo.devices.map((d: any, idx: number) => (
                      <tr 
                        key={d.userId}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          background: d.isDuplicate ? 'rgba(239,68,68,0.06)' : (d.deviceUnreliable ? 'rgba(245,158,11,0.04)' : undefined)
                        }}
                      >
                        <td style={{ padding: '10px' }}>{idx + 1}</td>
                        <td style={{ padding: '10px' }}>
                          <div style={{ fontWeight: 700 }}>{d.fullName}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>@{d.username}</div>
                        </td>
                        <td style={{ padding: '10px' }}>{d.className || '-'}</td>
                        <td style={{ padding: '10px', fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }} title={d.deviceHardwareHash}>
                          {d.deviceHardwareHash ? `${d.deviceHardwareHash.slice(0, 10)}...` : '-'}
                        </td>
                        <td style={{ padding: '10px', fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }} title={d.deviceOsHash}>
                          {d.deviceOsHash ? `${d.deviceOsHash.slice(0, 10)}...` : '-'}
                        </td>
                        <td style={{ padding: '10px', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {d.deviceRegisteredAt ? new Date(d.deviceRegisteredAt).toLocaleDateString('vi-VN') : '-'}
                        </td>
                        <td style={{ padding: '10px' }}>
                          {d.isDuplicate ? (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(239,68,68,0.2)', color: '#f87171', fontWeight: 700, fontSize: '0.74rem' }}>
                              ⚠️ Trùng với @{d.duplicateWith.join(', @')}
                            </span>
                          ) : d.deviceUnreliable ? (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.2)', color: '#f59e0b', fontWeight: 700, fontSize: '0.74rem' }} title={d.deviceUnreliable}>
                              ⚠️ Không tin cậy
                            </span>
                          ) : (
                            <span style={{ padding: '2px 6px', borderRadius: '4px', background: 'rgba(16,185,129,0.15)', color: 'var(--verdict-ac)', fontWeight: 600, fontSize: '0.74rem' }}>
                              ✓ Hợp lệ
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline"
                            onClick={() => handleResetSingleDevice(d.userId, d.fullName)}
                            style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                            title="Xóa máy đã lưu để cho phép đăng ký lại máy mới"
                          >
                            Đặt lại máy
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

