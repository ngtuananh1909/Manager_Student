import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { Problem, Submission, Contest, ClassGroup, ContestReport } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { 
  BarChart3, 
  Download, 
  TrendingUp, 
  AlertTriangle, 
  CheckCircle, 
  PieChart, 
  Users, 
  Trophy, 
  Clock, 
  Layers, 
  Filter, 
  FileText, 
  FileCheck, 
  FileSpreadsheet, 
  Printer, 
  X, 
  Search, 
  ChevronRight,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  Code,
  Eye,
  Copy,
  Check
} from 'lucide-react';

export const StatisticsView: React.FC = () => {
  const { serverUrl } = useNetwork();

  // Navigation sub-tabs inside Statistics
  const [activeSubTab, setActiveSubTab] = useState<'overview' | 'submissions' | 'reports'>('overview');

  // Core Data
  const [problems, setProblems] = useState<Problem[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [contests, setContests] = useState<Contest[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [loading, setLoading] = useState(true);

  // Submission Filters
  const [selectedContestId, setSelectedContestId] = useState<string>('all');
  const [participationFilter, setParticipationFilter] = useState<'ALL' | 'REAL' | 'VIRTUAL'>('ALL');
  const [problemFilter, setProblemFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchStudent, setSearchStudent] = useState<string>('');

  // Xử lý chuyển đổi kỳ thi & tự động reset bộ lọc bài toán
  const handleSelectContest = (contestId: string) => {
    setSelectedContestId(contestId);
    setProblemFilter('all');
  };

  // Danh sách bài toán khả dụng theo kỳ thi đang chọn
  const availableProblems = useMemo(() => {
    if (selectedContestId === 'all') return problems;
    const contest = contests.find(c => c.id === selectedContestId);
    if (!contest || !contest.problemIds || contest.problemIds.length === 0) {
      const contestProblemCodes = new Set(
        submissions
          .filter(s => s.contestId === selectedContestId)
          .map(s => s.problemCode || s.problemId)
      );
      if (contestProblemCodes.size > 0) {
        return problems.filter(p => contestProblemCodes.has(p.id) || contestProblemCodes.has(p.code));
      }
      return problems;
    }
    return problems.filter(p => contest.problemIds.includes(p.id) || contest.problemIds.includes(p.code));
  }, [selectedContestId, contests, problems, submissions]);

  // Official Report Modal
  const [officialReportModal, setOfficialReportModal] = useState<ContestReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);

  // View Code Modal
  const [viewingSub, setViewingSub] = useState<Submission | null>(null);
  const [loadingCode, setLoadingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [modalTab, setModalTab] = useState<'code' | 'tests'>('code');

  const handleOpenCode = async (sub: Submission) => {
    setViewingSub(sub);
    setCopiedCode(false);
    setModalTab('code');
    if (!sub.code || !sub.details || sub.details.length === 0) {
      try {
        setLoadingCode(true);
        const res = await apiFetch(`${serverUrl}/api/submissions/${sub.id}`);
        if (res.ok) {
          const fullSub: Submission = await res.json();
          setViewingSub(fullSub);
        }
      } catch (err) {
        console.error('Lỗi tải mã nguồn:', err);
      } finally {
        setLoadingCode(false);
      }
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  useEffect(() => {
    fetchData();
  }, [serverUrl]);

  const fetchData = async () => {
    try {
      const [probRes, subRes, contestRes, classRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/problems`),
        apiFetch(`${serverUrl}/api/submissions`),
        apiFetch(`${serverUrl}/api/contests`),
        apiFetch(`${serverUrl}/api/classes`)
      ]);
      if (probRes.ok) setProblems(await probRes.json());
      if (subRes.ok) setSubmissions(await subRes.json());
      if (contestRes.ok) setContests(await contestRes.json());
      if (classRes.ok) setClasses(await classRes.json());
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = () => {
    window.open(`${serverUrl}/api/export/csv`, '_blank');
  };

  const handleOpenReport = async (contestId: string) => {
    setLoadingReport(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${contestId}/official-report`);
      if (res.ok) {
        const data = await res.json();
        setOfficialReportModal(data);
      } else {
        alert('Chưa thể xuất bảng điểm: Kỳ thi chưa có dữ liệu hợp lệ.');
      }
    } catch (e: any) {
      alert('Lỗi kết nối máy chủ: ' + e.message);
    } finally {
      setLoadingReport(false);
    }
  };

  // Map classId to name
  const classMap: Record<string, string> = {};
  classes.forEach(c => { classMap[c.id] = c.name; });

  // Map contestId to Contest
  const contestMap: Record<string, Contest> = {};
  contests.forEach(c => { contestMap[c.id] = c; });

  // Filter submissions
  const filteredSubmissions = submissions.filter(sub => {
    // Contest filter
    if (selectedContestId !== 'all') {
      if (sub.contestId !== selectedContestId) return false;
    }

    // Participation Type filter: REAL vs VIRTUAL
    const isVirtual = sub.isVirtual || sub.participationType === 'VIRTUAL';
    if (participationFilter === 'REAL' && isVirtual) return false;
    if (participationFilter === 'VIRTUAL' && !isVirtual) return false;

    // Problem filter
    if (problemFilter !== 'all') {
      if (sub.problemId !== problemFilter && sub.problemCode !== problemFilter) return false;
    }

    // Status filter
    if (statusFilter !== 'all') {
      if (sub.status !== statusFilter) return false;
    }

    // Student Search filter
    if (searchStudent.trim()) {
      const q = searchStudent.toLowerCase();
      const matchName = (sub.userName || '').toLowerCase().includes(q);
      const matchUser = (sub.userId || '').toLowerCase().includes(q);
      if (!matchName && !matchUser) return false;
    }

    return true;
  });

  // Compute metrics based on REAL submissions
  const realSubs = submissions.filter(s => !s.isVirtual && s.participationType !== 'VIRTUAL');
  const virtualSubs = submissions.filter(s => !!s.isVirtual || s.participationType === 'VIRTUAL');

  const totalSubs = submissions.length;
  const acSubs = realSubs.filter(s => s.status === 'AC').length;
  const waSubs = realSubs.filter(s => s.status === 'WA').length;
  const tleSubs = realSubs.filter(s => s.status === 'TLE').length;
  const acRate = realSubs.length > 0 ? Math.round((acSubs / realSubs.length) * 100) : 0;

  // Stats per problem
  const probStats = problems.map(prob => {
    const pSubs = realSubs.filter(s => s.problemId === prob.id || s.problemCode === prob.code);
    const pAC = pSubs.filter(s => s.status === 'AC').length;
    const pWA = pSubs.filter(s => s.status === 'WA').length;
    const pTLE = pSubs.filter(s => s.status === 'TLE').length;
    const rate = pSubs.length > 0 ? Math.round((pAC / pSubs.length) * 100) : 0;
    return {
      ...prob,
      total: pSubs.length,
      ac: pAC,
      wa: pWA,
      tle: pTLE,
      rate
    };
  });

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {/* 1. Header with title & sub-navigation tabs */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '22px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <BarChart3 size={26} style={{ color: 'var(--primary-light)' }} />
            <h2 style={{ fontSize: '1.45rem', margin: 0 }}>📊 Trung Tâm Thống Kê & Báo Cáo Kỳ Thi</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', marginTop: '4px' }}>
            Phân tích số liệu bài nộp theo từng kỳ thi, phân biệt rõ ràng <strong>Tham Gia Thật (REAL)</strong> và <strong>Tham Gia Ảo (VIRTUAL)</strong>, xuất báo cáo điểm chuẩn.
          </p>
        </div>

        {/* Sub-Tabs Button Group & Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button 
            type="button" 
            className="btn btn-outline btn-sm" 
            onClick={() => { setLoading(true); fetchData(); }}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            title="Làm mới dữ liệu thống kê từ máy chủ"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm Mới
          </button>

          <div style={{ display: 'flex', background: 'var(--bg-surface-elevated)', padding: '4px', borderRadius: '8px', border: '1px solid var(--border-medium)', gap: '4px' }}>
            <button
              type="button"
              className={`btn btn-sm ${activeSubTab === 'overview' ? 'btn-primary' : 'btn-outline'}`}
              style={{ fontSize: '0.82rem', padding: '6px 14px' }}
              onClick={() => setActiveSubTab('overview')}
            >
              <TrendingUp size={14} /> Tổng Quan
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeSubTab === 'submissions' ? 'btn-primary' : 'btn-outline'}`}
              style={{ fontSize: '0.82rem', padding: '6px 14px' }}
              onClick={() => setActiveSubTab('submissions')}
            >
              <Layers size={14} /> Submissions Các Kỳ Thi ({submissions.length})
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeSubTab === 'reports' ? 'btn-primary' : 'btn-outline'}`}
              style={{ fontSize: '0.82rem', padding: '6px 14px' }}
              onClick={() => setActiveSubTab('reports')}
            >
              <FileCheck size={14} /> Bảng Điểm Báo Cáo
            </button>
          </div>
        </div>
      </div>

      {/* 2. SUB-TAB 1: TỔNG QUAN (OVERVIEW) */}
      {activeSubTab === 'overview' && (
        <>
          {/* KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '28px' }}>
            <div className="glass-card">
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                BÀI NỘP CHÍNH THỨC (REAL)
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                {realSubs.length}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <ShieldCheck size={13} /> Dùng tính điểm kỳ thi
              </div>
            </div>

            <div className="glass-card">
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                BÀI NỘP ẢO / LUYỆN TẬP
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '4px' }}>
                {virtualSubs.length}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Không đưa vào bảng điểm
              </div>
            </div>

            <div className="glass-card">
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                TỶ LỆ ACCEPTED (AC)
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-emerald)', marginTop: '4px' }}>
                {acRate}%
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                {acSubs} lượt chấm đạt tối đa
              </div>
            </div>

            <div className="glass-card">
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                WRONG ANSWER (WA)
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-rose)', marginTop: '4px' }}>
                {waSubs}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Sai testcase chính thức
              </div>
            </div>

            <div className="glass-card">
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                TIME LIMIT (TLE)
              </div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--accent-amber)', marginTop: '4px' }}>
                {tleSubs}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                Vượt quá thời gian chạy
              </div>
            </div>
          </div>

          {/* Breakdown per Problem Table */}
          <div className="glass-panel" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', fontWeight: 700, fontSize: '0.95rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>TỶ LỆ HOÀN THÀNH THEO TỪNG BÀI TOÁN (CHÍNH THỨC)</span>
              <button 
                className="btn btn-secondary btn-sm"
                onClick={handleExportCSV}
                title="Tải bảng điểm tổng hợp định dạng CSV/Excel"
                style={{ fontSize: '0.76rem' }}
              >
                <Download size={13} /> Xuất Báo Cáo Tổng Hợp (CSV)
              </button>
            </div>

            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '12px 18px' }}>MÃ BÀI</th>
                  <th style={{ padding: '12px 18px' }}>TIÊU ĐỀ BÀI TOÁN</th>
                  <th style={{ padding: '12px 18px' }}>MỨC ĐỘ</th>
                  <th style={{ padding: '12px 18px', textAlign: 'center' }}>SỐ BÀI NỘP</th>
                  <th style={{ padding: '12px 18px', textAlign: 'center' }}>SỐ LƯỢT AC</th>
                  <th style={{ padding: '12px 18px', width: '220px' }}>TỶ LỆ AC (%)</th>
                </tr>
              </thead>
              <tbody>
                {probStats.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 18px', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                      {p.code}
                    </td>
                    <td style={{ padding: '12px 18px', fontWeight: 600 }}>{p.title}</td>
                    <td style={{ padding: '12px 18px' }}>
                      <span className={`badge ${
                        p.difficulty === 'Dễ' ? 'diff-tag-easy' : 
                        p.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'
                      }`}>
                        {p.difficulty}
                      </span>
                    </td>
                    <td style={{ padding: '12px 18px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                      {p.total}
                    </td>
                    <td style={{ padding: '12px 18px', textAlign: 'center', fontFamily: 'var(--font-mono)', color: 'var(--accent-emerald)', fontWeight: 700 }}>
                      {p.ac}
                    </td>
                    <td style={{ padding: '12px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ flex: 1, height: '8px', background: 'var(--bg-surface-elevated)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ 
                            height: '100%', 
                            width: `${p.rate}%`, 
                            background: p.rate >= 70 ? 'var(--accent-emerald)' : p.rate >= 40 ? 'var(--accent-amber)' : 'var(--accent-rose)' 
                          }} />
                        </div>
                        <span style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', fontWeight: 700, minWidth: '38px' }}>
                          {p.rate}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 3. SUB-TAB 2: SUBMISSIONS CÁC KỲ THI (LỌC THEO KỲ THI & LOẠI THAM GIA) */}
      {activeSubTab === 'submissions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* UNIFIED CONTEST & FILTER CONTROL PANEL */}
          <div className="glass-panel" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {/* ROW 1: SMART CONTEST SELECTOR & QUICK CONTEST CHIPS */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '12px' }}>
              {/* Left: Dropdown select contest + Title */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', flex: 1, minWidth: '280px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                  <Trophy size={18} color="var(--accent-amber)" /> KỲ THI:
                </div>
                
                {/* Main Contest Select Dropdown */}
                <div style={{ position: 'relative', minWidth: '240px', maxWidth: '380px', flex: 1 }}>
                  <select
                    className="input-field"
                    style={{
                      width: '100%',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      padding: '6px 12px',
                      height: '36px',
                      borderRadius: '8px',
                      background: 'var(--bg-surface-elevated)',
                      border: selectedContestId !== 'all' ? '1px solid var(--primary-light)' : '1px solid var(--border-subtle)',
                      color: selectedContestId !== 'all' ? 'var(--primary-light)' : 'var(--text-primary)',
                      cursor: 'pointer'
                    }}
                    value={selectedContestId}
                    onChange={(e) => handleSelectContest(e.target.value)}
                  >
                    <option value="all">🏆 Tất cả kỳ thi ({contests.length} kỳ thi • {submissions.length} bài nộp)</option>
                    {contests.map(c => {
                      const cSubs = submissions.filter(s => s.contestId === c.id);
                      return (
                        <option key={c.id} value={c.id}>
                          {c.title} ({cSubs.length} bài nộp)
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Quick Switch Chips (Pills) for fast 1-click access */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${selectedContestId === 'all' ? 'btn-primary' : 'btn-outline'}`}
                    style={{ fontSize: '0.76rem', height: '30px', padding: '0 10px', borderRadius: '15px' }}
                    onClick={() => handleSelectContest('all')}
                  >
                    Tất cả ({submissions.length})
                  </button>
                  {contests.slice(0, 4).map(c => {
                    const cSubs = submissions.filter(s => s.contestId === c.id);
                    const isSelected = selectedContestId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-outline'}`}
                        style={{
                          fontSize: '0.76rem',
                          height: '30px',
                          padding: '0 10px',
                          borderRadius: '15px',
                          maxWidth: '180px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                        title={c.title}
                        onClick={() => handleSelectContest(c.id)}
                      >
                        {c.title} ({cSubs.length})
                      </button>
                    );
                  })}
                  {contests.length > 4 && (
                    <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginLeft: '2px' }}>
                      +{contests.length - 4} kỳ thi khác
                    </span>
                  )}
                </div>
              </div>

              {/* Right: Selected Contest Quick Actions & Metrics */}
              {selectedContestId !== 'all' && contestMap[selectedContestId] && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.25)' }}>
                      {submissions.filter(s => s.contestId === selectedContestId).length} bài nộp
                    </span>
                    <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#34d399', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                      {new Set(submissions.filter(s => s.contestId === selectedContestId).map(s => s.userId)).size} thí sinh
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: '5px', height: '30px', padding: '0 10px' }}
                    onClick={() => handleOpenReport(selectedContestId)}
                    title="Xem bảng điểm chính thức và xuất biên bản phòng thi"
                  >
                    <FileSpreadsheet size={14} /> Bảng Điểm
                  </button>
                </div>
              )}
            </div>

            {/* ROW 2: INTEGRATED SUBMISSION FILTERS & SEARCH */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                {/* Filter: Loại tham gia */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                    LOẠI THAM GIA:
                  </label>
                  <select 
                    className="input-field" 
                    style={{ fontSize: '0.8rem', padding: '4px 8px', height: '32px', borderRadius: '6px' }}
                    value={participationFilter}
                    onChange={(e) => setParticipationFilter(e.target.value)}
                  >
                    <option value="ALL">Tất cả bài nộp</option>
                    <option value="REAL">✓ Thi thật (REAL)</option>
                    <option value="VIRTUAL">○ Thi thử / Ảo (VIRTUAL)</option>
                  </select>
                </div>

                {/* Filter: Bài toán (Lọc theo kỳ thi đã chọn) */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                    BÀI TOÁN {selectedContestId !== 'all' ? `(${availableProblems.length} bài trong đề)` : ''}:
                  </label>
                  <select 
                    className="input-field" 
                    style={{ fontSize: '0.8rem', padding: '4px 8px', height: '32px', maxWidth: '220px', borderRadius: '6px' }}
                    value={problemFilter}
                    onChange={(e) => setProblemFilter(e.target.value)}
                  >
                    <option value="all">Tất cả bài toán ({availableProblems.length})</option>
                    {availableProblems.map(p => (
                      <option key={p.id} value={p.id}>[{p.code}] {p.title}</option>
                    ))}
                  </select>
                </div>

                {/* Filter: Trạng thái */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                    KẾT QUẢ:
                  </label>
                  <select 
                    className="input-field" 
                    style={{ fontSize: '0.8rem', padding: '4px 8px', height: '32px', borderRadius: '6px' }}
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">Tất cả kết quả</option>
                    <option value="AC">🟢 AC (Đạt tối đa)</option>
                    <option value="WA">🔴 WA (Sai kết quả)</option>
                    <option value="TLE">🟡 TLE (Quá thời gian)</option>
                    <option value="MLE">🟣 MLE (Quá bộ nhớ)</option>
                    <option value="CE">⚪ CE (Lỗi biên dịch)</option>
                  </select>
                </div>

                {/* Filter: Tìm thí sinh */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                    TÌM THÍ SINH:
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input 
                      type="text" 
                      className="input-field"
                      style={{ fontSize: '0.8rem', padding: '4px 28px 4px 26px', height: '32px', width: '180px', borderRadius: '6px' }}
                      placeholder="Tên hoặc mã HS..."
                      value={searchStudent}
                      onChange={(e) => setSearchStudent(e.target.value)}
                    />
                    <Search size={13} style={{ position: 'absolute', left: '8px', top: '10px', color: 'var(--text-muted)' }} />
                    {searchStudent && (
                      <button
                        type="button"
                        onClick={() => setSearchStudent('')}
                        style={{ position: 'absolute', right: '6px', top: '7px', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '2px' }}
                        title="Xóa tìm kiếm"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Nút đặt lại bộ lọc nếu có bộ lọc nào đang bật */}
                {(selectedContestId !== 'all' || participationFilter !== 'ALL' || problemFilter !== 'all' || statusFilter !== 'all' || searchStudent) && (
                  <div style={{ alignSelf: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      style={{ fontSize: '0.75rem', height: '32px', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => {
                        setSelectedContestId('all');
                        setParticipationFilter('ALL');
                        setProblemFilter('all');
                        setStatusFilter('all');
                        setSearchStudent('');
                      }}
                      title="Đặt lại toàn bộ bộ lọc về mặc định"
                    >
                      <RefreshCw size={12} /> Đặt lại
                    </button>
                  </div>
                )}
              </div>

              {/* Counter status */}
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>Hiển thị:</span>
                <strong style={{ color: 'var(--primary-light)', fontSize: '0.88rem' }}>{filteredSubmissions.length}</strong>
                <span>/ {submissions.length} bài nộp</span>
              </div>
            </div>
          </div>

          {/* Submissions Table */}
          <div className="glass-panel" style={{ overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '12px 14px' }}>THỜI GIAN</th>
                  <th style={{ padding: '12px 14px' }}>HỌ VÀ TÊN</th>
                  <th style={{ padding: '12px 14px' }}>KỲ THI</th>
                  <th style={{ padding: '12px 14px' }}>BÀI TOÁN</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>NGÔN NGỮ</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>KẾT QUẢ</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>ĐIỂM</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>LOẠI THI</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center' }}>THAO TÁC</th>
                </tr>
              </thead>
              <tbody>
                {filteredSubmissions.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Không tìm thấy bài nộp nào phù hợp với bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredSubmissions.map(sub => {
                    const isVirt = !!sub.isVirtual || sub.participationType === 'VIRTUAL';
                    const cTitle = sub.contestId && contestMap[sub.contestId] ? contestMap[sub.contestId].title : 'Tự do';
                    return (
                      <tr key={sub.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                        <td style={{ padding: '10px 14px', fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                          {new Date(sub.submittedAt).toLocaleTimeString('vi-VN')} {new Date(sub.submittedAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>
                          {sub.userName}
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>@{sub.userId}</span>
                        </td>
                        <td style={{ padding: '10px 14px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                          {cTitle}
                        </td>
                        <td style={{ padding: '10px 14px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                            [{sub.problemCode}]
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                          C++11
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          <span className={`badge ${
                            sub.status === 'AC' ? 'diff-tag-easy' : 
                            sub.status === 'WA' ? 'diff-tag-hard' : 'diff-tag-medium'
                          }`} style={{ fontWeight: 800 }}>
                            {sub.status}
                          </span>
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center', fontWeight: 800, color: sub.score > 0 ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                          {sub.score}đ
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          {isVirt ? (
                            <span className="badge" style={{ background: 'rgba(56, 189, 248, 0.15)', color: '#38bdf8', fontSize: '0.72rem', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
                              ○ Thi ảo
                            </span>
                          ) : (
                            <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.72rem', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                              ✓ Thật
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 14px', textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleOpenCode(sub)}
                            style={{ 
                              padding: '4px 10px', 
                              fontSize: '0.76rem', 
                              display: 'inline-flex', 
                              alignItems: 'center', 
                              gap: '5px',
                              borderRadius: '6px',
                              color: 'var(--primary-light)',
                              borderColor: 'var(--border-subtle)',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                            title="Xem chi tiết mã nguồn bài nộp"
                          >
                            <Code size={13} /> Xem code
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. SUB-TAB 3: BẢNG ĐIỂM BÁO CÁO CÁC KỲ THI */}
      {activeSubTab === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="glass-panel" style={{ padding: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <FileCheck size={20} color="var(--accent-emerald)" />
              <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Danh Sách Bảng Điểm Kỳ Thi Để Xuất Báo Cáo</h3>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              Theo quy định, bảng điểm báo cáo chỉ tổng hợp thí sinh <strong>Tham gia chính thức (REAL)</strong>, gồm đúng 4 cột: <strong>STT | HỌ VÀ TÊN | LỚP | ĐIỂM</strong> để nộp phòng đào tạo hoặc in bảng điểm lưu trữ.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
            {contests.map(c => {
              const cSubs = submissions.filter(s => s.contestId === c.id);
              const realCSubs = cSubs.filter(s => !s.isVirtual && s.participationType !== 'VIRTUAL');
              return (
                <div key={c.id} className="glass-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span className={`badge ${c.status === 'running' ? 'diff-tag-easy' : c.status === 'upcoming' ? 'diff-tag-medium' : ''}`}>
                        {c.status === 'running' ? 'Đang diễn ra' : c.status === 'upcoming' ? 'Sắp mở' : 'Đã kết thúc'}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {c.durationMinutes} phút
                      </span>
                    </div>

                    <h4 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '6px' }}>
                      {c.title}
                    </h4>

                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '14px' }}>
                      • Số bài thi: <strong>{c.problemIds?.length || 0} bài</strong><br />
                      • Bài nộp chính thức: <strong>{realCSubs.length} bài</strong><br />
                      • Tổng điểm kỳ thi: <strong>{c.totalScore || 100} điểm</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 700 }}
                      onClick={() => handleOpenReport(c.id)}
                    >
                      <FileCheck size={14} /> Tạo Bảng Điểm
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadAuthenticatedFile(`${serverUrl}/api/contests/${c.id}/export-official-csv`, `Bang_Diem_${c.title}.csv`).catch(error => alert(error.message))}
                      className="btn btn-outline btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      title="Xuất trực tiếp file Excel"
                    >
                      <FileSpreadsheet size={14} color="var(--accent-emerald)" /> Excel
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. MODAL: XEM & IN BẢNG ĐIỂM CHÍNH THỨC */}
      {officialReportModal && (
        <div className="modal-overlay" onClick={() => setOfficialReportModal(null)}>
          <div 
            className="glass-panel" 
            style={{ width: '100%', maxWidth: '820px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: '26px' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header with Print & Export actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', borderBottom: '1px solid var(--border-medium)', paddingBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileCheck size={22} style={{ color: 'var(--accent-emerald)' }} />
                  <h3 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 800 }}>
                    BẢNG ĐIỂM BÁO CÁO KỲ THI
                  </h3>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Kỳ thi: <strong>{officialReportModal.contestTitle}</strong> • Chỉ tính thí sinh <strong>Tham gia chính thức (REAL)</strong>, loại bỏ bài thi ảo
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(`${serverUrl}/api/contests/${officialReportModal.contestId}/export-official-csv`, `Bang_Diem_${officialReportModal.contestTitle}.csv`).catch(error => alert(error.message))}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                  title="Xuất bảng điểm ra file Excel / CSV"
                >
                  <FileSpreadsheet size={14} color="var(--accent-emerald)" /> Xuất Excel
                </button>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const printWindow = window.open('', '_blank');
                    if (!printWindow) {
                      alert('Vui lòng cho phép mở cửa sổ popup để in bảng điểm!');
                      return;
                    }
                    printWindow.document.write(`
                      <!DOCTYPE html>
                      <html>
                      <head>
                        <title>Bảng Điểm - ${officialReportModal.contestTitle}</title>
                        <meta charset="utf-8" />
                        <style>
                          body { font-family: 'Times New Roman', Times, serif; padding: 40px; color: #000; }
                          .header { text-align: center; margin-bottom: 24px; }
                          .header h3 { margin: 0 0 4px 0; text-transform: uppercase; font-size: 14pt; }
                          .header h2 { margin: 0 0 6px 0; text-transform: uppercase; font-size: 18pt; font-weight: bold; }
                          .header p { margin: 0; font-size: 11pt; font-style: italic; }
                          table { width: 100%; border-collapse: collapse; margin-top: 18px; }
                          th, td { border: 1px solid #000; padding: 8px 10px; font-size: 12pt; text-align: left; }
                          th { background: #f2f2f2; text-align: center; font-weight: bold; }
                          .center { text-align: center; }
                          .footer { margin-top: 50px; display: flex; justify-content: flex-end; }
                          .footer-sign { text-align: center; font-size: 12pt; }
                        </style>
                      </head>
                      <body>
                        <div class="header">
                          <h3>TRƯỜNG TH-THCS-THPT TRÍ ĐỨC</h3>
                          <h2>BẢNG ĐIỂM KỲ THI</h2>
                          <h3>${officialReportModal.contestTitle}</h3>
                          <p>Thời gian: ${new Date().toLocaleDateString('vi-VN')} | Tổng số thí sinh: ${officialReportModal.rows?.length || 0}</p>
                        </div>
                        <table>
                          <thead>
                            <tr>
                              <th style="width: 6%;">STT</th>
                              <th style="width: 28%;">HỌ VÀ TÊN</th>
                              <th style="width: 14%;">LỚP</th>
                              ${(officialReportModal.problems || []).map((p: any) => `
                                <th style="text-align: center;">${p.code || p.title}<br/><span style="font-size: 8.5pt; font-weight: normal;">(${p.points || 100}đ)</span></th>
                              `).join('')}
                              <th style="width: 14%; text-align: center;">TỔNG ĐIỂM</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${(officialReportModal.rows || []).map((r: any) => `
                              <tr>
                                <td class="center">${r.stt}</td>
                                <td><strong>${r.fullName}</strong></td>
                                <td class="center">${r.className}</td>
                                ${(officialReportModal.problems || []).map((p: any) => `
                                  <td class="center">${r.problemScores?.[p.id] !== undefined ? r.problemScores[p.id] : 0}</td>
                                `).join('')}
                                <td class="center" style="font-weight: bold; color: #047857;">${r.score}</td>
                              </tr>
                            `).join('')}
                          </tbody>
                        </table>
                        <div class="footer">
                          <div class="footer-sign">
                            <p style="font-style: italic; margin-bottom: 40px;">Ngày ...... tháng ...... năm 20...</p>
                            <p><strong>NGƯỜI LẬP BẢNG</strong></p>
                            <p style="margin-top: 50px;">(Ký và ghi rõ họ tên)</p>
                          </div>
                        </div>
                        <script>
                          window.onload = function() { window.print(); }
                        </script>
                      </body>
                      </html>
                    `);
                    printWindow.document.close();
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                  title="In trực tiếp hoặc Lưu dưới dạng PDF"
                >
                  <Printer size={14} /> In / Xuất PDF
                </button>

                <button className="btn btn-outline btn-sm" onClick={() => setOfficialReportModal(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Document sheet view */}
            <div style={{ flex: 1, overflowY: 'auto', background: '#ffffff', color: '#0f172a', padding: '28px 32px', borderRadius: '4px', border: '1px solid #cbd5e1', boxShadow: '0 4px 16px rgba(0,0,0,0.06)' }}>
              <div style={{ textAlign: 'center', marginBottom: '22px' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.05em', color: '#475569', textTransform: 'uppercase' }}>
                  TRƯỜNG TH-THCS-THPT TRÍ ĐỨC
                </div>
                <h2 style={{ fontSize: '1.45rem', fontWeight: 800, margin: '6px 0', color: '#0f172a', textTransform: 'uppercase' }}>
                  BẢNG ĐIỂM KỲ THI
                </h2>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1d4ed8' }}>
                  {officialReportModal.contestTitle}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '4px', fontStyle: 'italic' }}>
                  Thời gian: {new Date().toLocaleDateString('vi-VN')} • Xếp loại điểm chính thức
                </div>
              </div>

              {(!officialReportModal.rows || officialReportModal.rows.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '0.9rem' }}>
                  Chưa có thí sinh chính thức nào tham gia hoặc nộp bài trong kỳ thi này.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', color: '#1e293b' }}>
                        <th style={{ padding: '10px 10px', width: '6%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>STT</th>
                        <th style={{ padding: '10px 12px', minWidth: '160px', border: '1px solid #cbd5e1', fontWeight: 700 }}>HỌ VÀ TÊN</th>
                        <th style={{ padding: '10px 10px', width: '12%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700 }}>LỚP</th>
                        {(officialReportModal.problems || []).map((p: any) => (
                          <th key={p.id} style={{ padding: '10px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700, fontSize: '0.82rem' }}>
                            <div>{p.code || p.title}</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 400 }}>({p.points || 100}đ)</div>
                          </th>
                        ))}
                        <th style={{ padding: '10px 12px', width: '12%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 700, color: '#047857' }}>TỔNG ĐIỂM</th>
                      </tr>
                    </thead>
                    <tbody>
                      {officialReportModal.rows.map((row: any) => (
                        <tr key={row.stt} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: '9px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600, color: '#475569' }}>
                            {row.stt}
                          </td>
                          <td style={{ padding: '9px 12px', border: '1px solid #cbd5e1', fontWeight: 700, color: '#0f172a' }}>
                            {row.fullName}
                          </td>
                          <td style={{ padding: '9px 10px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#334155' }}>
                            {row.className}
                          </td>
                          {(officialReportModal.problems || []).map((p: any) => (
                            <td key={p.id} style={{ padding: '9px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#1e293b', fontWeight: 600 }}>
                              {row.problemScores?.[p.id] !== undefined ? row.problemScores[p.id] : 0}
                            </td>
                          ))}
                          <td style={{ padding: '9px 12px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 800, color: '#059669', fontSize: '1rem' }}>
                            {row.score}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div style={{ marginTop: '36px', display: 'flex', justifyContent: 'flex-end' }}>
                    <div style={{ textAlign: 'center', fontSize: '0.88rem', color: '#334155', minWidth: '220px' }}>
                      <div style={{ fontStyle: 'italic', marginBottom: '40px', color: '#64748b' }}>
                        Ngày ...... tháng ...... năm 20...
                      </div>
                      <div style={{ fontWeight: 700, textTransform: 'uppercase' }}>
                        Người lập bảng
                      </div>
                      <div style={{ marginTop: '50px', fontSize: '0.8rem', color: '#94a3b8' }}>
                        (Ký và ghi rõ họ tên)
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL XEM CHI TIẾT MÃ NGUỒN VÀ KẾT QUẢ TESTCASE */}
      {viewingSub && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => setViewingSub(null)}
        >
          <div 
            className="glass-panel"
            style={{
              width: '100%',
              maxWidth: '920px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '14px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-card, #1e293b)',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              overflow: 'hidden'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'rgba(255, 255, 255, 0.02)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: 'rgba(56, 189, 248, 0.1)',
                  color: 'var(--accent-cyan)'
                }}>
                  <Code size={20} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '1.05rem', color: 'var(--text-main)' }}>
                      Bài nộp của {viewingSub.userFullName || viewingSub.userName}
                    </span>
                    <span style={{ 
                      fontFamily: 'var(--font-mono)', 
                      fontSize: '0.8rem', 
                      padding: '2px 8px', 
                      borderRadius: '4px',
                      background: 'rgba(255, 255, 255, 0.06)',
                      color: 'var(--text-muted)'
                    }}>
                      @{viewingSub.userId}
                    </span>
                    <span style={{
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      background: 'rgba(56, 189, 248, 0.12)',
                      color: 'var(--accent-cyan)'
                    }}>
                      [{viewingSub.problemCode || viewingSub.problemId}]
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px', display: 'flex', gap: '12px' }}>
                    <span>Kỳ thi: {viewingSub.contestId && contestMap[viewingSub.contestId] ? contestMap[viewingSub.contestId].title : (viewingSub.contestTitle || 'Tự do')}</span>
                    <span>•</span>
                    <span>Nộp lúc: {viewingSub.submittedAt ? new Date(viewingSub.submittedAt).toLocaleString('vi-VN') : ''}</span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <VerdictBadge status={viewingSub.status} size="md" />
                <span style={{ 
                  fontWeight: 800, 
                  fontSize: '1rem', 
                  color: viewingSub.score === 100 ? 'var(--accent-emerald)' : 'var(--accent-amber)' 
                }}>
                  {viewingSub.score}đ
                </span>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setViewingSub(null)}
                  style={{
                    padding: '6px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-muted)',
                    cursor: 'pointer'
                  }}
                  title="Đóng"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Sub-Header Tabs & Actions */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '10px 20px',
              borderBottom: '1px solid var(--border-subtle)',
              background: 'rgba(0, 0, 0, 0.15)'
            }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModalTab('code')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: modalTab === 'code' ? 'var(--primary)' : 'transparent',
                    color: modalTab === 'code' ? '#fff' : 'var(--text-muted)'
                  }}
                >
                  <Code size={14} /> Mã nguồn C++
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('tests')}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: modalTab === 'tests' ? 'var(--primary)' : 'transparent',
                    color: modalTab === 'tests' ? '#fff' : 'var(--text-muted)'
                  }}
                >
                  <Layers size={14} /> Chi tiết Testcases ({viewingSub.details?.length || 0})
                </button>
              </div>

              {modalTab === 'code' && viewingSub.code && (
                <button
                  type="button"
                  onClick={() => handleCopyCode(viewingSub.code)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid var(--border-subtle)',
                    background: 'rgba(255, 255, 255, 0.05)',
                    color: copiedCode ? 'var(--accent-emerald)' : 'var(--text-main)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                  {copiedCode ? 'Đã sao chép' : 'Sao chép code'}
                </button>
              )}
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {loadingCode ? (
                <div style={{ padding: '60px 20px', textAlign: 'center', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                  <RefreshCw size={24} className="spin" style={{ color: 'var(--primary-light)' }} />
                  <span>Đang tải mã nguồn và kết quả chi tiết từ máy chủ...</span>
                </div>
              ) : modalTab === 'code' ? (
                <>
                  {viewingSub.compileError && (
                    <div style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: '8px',
                      padding: '12px 16px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#f87171', fontWeight: 700, fontSize: '0.85rem', marginBottom: '6px' }}>
                        <AlertTriangle size={15} /> Thông báo lỗi biên dịch (Compile Error)
                      </div>
                      <pre style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.8rem',
                        color: '#fca5a5',
                        margin: 0,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all',
                        maxHeight: '160px',
                        overflowY: 'auto'
                      }}>
                        {viewingSub.compileError}
                      </pre>
                    </div>
                  )}

                  <div style={{ position: 'relative', flex: 1 }}>
                    <pre style={{
                      margin: 0,
                      padding: '16px',
                      background: 'var(--bg-code, #0b1120)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '8px',
                      color: '#e2e8f0',
                      fontFamily: 'Consolas, "Fira Code", monospace',
                      fontSize: '0.85rem',
                      lineHeight: '1.6',
                      overflowX: 'auto',
                      maxHeight: '52vh'
                    }}>
                      <code>{viewingSub.code || '// Không có mã nguồn được lưu cho bài nộp này'}</code>
                    </pre>
                  </div>
                </>
              ) : (
                /* Tab: Testcases Details */
                <div>
                  {(!viewingSub.details || viewingSub.details.length === 0) ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      Không có dữ liệu chi tiết từng testcase cho bài nộp này.
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                            <th style={{ padding: '8px 12px', width: '8%', textAlign: 'center' }}>Test #</th>
                            <th style={{ padding: '8px 12px', width: '22%' }}>Kết quả</th>
                            <th style={{ padding: '8px 12px', width: '18%', textAlign: 'center' }}>Thời gian</th>
                            <th style={{ padding: '8px 12px', width: '18%', textAlign: 'center' }}>Bộ nhớ</th>
                            <th style={{ padding: '8px 12px', width: '14%', textAlign: 'center' }}>Điểm</th>
                            <th style={{ padding: '8px 12px' }}>Thông điệp</th>
                          </tr>
                        </thead>
                        <tbody>
                          {viewingSub.details.map((tc, idx) => (
                            <tr key={idx} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                              <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                                #{tc.testIndex !== undefined ? tc.testIndex : idx + 1}
                              </td>
                              <td style={{ padding: '8px 12px' }}>
                                <VerdictBadge status={tc.status} size="sm" />
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {tc.time !== undefined ? `${tc.time} ms` : '-'}
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {tc.memory !== undefined ? `${tc.memory} KB` : '-'}
                              </td>
                              <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 700, color: tc.scoreEarned ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                                {tc.scoreEarned !== undefined ? `+${tc.scoreEarned}` : (tc.status === 'AC' ? 'Đạt' : '0')}
                              </td>
                              <td style={{ padding: '8px 12px', fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                {tc.message || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '12px 20px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'flex-end',
              background: 'rgba(0, 0, 0, 0.15)'
            }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setViewingSub(null)}
                style={{ padding: '6px 18px', fontSize: '0.84rem' }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
