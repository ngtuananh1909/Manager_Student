import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../lib/api';
import { Problem } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import {
  ShieldAlert,
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  ArrowRight,
  Eye,
  X,
  Flag,
  Clock,
  Check,
  Filter,
  UserCheck
} from 'lucide-react';

interface SuspectPair {
  id: string;
  student1: { id: string; name: string; submissionId: string; code: string; submittedAt: string };
  student2: { id: string; name: string; submissionId: string; code: string; submittedAt: string };
  similarity: number;
  riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
}

interface AntiRoteFlag {
  id: number;
  userId: string;
  fullName: string;
  username: string;
  topicId: string;
  loaiCo: string;
  mau: 'do' | 'vang';
  lyDo: string;
  chiTiet: any;
  taoLuc: string;
  daXem: boolean;
  trangThai: string;
}

export const PlagiarismView: React.FC = () => {
  const { serverUrl } = useNetwork();

  // Navigation Tab
  const [activeTab, setActiveTab] = useState<'flags' | 'plagiarism'>('flags');

  // Anti-Rote Flags State
  const [flags, setFlags] = useState<AntiRoteFlag[]>([]);
  const [loadingFlags, setLoadingFlags] = useState(false);
  const [resolvingFlagId, setResolvingFlagId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [filterMau, setFilterMau] = useState<'ALL' | 'do' | 'vang'>('ALL');
  const [filterTrangThai, setFilterTrangThai] = useState<'ALL' | 'mo' | 'da_xem' | 'tu_dong_dong'>('mo');
  const [filterLoaiCo, setFilterLoaiCo] = useState<string>('ALL');
  const [filterLoaiTinHieu, setFilterLoaiTinHieu] = useState<string>('ALL');

  // Plagiarism Scanner State
  const [problems, setProblems] = useState<Problem[]>([]);
  const [selectedProblemId, setSelectedProblemId] = useState<string>('');
  const [threshold, setThreshold] = useState<number>(65);
  const [pairs, setPairs] = useState<SuspectPair[]>([]);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [inspectPair, setInspectPair] = useState<SuspectPair | null>(null);

  useEffect(() => {
    fetchProblems();
    fetchFlags();
  }, [serverUrl]);

  const fetchProblems = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/problems`);
      if (res.ok) {
        const data: Problem[] = await res.json();
        setProblems(data);
        if (data.length > 0 && !selectedProblemId) {
          setSelectedProblemId(data[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchFlags = async () => {
    setLoadingFlags(true);
    try {
      let url = `${serverUrl}/api/anti-rote/flags`;
      const params = new URLSearchParams();
      if (filterMau !== 'ALL') params.append('mau', filterMau);
      if (filterTrangThai !== 'ALL') params.append('trangThai', filterTrangThai);
      if (filterLoaiCo !== 'ALL') params.append('loaiCo', filterLoaiCo);
      if (filterLoaiTinHieu !== 'ALL') params.append('loaiTinHieu', filterLoaiTinHieu);

      if (params.toString()) {
        url += `?${params.toString()}`;
      }

      const res = await apiFetch(url);
      if (res.ok) {
        const data = await res.json();
        setFlags(data);
      }
    } catch (e) {
      console.error('Lỗi tải danh sách cờ:', e);
    } finally {
      setLoadingFlags(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'flags') {
      fetchFlags();
    }
  }, [filterMau, filterTrangThai, filterLoaiCo, filterLoaiTinHieu, activeTab]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
  };

  const handleMarkResolved = async (flagId: number) => {
    setResolvingFlagId(flagId);
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/flags/${flagId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trangThai: 'da_xem' })
      });
      if (res.ok) {
        setFlags(prev => prev.map(f => f.id === flagId ? { ...f, trangThai: 'da_xem', daXem: true } : f));
        showToast('success', 'Đã đánh dấu đã xem cờ cảnh báo.');
      } else {
        const errData = await res.json().catch(() => ({}));
        showToast('error', errData.error || 'Không thể cập nhật trạng thái cờ.');
      }
    } catch (err: any) {
      showToast('error', 'Lỗi cập nhật cờ: ' + err.message);
    } finally {
      setResolvingFlagId(null);
    }
  };

  const handleScan = async () => {
    if (!selectedProblemId) return;
    setIsScanning(true);
    setInspectPair(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/anticheat/scan/${selectedProblemId}?threshold=${threshold}`);
      if (res.ok) {
        const data = await res.json();
        setPairs(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsScanning(false);
    }
  };

  const getLoaiCoTitle = (loaiCo: string) => {
    switch (loaiCo) {
      case 'nghi_hoc_vet': return 'Nghi vấn học vẹt (≥ 2 tín hiệu)';
      case 'sai_lien_tiep': return 'Nộp sai liên tiếp (Bế tắc)';
      case 'ac_qua_nhanh': return 'AC quá nhanh dưới thời gian tối thiểu';
      case 'goi_y_muc_3_ac_nhanh': return 'Dùng gợi ý giải pháp & AC nhanh';
      case 'trung_code_hash': return 'Trùng mã hash chuẩn hóa';
      case 'co_do': return 'Không nộp bài roadmap (≥ 7 ngày)';
      case 'thieu_bai_on': return 'Chủ đề thiếu bài ôn mới';
      default: return loaiCo;
    }
  };

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {/* Title */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={26} style={{ color: 'var(--accent-rose)' }} />
            <h2 style={{ fontSize: '1.4rem', margin: 0 }}>Hệ Thống Giám Sát Học Thật & Chống Gian Lận</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '4px 0 0 0' }}>
            Theo dõi cờ cảnh báo học vẹt, bế tắc của học sinh và phân tích cấu trúc mã nguồn C++
          </p>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
        <button
          className={`btn ${activeTab === 'flags' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('flags')}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px' }}
        >
          <Flag size={16} /> Cờ Cảnh Báo Học Vẹt & Bế Tắc ({flags.filter(f => f.trangThai === 'mo').length} Mở)
        </button>

        <button
          className={`btn ${activeTab === 'plagiarism' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveTab('plagiarism')}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 16px' }}
        >
          <ShieldAlert size={16} /> So Sánh Đạo Code Theo Bài
        </button>
      </div>

      {/* ======================================================== */}
      {/* TAB 1: CỜ CẢNH BÁO HỌC VẸT (ANTI-ROTE FLAGS)             */}
      {/* ======================================================== */}
      {activeTab === 'flags' && (
        <div>
          {/* Filter Bar */}
          <div className="glass-card ccj-hairline" style={{ background: 'var(--ccj-surface-low, var(--bg-surface))', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '20px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
                  MÀU CỜ
                </label>
                <select
                  className="input-field"
                  value={filterMau}
                  onChange={(e) => setFilterMau(e.target.value as any)}
                  style={{ minWidth: '130px' }}
                >
                  <option value="ALL">Tất cả màu</option>
                  <option value="do">🔴 Cờ Đỏ (Nguy hiểm)</option>
                  <option value="vang">🟡 Cờ Vàng (Nghi vấn)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
                  TRẠNG THÁI
                </label>
                <select
                  className="input-field"
                  value={filterTrangThai}
                  onChange={(e) => setFilterTrangThai(e.target.value as any)}
                  style={{ minWidth: '150px' }}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="mo">Đang mở (Chưa xử lý)</option>
                  <option value="da_xem">Đã xem / Đã xử lý</option>
                  <option value="tu_dong_dong">Tự động đóng</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
                  LOẠI CỜ
                </label>
                <select
                  className="input-field"
                  value={filterLoaiCo}
                  onChange={(e) => setFilterLoaiCo(e.target.value)}
                  style={{ minWidth: '180px' }}
                >
                  <option value="ALL">Tất cả loại cờ</option>
                  <option value="nghi_hoc_vet">🟡 Nghi vấn học vẹt</option>
                  <option value="sai_lien_tiep">Nộp sai liên tiếp (Bế tắc)</option>
                  <option value="co_do">🔴 Cờ đỏ (Không nộp bài 7 ngày)</option>
                  <option value="thieu_bai_on">Thiếu bài ôn</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '3px' }}>
                  LỌC TÍN HIỆU
                </label>
                <select
                  className="input-field"
                  value={filterLoaiTinHieu}
                  onChange={(e) => setFilterLoaiTinHieu(e.target.value)}
                  style={{ minWidth: '170px' }}
                >
                  <option value="ALL">Tất cả tín hiệu</option>
                  <option value="ac_qua_nhanh">⚡ AC quá nhanh</option>
                  <option value="trung_code_hash">📋 Trùng mã hash</option>
                  <option value="bien_the_rot">⚠️ Rớt biến thể</option>
                  <option value="on_lai_sai">🔄 Ôn lại sai</option>
                  <option value="loi_lap_lai">🔁 Lỗi lặp lại</option>
                  <option value="goi_y_muc_3">💡 Gợi ý mức 3</option>
                </select>
              </div>
            </div>

            <button
              className="btn btn-outline btn-sm"
              onClick={fetchFlags}
              disabled={loadingFlags}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <RefreshCw size={14} className={loadingFlags ? 'animate-spin' : ''} /> Làm mới
            </button>
          </div>

          {/* Flags List */}
          {loadingFlags ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              <RefreshCw size={24} className="animate-spin" style={{ marginBottom: '8px' }} />
              <div>Đang tải danh sách cờ cảnh báo...</div>
            </div>
          ) : flags.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>
              <CheckCircle size={36} color="var(--accent-emerald)" style={{ marginBottom: '10px' }} />
              <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>Không có cờ cảnh báo nào thỏa điều kiện lọc!</div>
              <div style={{ fontSize: '0.82rem', marginTop: '4px' }}>Học sinh đang học tập tích cực và không có dấu hiệu học vẹt hoặc bế tắc.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {flags.map(flag => (
                <div
                  key={flag.id}
                  className="glass-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '16px 20px',
                    borderLeft: `5px solid ${flag.mau === 'do' ? 'var(--accent-rose)' : '#f59e0b'}`,
                    opacity: flag.trangThai === 'mo' ? 1 : 0.75
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '16px' }}>
                    <div style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '50%',
                      background: flag.mau === 'do' ? 'rgba(244, 63, 94, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: flag.mau === 'do' ? 'var(--accent-rose)' : '#fbbf24',
                      flexShrink: 0
                    }}>
                      <Flag size={20} />
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--text-main)' }}>
                          {flag.fullName || flag.username}
                        </span>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          (@{flag.username})
                        </span>
                        <span className="badge" style={{
                          background: flag.mau === 'do' ? 'rgba(244, 63, 94, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                          color: flag.mau === 'do' ? 'var(--accent-rose)' : '#fbbf24',
                          border: `1px solid ${flag.mau === 'do' ? 'rgba(244, 63, 94, 0.4)' : 'rgba(245, 158, 11, 0.4)'}`
                        }}>
                          {getLoaiCoTitle(flag.loaiCo)}
                        </span>
                        <span className="badge" style={{
                          background: flag.trangThai === 'mo' ? 'rgba(239, 68, 68, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: flag.trangThai === 'mo' ? '#f87171' : '#34d399'
                        }}>
                          {flag.trangThai === 'mo' ? 'Chưa xử lý' : flag.trangThai === 'da_xem' ? 'Đã xem' : 'Tự động đóng'}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.88rem', color: 'var(--text-main)', marginTop: '4px' }}>
                        {flag.lyDo}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '6px' }}>
                        <span>Chủ đề: <strong>{flag.topicId}</strong></span>
                        <span>Thời gian: {new Date(flag.taoLuc).toLocaleString('vi-VN')}</span>
                        {flag.chiTiet?.note && (
                          <span style={{ fontStyle: 'italic', color: '#94a3b8' }}>
                            ({flag.chiTiet.note})
                          </span>
                        )}
                      </div>

                      {flag.loaiCo === 'nghi_hoc_vet' && flag.chiTiet?.signals && flag.chiTiet.signals.length > 0 && (
                        <div style={{ marginTop: '10px', background: 'rgba(0,0,0,0.2)', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#fbbf24', marginBottom: '6px' }}>
                            CHI TIẾT CÁC TÍN HIỆU NGHI VẤN ({flag.chiTiet.signals.length} tín hiệu, {flag.chiTiet.distinctCount || 0} loại):
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {flag.chiTiet.signals.map((sig: any, idx: number) => {
                              const getSigBadge = (type: string) => {
                                switch (type) {
                                  case 'ac_qua_nhanh': return { label: '⚡ AC quá nhanh', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' };
                                  case 'trung_code_hash': return { label: '📋 Trùng mã hash', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)' };
                                  case 'bien_the_rot': return { label: '⚠️ Rớt biến thể', color: '#f97316', bg: 'rgba(249, 115, 22, 0.15)' };
                                  case 'on_lai_sai': return { label: '🔄 Ôn lại sai', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.15)' };
                                  case 'loi_lap_lai': return { label: '🔁 Lỗi lặp lại', color: '#eab308', bg: 'rgba(234, 179, 8, 0.15)' };
                                  case 'goi_y_muc_3': return { label: '💡 Dùng gợi ý mức 3', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.15)' };
                                  default: return { label: type, color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.15)' };
                                }
                              };
                              const badge = getSigBadge(sig.loai || sig.loaiTinHieu);
                              return (
                                <div key={idx} style={{
                                  fontSize: '0.74rem',
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  background: badge.bg,
                                  border: `1px solid ${badge.color}40`,
                                  color: badge.color,
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '6px'
                                }}>
                                  <strong>{badge.label}</strong>
                                  {sig.problemId && <span style={{ color: '#cbd5e1' }}>[{sig.problemId}]</span>}
                                  {sig.detail?.matchedUsername && (
                                    <span style={{ color: '#f87171' }}>chép từ @{sig.detail.matchedUsername}</span>
                                  )}
                                  <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>
                                    {sig.taoLuc ? new Date(sig.taoLuc).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    {flag.trangThai === 'mo' ? (
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleMarkResolved(flag.id)}
                        disabled={resolvingFlagId === flag.id}
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                      >
                        <Check size={14} /> Đã Xử Lý
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle size={14} color="var(--accent-emerald)" /> Đã hoàn tất
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* TAB 2: QUÉT ĐẠO CODE (PLAGIARISM SCANNER)                 */}
      {/* ======================================================== */}
      {activeTab === 'plagiarism' && (
        <div>
          {/* Control Bar */}
          <div className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1 }}>
              <div style={{ minWidth: '220px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  CHỌN BÀI TẬP ĐỂ QUÉT
                </label>
                <select
                  className="input-field"
                  value={selectedProblemId}
                  onChange={(e) => setSelectedProblemId(e.target.value)}
                >
                  {problems.map(p => (
                    <option key={p.id} value={p.id}>[{p.code}] {p.title}</option>
                  ))}
                </select>
              </div>

              <div style={{ width: '160px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '4px' }}>
                  NGƯỠNG TRÙNG LẶP ({threshold}%)
                </label>
                <input
                  type="range"
                  min="40"
                  max="95"
                  step="5"
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  style={{ width: '100%', accentColor: 'var(--primary)' }}
                />
              </div>
            </div>

            <button
              className="btn btn-primary"
              onClick={handleScan}
              disabled={isScanning || !selectedProblemId}
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <RefreshCw size={16} className={isScanning ? 'animate-spin' : ''} />
              {isScanning ? 'Đang Phân Tích Cấu Trúc...' : 'Bắt Đầu Quét Đạo Văn'}
            </button>
          </div>

          {/* Results List */}
          {pairs.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Tìm thấy <strong>{pairs.length}</strong> cặp bài nộp có mức độ tương đồng vượt ngưỡng {threshold}%:
              </div>

              {pairs.map(p => (
                <div
                  key={p.id}
                  className="glass-card"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderLeft: `4px solid ${p.similarity >= 80 ? 'var(--accent-rose)' : 'var(--accent-amber)'}`,
                    padding: '16px 20px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                    <div style={{
                      fontSize: '1.25rem',
                      fontWeight: 600,
                      fontFamily: 'var(--font-mono)',
                      color: p.similarity >= 80 ? 'var(--accent-rose)' : 'var(--accent-amber)',
                      minWidth: '65px'
                    }}>
                      {p.similarity}%
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.95rem', fontWeight: 600 }}>
                        <span style={{ color: 'var(--accent-cyan)' }}>{p.student1.name}</span>
                        <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
                        <span style={{ color: 'var(--accent-cyan)' }}>{p.student2.name}</span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Mức độ cảnh báo: <strong style={{ color: p.similarity >= 80 ? 'var(--accent-rose)' : 'var(--accent-amber)' }}>
                          {p.riskLevel === 'HIGH' ? 'RẤT CAO - Nghi vấn sao chép' : 'TRUNG BÌNH'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setInspectPair(p)}
                  >
                    <Eye size={14} /> So Sánh Code 2 Bên
                  </button>
                </div>
              ))}
            </div>
          ) : !isScanning && (
            <div className="glass-card" style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>
              <CheckCircle size={36} color="var(--accent-emerald)" style={{ marginBottom: '10px' }} />
              <div>Không phát hiện cặp bài nộp nào vượt ngưỡng tương đồng {threshold}%.</div>
              <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>Chọn bài tập và nhấn "Bắt Đầu Quét Đạo Văn" để kiểm tra.</div>
            </div>
          )}

          {/* Side-by-Side Code Inspection Modal */}
          {inspectPair && (
            <div className="modal-overlay" onClick={() => setInspectPair(null)}>
              <div
                className="glass-panel"
                style={{ width: '95%', maxWidth: '1200px', height: '88vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
                onClick={(e) => e.stopPropagation()}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                  <div>
                    <h3 style={{ fontSize: '1.2rem', margin: 0 }}>
                      Đối Chiếu Mã Nguồn: {inspectPair.student1.name} VS {inspectPair.student2.name}
                    </h3>
                    <div style={{ fontSize: '0.85rem', color: 'var(--accent-rose)', fontWeight: 600, marginTop: '2px' }}>
                      Độ tương đồng thuật toán & cấu trúc: {inspectPair.similarity}%
                    </div>
                  </div>

                  <button className="btn btn-outline btn-sm" onClick={() => setInspectPair(null)}>
                    <X size={16} />
                  </button>
                </div>

                <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', overflow: 'hidden' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                    <div style={{ background: 'var(--bg-surface-elevated)', padding: '8px 12px', borderRadius: 'var(--radius-sm) var(--radius-sm) 0 0', fontWeight: 600, fontSize: '0.85rem' }}>
                      Học sinh 1: {inspectPair.student1.name} (Nộp: {new Date(inspectPair.student1.submittedAt).toLocaleTimeString()})
                    </div>
                    <div style={{ flex: 1, background: 'var(--bg-code)', padding: '14px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '0 0 var(--radius-sm) var(--radius-sm)' }}>
                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
                        {inspectPair.student1.code}
                      </pre>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
                    <div style={{ background: 'var(--bg-surface-elevated)', padding: '8px 12px', borderRadius: 'var(--radius-sm) var(--radius-sm) 0 0', fontWeight: 600, fontSize: '0.85rem' }}>
                      Học sinh 2: {inspectPair.student2.name} (Nộp: {new Date(inspectPair.student2.submittedAt).toLocaleTimeString()})
                    </div>
                    <div style={{ flex: 1, background: 'var(--bg-code)', padding: '14px', overflowY: 'auto', border: '1px solid var(--border-subtle)', borderRadius: '0 0 var(--radius-sm) var(--radius-sm)' }}>
                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
                        {inspectPair.student2.code}
                      </pre>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 500,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            background: toast.type === 'success' ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
            border: `1px solid ${toast.type === 'success' ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
            color: toast.type === 'success' ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          {toast.type === 'success' ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
