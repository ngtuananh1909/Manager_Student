import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { apiFetch } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import { Submission } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { DiffViewer } from '../../components/DiffViewer';

gsap.registerPlugin(useGSAP);
import {
  Code,
  X,
  Check,
  Copy,
  GitCompare,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  AlertCircle,
  Sparkles,
  Search,
  Lightbulb,
  Lock,
  Unlock,
  CheckCircle2,
  Eye,
  RefreshCw,
} from 'lucide-react';

interface SolutionModalData {
  isOpen: boolean;
  loading: boolean;
  problemCode: string;
  problemTitle: string;
  solution?: string;
  error?: string;
}

interface PaginatedSubmissionsResponse {
  items: Submission[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

function buildPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);
  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) pages.push(p);
  if (right < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

export const SubmissionsHistory: React.FC = () => {
  const { serverUrl, socket } = useNetwork();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSub, setSelectedSub] = useState<Submission | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [modalTab, setModalTab] = useState<'tests' | 'code'>('tests');
  const [expandedWAIndices, setExpandedWAIndices] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState(false);
  const [copiedSolution, setCopiedSolution] = useState(false);

  // Server-Side Pagination, Debounced Search & Verdict Filter
  const [searchCode, setSearchCode] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(30);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [error, setError] = useState<string | null>(null);

  const fetchSeqRef = useRef<number>(0);
  const selectedSubIdRef = useRef<string | null>(null);
  const hydratedCacheRef = useRef<Map<string, Submission>>(new Map());
  const socketRefreshTimerRef = useRef<number | null>(null);
  const detailModalScopeRef = useRef<HTMLDivElement | null>(null);
  const [freshAcIds, setFreshAcIds] = useState<Set<string>>(() => new Set());

  // Solution Modal State
  const [solutionModal, setSolutionModal] = useState<SolutionModalData>({
    isOpen: false,
    loading: false,
    problemCode: '',
    problemTitle: '',
  });

  // 300ms debounced search resets cleanly to page 1
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchCode.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchCode]);

  const fetchSubmissions = useCallback(
    async (
      opts: {
        targetPage?: number;
        targetLimit?: number;
        targetStatus?: string;
        targetSearch?: string;
        forceRefresh?: boolean;
        silent?: boolean;
      } = {}
    ) => {
      const targetPage = opts.targetPage ?? page;
      const targetLimit = opts.targetLimit ?? pageSize;
      const targetStatus = opts.targetStatus ?? statusFilter;
      const targetSearch = opts.targetSearch ?? debouncedSearch;
      const forceRefresh = opts.forceRefresh ?? false;
      const silent = opts.silent ?? false;

      const reqSeq = ++fetchSeqRef.current;
      if (!silent) setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(targetLimit),
        });
        if (targetStatus && targetStatus !== 'ALL') {
          params.set('status', targetStatus);
        }
        if (targetSearch) {
          params.set('search', targetSearch);
        }

        const url = `${serverUrl}/api/submissions?${params.toString()}`;
        const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
        const res = await apiFetch(url, reqInit);
        if (reqSeq !== fetchSeqRef.current) return;
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data: PaginatedSubmissionsResponse | Submission[] = await res.json();
        if (reqSeq !== fetchSeqRef.current) return;

        if (Array.isArray(data)) {
          // Graceful backward-compatible fallback when talking to an older server returning Submission[]
          const q = targetSearch.toLowerCase();
          const filtered = data.filter((s) => {
            const matchSearch =
              !q ||
              (s.problemCode || '').toLowerCase().includes(q) ||
              Boolean(s.contestTitle && s.contestTitle.toLowerCase().includes(q));
            const matchStatus = targetStatus === 'ALL' || s.status === targetStatus;
            return matchSearch && matchStatus;
          });
          const calcTotal = filtered.length;
          const calcPages = Math.max(1, Math.ceil(calcTotal / targetLimit));
          const safePage = Math.min(targetPage, calcPages);
          const start = (safePage - 1) * targetLimit;
          setSubmissions(filtered.slice(start, start + targetLimit));
          setTotalCount(calcTotal);
          setTotalPages(calcPages);
          if (safePage !== targetPage) setPage(safePage);
        } else if (data && Array.isArray(data.items)) {
          const calcTotal = typeof data.total === 'number' ? data.total : data.items.length;
          const calcPages = Math.max(
            1,
            typeof data.totalPages === 'number' ? data.totalPages : Math.ceil(calcTotal / targetLimit)
          );
          setSubmissions(data.items);
          setTotalCount(calcTotal);
          setTotalPages(calcPages);
          if (typeof data.page === 'number' && data.page >= 1 && data.page !== targetPage) {
            setPage(data.page);
          }
        }
      } catch (e) {
        console.error('Failed to load submission history:', e);
        if (reqSeq === fetchSeqRef.current) {
          setError('Không thể tải lịch sử bài nộp từ máy chủ. Vui lòng kiểm tra kết nối mạng.');
        }
      } finally {
        if (!silent && reqSeq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [serverUrl, page, pageSize, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    void fetchSubmissions();
  }, [fetchSubmissions]);

  useCacheRevalidate(
    '/api/submissions',
    () => {
      void fetchSubmissions({ forceRefresh: false, silent: true });
    },
    '/submissions'
  );

  // Realtime Socket.IO refresh when new submissions arrive or finish judging
  useEffect(() => {
    if (!socket) return;
    const scheduleRefresh = (payload?: any) => {
      const subId = payload?.id || payload?.submissionId;
      if (subId) {
        const key = String(subId);
        hydratedCacheRef.current.delete(key);
        if (payload?.status === 'AC') {
          setFreshAcIds((prev) => {
            const next = new Set(prev);
            next.add(key);
            return next;
          });
          window.setTimeout(() => {
            setFreshAcIds((prev) => {
              if (!prev.has(key)) return prev;
              const next = new Set(prev);
              next.delete(key);
              return next;
            });
          }, 8000);
        }
      }
      if (socketRefreshTimerRef.current) {
        window.clearTimeout(socketRefreshTimerRef.current);
      }
      socketRefreshTimerRef.current = window.setTimeout(() => {
        socketRefreshTimerRef.current = null;
        void fetchSubmissions({ forceRefresh: true, silent: true });
      }, 260);
    };

    socket.on('submission:new', scheduleRefresh);
    socket.on('submission:finished', scheduleRefresh);

    return () => {
      socket.off('submission:new', scheduleRefresh);
      socket.off('submission:finished', scheduleRefresh);
      if (socketRefreshTimerRef.current) {
        window.clearTimeout(socketRefreshTimerRef.current);
        socketRefreshTimerRef.current = null;
      }
    };
  }, [socket, fetchSubmissions]);

  // ESC closes open solution modal cleanly
  useEffect(() => {
    if (!solutionModal.isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSolutionModal((prev) => ({ ...prev, isOpen: false }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [solutionModal.isOpen]);

  // ESC closes open detail modal cleanly
  useEffect(() => {
    if (!selectedSub) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        selectedSubIdRef.current = null;
        setSelectedSub(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedSub]);

  // GSAP crisp 0.98 -> 1 modal entrance (transform + autoAlpha only, honors reduced-motion & 3D off)
  useGSAP(
    () => {
      if (!selectedSub || !detailModalScopeRef.current) return;
      const is3dOff =
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true' ||
        isReducedMotionActive();
      if (is3dOff) return;
      gsap.fromTo(
        '.sub-detail-modal-card',
        { autoAlpha: 0, scale: 0.98, y: 10 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity,visibility' }
      );
    },
    { scope: detailModalScopeRef, dependencies: [selectedSub?.id], revertOnUpdate: true }
  );

  const copyCode = (code: string) => {
    if (!code) return;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const copySolutionCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedSolution(true);
    setTimeout(() => setCopiedSolution(false), 2000);
  };

  const applyFirstWAExpand = (sub: Submission) => {
    if (sub.details && sub.details.length > 0) {
      const firstWA = sub.details.findIndex((d) => d.status === 'WA');
      setExpandedWAIndices(new Set(firstWA !== -1 ? [firstWA] : []));
    } else {
      setExpandedWAIndices(new Set());
    }
  };

  const hydrateSubmissionDetail = useCallback(
    async (sub: Submission, forceReload = false) => {
      const cached = !forceReload ? hydratedCacheRef.current.get(sub.id) : undefined;
      if (cached) {
        setSelectedSub(cached);
        applyFirstWAExpand(cached);
        setLoadingDetail(false);
        setDetailError('');
        return;
      }

      const alreadyHydrated =
        !forceReload &&
        typeof sub.code === 'string' &&
        sub.code.length > 0 &&
        Array.isArray(sub.details);
      if (alreadyHydrated) {
        hydratedCacheRef.current.set(sub.id, sub);
        setSelectedSub(sub);
        applyFirstWAExpand(sub);
        setLoadingDetail(false);
        setDetailError('');
        return;
      }

      setLoadingDetail(true);
      setDetailError('');
      try {
        const res = await apiFetch(`${serverUrl}/api/submissions/${encodeURIComponent(sub.id)}`, {
          headers: { 'X-Bypass-Cache': '1' },
        });
        if (!res.ok) {
          throw new Error(`Không thể tải chi tiết bài nộp (HTTP ${res.status})`);
        }
        const fullData: Submission = await res.json();
        const merged: Submission = { ...sub, ...fullData };
        hydratedCacheRef.current.set(sub.id, merged);
        if (selectedSubIdRef.current === sub.id) {
          setSelectedSub(merged);
          applyFirstWAExpand(merged);
        }
      } catch (err: any) {
        if (selectedSubIdRef.current === sub.id) {
          setDetailError(err?.message || 'Không thể tải mã nguồn & chi tiết test từ máy chủ.');
        }
      } finally {
        if (selectedSubIdRef.current === sub.id) {
          setLoadingDetail(false);
        }
      }
    },
    [serverUrl]
  );

  const handleOpenSubmission = (sub: Submission) => {
    selectedSubIdRef.current = sub.id;
    setSelectedSub(sub);
    setModalTab('tests');
    setDetailError('');
    applyFirstWAExpand(sub);
    void hydrateSubmissionDetail(sub, false);
  };

  const handleCloseSubmissionModal = () => {
    selectedSubIdRef.current = null;
    setSelectedSub(null);
    setLoadingDetail(false);
    setDetailError('');
  };

  // Open Solution / Editorial
  const handleOpenSolution = async (sub: Submission) => {
    setSolutionModal({
      isOpen: true,
      loading: true,
      problemCode: sub.problemCode,
      problemTitle: `Bài ${sub.problemCode}`,
    });

    try {
      const targetId = sub.problemId || sub.problemCode;
      const res = await apiFetch(`${serverUrl}/api/problems/${targetId}/solution`);
      const data = await res.json();

      if (res.ok && data.allowed) {
        setSolutionModal({
          isOpen: true,
          loading: false,
          problemCode: data.problemCode || sub.problemCode,
          problemTitle: data.problemTitle || sub.problemCode,
          solution: data.solution || 'Bài này chưa được giáo viên cập nhật nội dung lời giải chi tiết.',
        });
      } else {
        setSolutionModal({
          isOpen: true,
          loading: false,
          problemCode: sub.problemCode,
          problemTitle: sub.problemCode,
          error: data.error || 'Bạn cần đạt AC (100 điểm) để mở khóa lời giải thuật toán cho bài này.',
        });
      }
    } catch {
      setSolutionModal({
        isOpen: true,
        loading: false,
        problemCode: sub.problemCode,
        problemTitle: sub.problemCode,
        error: 'Không thể kết nối đến máy chủ để lấy lời giải.',
      });
    }
  };

  // KPI Analytics (true totalCount from SQLite + page-level AC/avg/best indicators)
  const stats = useMemo(() => {
    const pageTotal = submissions.length;
    if (pageTotal === 0) {
      return { total: totalCount, acCount: 0, acRate: 0, avgScore: 0, bestTime: 0 };
    }
    const acCount = submissions.filter((s) => s.status === 'AC').length;
    const acRate = Math.round((acCount / pageTotal) * 100);
    const avgScore = Math.round(submissions.reduce((acc, s) => acc + (s.score || 0), 0) / pageTotal);
    const validTimes = submissions.map((s) => s.executionTime || 0).filter((t) => t > 0);
    const bestTime = validTimes.length > 0 ? Math.min(...validTimes) : 0;
    return { total: Math.max(totalCount, pageTotal), acCount, acRate, avgScore, bestTime };
  }, [submissions, totalCount]);

  const startIdx = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = totalCount === 0 ? 0 : Math.min(totalCount, (page - 1) * pageSize + submissions.length);
  const pageNumbers = useMemo(() => buildPageNumbers(page, totalPages), [page, totalPages]);
  const hasActiveFilter = statusFilter !== 'ALL' || Boolean(debouncedSearch);

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {/* Header Banner */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Sparkles size={22} color="var(--accent-cyan)" /> Lịch Sử Nộp Bài & Lời Giải Thuật Toán
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '4px 0 0 0' }}>
            Lưu trữ trọn vẹn toàn bộ lịch sử nộp bài, tra cứu tức thì theo phân trang SQLite và mở xem mã nguồn / diff bất kỳ lúc nào.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => void fetchSubmissions({ forceRefresh: true, silent: false })}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
        </button>
      </div>

      {/* KPI Cards Overview */}
      {(totalCount > 0 || submissions.length > 0) && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '22px' }}>
          <div className="glass-card" style={{ padding: '16px 20px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', borderLeft: '4px solid var(--ccj-secondary, var(--accent-cyan))' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontWeight: 600, textTransform: 'none' }}>
              Tổng lượt nộp {hasActiveFilter ? '(theo bộ lọc)' : ''}
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--ccj-on-surface, var(--text-main))', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {stats.total.toLocaleString('vi-VN')}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Lưu trữ trọn vẹn trong SQLite
            </div>
          </div>

          <div className="glass-card" style={{ padding: '16px 20px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', borderLeft: '4px solid var(--ccj-success, var(--accent-emerald))' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontWeight: 600, textTransform: 'none' }}>
              Accepted (Trang này)
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--ccj-success, var(--accent-emerald))', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {stats.acCount} <span style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-muted)' }}>({stats.acRate}%)</span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Tỉ lệ vượt qua toàn bộ test
            </div>
          </div>

          <div className="glass-card" style={{ padding: '16px 20px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', borderLeft: '4px solid var(--ccj-warning, var(--accent-amber))' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontWeight: 600, textTransform: 'none' }}>
              Điểm trung bình
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--ccj-warning, var(--accent-amber))', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {stats.avgScore} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>/ 100</span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Điểm số các lần nộp trang {page}
            </div>
          </div>

          <div className="glass-card" style={{ padding: '16px 20px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', borderLeft: '4px solid var(--ccj-primary, #a855f7)' }}>
            <div style={{ fontSize: '0.78rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontWeight: 600, textTransform: 'none' }}>
              Thời gian nhanh nhất
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: 600, color: 'var(--ccj-primary, #c084fc)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
              {stats.bestTime} <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>ms</span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Tối ưu hóa thuật toán tốt nhất
            </div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="glass-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 18px', marginBottom: '18px', flexWrap: 'wrap', gap: '12px', background: 'var(--ccj-surface-low, var(--bg-surface))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
        <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-field"
            data-testid="submissions-search-input"
            placeholder="Tìm mã bài hoặc tên kỳ thi (VD: SUM)"
            value={searchCode}
            onChange={(e) => setSearchCode(e.target.value)}
            style={{ paddingLeft: '34px', fontSize: '0.84rem' }}
          />
        </div>

        {/* Verdict Filter Tabs */}
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, marginRight: '4px' }}>Phán quyết:</span>
          {['ALL', 'AC', 'WA', 'TLE', 'MLE', 'RE', 'CE'].map((st) => (
            <button
              key={st}
              type="button"
              data-testid={`filter-status-${st}`}
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              style={{
                background: statusFilter === st ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                color: statusFilter === st ? '#fff' : 'var(--text-secondary)',
                border: `1px solid ${statusFilter === st ? 'var(--primary)' : 'var(--border-subtle)'}`,
                borderRadius: 'var(--radius-sm)',
                padding: '4px 10px',
                fontSize: '0.76rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out',
              }}
            >
              {st === 'ALL' ? 'Tất cả' : st}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          className="glass-card"
          role="alert"
          style={{
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            borderColor: 'rgba(239, 68, 68, 0.4)',
            background: 'rgba(239, 68, 68, 0.08)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--accent-red, #ef4444)', fontSize: '0.88rem', fontWeight: 500 }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => void fetchSubmissions({ forceRefresh: true, silent: false })}
            style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} />
            <span>Thử lại</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '44px', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
          <RefreshCw size={22} className="animate-spin" style={{ color: 'var(--primary)' }} />
          <span>Đang tải lịch sử bài nộp...</span>
        </div>
      ) : error && submissions.length === 0 ? null : submissions.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>
          {!hasActiveFilter
            ? 'Bạn chưa có lượt nộp bài nào. Hãy vào mục "Luyện Tập" để bắt đầu giải bài!'
            : 'Không tìm thấy bài nộp nào phù hợp với bộ lọc.'}
        </div>
      ) : (
        <div className="glass-panel" style={{ overflow: 'hidden', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', borderRadius: '12px' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ height: '44px', background: 'var(--ccj-surface-high, var(--bg-surface-elevated))', borderBottom: '1px solid var(--ccj-outline-variant, var(--border-subtle))', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <th style={{ padding: '10px 18px' }}>MÃ BÀI</th>
                  <th style={{ padding: '10px 18px' }}>KẾT QUẢ</th>
                  <th style={{ padding: '10px 18px' }}>ĐIỂM</th>
                  <th style={{ padding: '10px 18px' }}>TEST PASS</th>
                  <th style={{ padding: '10px 18px' }}>THỜI GIAN</th>
                  <th style={{ padding: '10px 18px' }}>BỘ NHỚ</th>
                  <th style={{ padding: '10px 18px' }}>THỜI ĐIỂM NỘP</th>
                  <th style={{ padding: '10px 18px', textAlign: 'right' }}>THAO TÁC</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub) => {
                  const isFreshAc =
                    sub.status === 'AC' &&
                    (freshAcIds.has(sub.id) ||
                      (Boolean(sub.submittedAt) && Date.now() - new Date(sub.submittedAt).getTime() < 90_000));
                  return (
                  <tr
                    key={sub.id}
                    tabIndex={0}
                    onClick={() => handleOpenSubmission(sub)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleOpenSubmission(sub);
                      }
                    }}
                    style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background-color var(--transition-fast)', cursor: 'pointer' }}
                    className={`table-row-hover ${isFreshAc ? 'sub-row-ac-shimmer' : ''}`.trim()}
                  >
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-cyan)', fontSize: '0.92rem' }}>
                        {sub.problemCode}
                      </div>
                      {sub.contestTitle ? (
                        <div
                          style={{
                            fontSize: '0.72rem',
                            color: 'var(--accent-amber)',
                            marginTop: '3px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: 'rgba(245, 158, 11, 0.1)',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontWeight: 600,
                          }}
                        >
                          {sub.contestTitle}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                          Luyện tập tự do
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <VerdictBadge status={sub.status} size="sm" />
                    </td>
                    <td className="tabular-nums" style={{ padding: '12px 18px', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                      <span style={{ color: sub.score === 100 ? 'var(--ccj-success, var(--accent-emerald))' : 'var(--ccj-on-surface, var(--text-main))' }}>
                        {sub.score}
                      </span>
                    </td>
                    <td className="tabular-nums" style={{ padding: '12px 18px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                      {sub.passedTests} / {sub.totalTests}
                    </td>
                    <td className="tabular-nums" style={{ padding: '12px 18px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                      {sub.executionTime} ms
                    </td>
                    <td className="tabular-nums" style={{ padding: '12px 18px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
                      {sub.memoryUsed} KB
                    </td>
                    <td className="tabular-nums" style={{ padding: '12px 18px', color: 'var(--text-muted)', fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums' }}>
                      {new Date(sub.submittedAt).toLocaleTimeString()} {new Date(sub.submittedAt).toLocaleDateString()}
                    </td>
                    <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '8px', alignItems: 'center' }}>
                        {/* Solution / Editorial Button */}
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px', borderColor: 'rgba(245, 158, 11, 0.4)', color: 'var(--accent-amber)' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenSolution(sub);
                          }}
                          title="Xem gợi ý & lời giải thuật toán"
                        >
                          <Lightbulb size={13} /> Lời Giải
                        </button>

                        <button
                          type="button"
                          data-testid={`btn-open-sub-${sub.id}`}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenSubmission(sub);
                          }}
                        >
                          <FileText size={13} /> Chi tiết & Diff
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Server-Side SQLite Pagination Bar */}
          {totalCount > 0 && (
            <div
              data-testid="submissions-pagination"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '12px 18px',
                background: 'var(--ccj-surface-low, var(--bg-surface-elevated))',
                borderTop: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                fontSize: '0.82rem',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <div style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                Hiển thị <strong style={{ color: 'var(--text-main)' }}>{startIdx}–{endIdx}</strong> /{' '}
                <strong style={{ color: 'var(--text-main)' }}>{totalCount.toLocaleString('vi-VN')}</strong> bài nộp
                <span style={{ marginLeft: '8px', color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                  (Trang {page} / {totalPages})
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-testid="pagination-prev"
                  className="btn btn-outline btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ padding: '4px 9px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                >
                  <ChevronLeft size={14} /> Trước
                </button>

                {pageNumbers.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`el-${idx}`} style={{ padding: '0 4px', color: 'var(--text-muted)' }}>
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      data-testid={`pagination-page-${item}`}
                      onClick={() => setPage(item)}
                      style={{
                        minWidth: '30px',
                        height: '28px',
                        padding: '0 8px',
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${page === item ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        background: page === item ? 'var(--primary)' : 'var(--bg-surface)',
                        color: page === item ? '#ffffff' : 'var(--text-main)',
                        fontWeight: 600,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                      }}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  data-testid="pagination-next"
                  className="btn btn-outline btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '4px 9px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                >
                  Sau <ChevronRight size={14} />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <label htmlFor="submissions-page-size" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Hiển thị:
                </label>
                <select
                  id="submissions-page-size"
                  data-testid="pagination-page-size"
                  className="input-field"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  style={{ width: 'auto', padding: '4px 10px', fontSize: '0.78rem', fontWeight: 600 }}
                >
                  <option value={20}>20 / trang</option>
                  <option value={30}>30 / trang</option>
                  <option value={50}>50 / trang</option>
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Code & Diff Viewer Modal (Hydrates Full Source + Test Details On-Demand from SQLite) */}
      {selectedSub && (
        <div
          ref={detailModalScopeRef}
          className="modal-overlay"
          data-testid="submission-detail-modal"
          onClick={handleCloseSubmissionModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="glass-panel sub-detail-modal-card"
            style={{
              width: '100%',
              maxWidth: '820px',
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column',
              padding: '24px',
              background: 'var(--ccj-surface-high, var(--bg-surface-elevated))',
              border: '1px solid var(--ccj-outline-variant, var(--border-medium))',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', gap: '12px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Chi Tiết Bài Nộp: {selectedSub.problemCode}</h3>
                  {selectedSub.contestTitle && (
                    <span style={{ fontSize: '0.74rem', color: 'var(--accent-amber)', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                      {selectedSub.contestTitle}
                    </span>
                  )}
                  <VerdictBadge status={selectedSub.status} size="sm" />
                </div>
                <div className="tabular-nums" style={{ fontSize: '0.8rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                  {selectedSub.score} điểm • {selectedSub.executionTime}ms • Nộp lúc: {new Date(selectedSub.submittedAt).toLocaleTimeString()} {new Date(selectedSub.submittedAt).toLocaleDateString()}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={loadingDetail || !selectedSub.code}
                  onClick={() => copyCode(selectedSub.code || '')}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Đã sao chép' : 'Sao chép code'}
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleCloseSubmissionModal} aria-label="Đóng">
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Modal Tabs */}
            <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '8px', marginBottom: '16px' }}>
              <button
                type="button"
                data-testid="modal-tab-tests"
                onClick={() => setModalTab('tests')}
                style={{
                  background: modalTab === 'tests' ? 'var(--primary)' : 'none',
                  color: modalTab === 'tests' ? '#fff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  padding: '6px 14px',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <GitCompare size={14} /> Kết Quả Test Cases & Diff WA
              </button>
              <button
                type="button"
                data-testid="modal-tab-code"
                onClick={() => setModalTab('code')}
                style={{
                  background: modalTab === 'code' ? 'var(--primary)' : 'none',
                  color: modalTab === 'code' ? '#fff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: 'var(--radius-sm)',
                  padding: '6px 14px',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Code size={14} /> Mã Nguồn C++
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain' }}>
              {loadingDetail ? (
                <div
                  data-testid="submission-detail-loading"
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '48px 20px', gap: '10px', color: 'var(--text-secondary)' }}
                >
                  <RefreshCw size={24} className="animate-spin" style={{ color: 'var(--primary)' }} />
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Đang nạp mã nguồn gốc & chi tiết từng test từ SQLite...</div>
                </div>
              ) : detailError ? (
                <div style={{ padding: '20px', borderRadius: 'var(--radius-md)', background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.35)', textAlign: 'center' }}>
                  <div style={{ color: 'var(--accent-rose)', fontWeight: 600, marginBottom: '10px' }}>{detailError}</div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void hydrateSubmissionDetail(selectedSub, true)}
                  >
                    <RefreshCw size={13} /> Thử tải lại
                  </button>
                </div>
              ) : modalTab === 'code' ? (
                <div
                  data-testid="submission-source-code"
                  style={{
                    background: 'var(--bg-code)',
                    borderRadius: 'var(--radius-md)',
                    padding: '16px',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.88rem', color: 'var(--text-main)', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                    {selectedSub.code || '(Không có mã nguồn được lưu cho bài nộp này)'}
                  </pre>
                </div>
              ) : (
                <div>
                  {selectedSub.status === 'CE' && selectedSub.compileError && (
                    <div style={{ marginBottom: '14px', background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.3)', borderRadius: 'var(--radius-md)', padding: '12px' }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-rose)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <AlertCircle size={14} /> LỖI BIÊN DỊCH (COMPILE ERROR):
                      </div>
                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: '#fca5a5', whiteSpace: 'pre-wrap' }}>
                        {selectedSub.compileError}
                      </pre>
                    </div>
                  )}

                  {selectedSub.canViewDetails ? (
                    <div style={{ marginBottom: '12px', padding: '8px 12px', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', fontSize: '0.78rem', color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Unlock size={14} />
                      <strong>Đã thi xong:</strong> Bạn được toàn quyền xem chi tiết từng testcase (Dữ liệu vào, Kết quả của bạn, Đáp án đúng & Diff).
                    </div>
                  ) : (
                    <div style={{ marginBottom: '12px', padding: '8px 12px', borderRadius: '6px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '0.78rem', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Lock size={14} />
                      <strong>Kỳ thi đang diễn ra:</strong> Nội dung testcase được bảo mật trên máy chủ và sẽ tự động mở xem sau khi kết thúc kỳ thi.
                    </div>
                  )}

                  {selectedSub.details && selectedSub.details.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {selectedSub.details.map((detail, idx) => {
                        const canViewTest = selectedSub.canViewDetails || detail.input !== undefined;
                        const isExpanded = expandedWAIndices.has(idx);
                        return (
                          <div
                            key={idx}
                            style={{
                              background: 'var(--bg-app)',
                              border: `1px solid ${detail.status === 'AC' ? 'rgba(16,185,129,0.25)' : 'rgba(244,63,94,0.3)'}`,
                              borderRadius: 'var(--radius-md)',
                              padding: '12px 14px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Test #{detail.testIndex}</span>
                                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                  {detail.time}ms • {detail.memory}KB
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <VerdictBadge status={detail.status} size="sm" />

                                {canViewTest && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedWAIndices((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(idx)) next.delete(idx);
                                        else next.add(idx);
                                        return next;
                                      })
                                    }
                                    style={{
                                      background: isExpanded ? 'rgba(56,189,248,0.22)' : 'rgba(56,189,248,0.12)',
                                      border: '1px solid rgba(56,189,248,0.45)',
                                      borderRadius: '4px',
                                      padding: '2px 8px',
                                      cursor: 'pointer',
                                      fontSize: '0.72rem',
                                      fontWeight: 600,
                                      color: 'var(--accent-cyan)',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                    }}
                                  >
                                    <Eye size={12} />
                                    {isExpanded ? 'Ẩn chi tiết' : 'Xem chi tiết test'}
                                    {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Detailed input/output/diff viewer */}
                            {canViewTest && isExpanded && (
                              <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '10px', borderTop: '1px solid var(--border-subtle)', paddingTop: '10px' }}>
                                {detail.input !== undefined && (
                                  <div>
                                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent-cyan)', marginBottom: '4px' }}>
                                      DỮ LIỆU VÀO (INPUT):
                                    </div>
                                    <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 12px', borderRadius: '4px', fontSize: '0.78rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                                      {detail.input || '(Trống)'}
                                    </pre>
                                  </div>
                                )}
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                  <div>
                                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                      KẾT QUẢ BÀI LÀM (OUTPUT):
                                    </div>
                                    <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 12px', borderRadius: '4px', fontSize: '0.78rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                                      {detail.userOutput || '(Trống)'}
                                    </pre>
                                  </div>
                                  <div>
                                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '4px' }}>
                                      ĐÁP ÁN ĐÚNG (EXPECTED OUTPUT):
                                    </div>
                                    <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 12px', borderRadius: '4px', fontSize: '0.78rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                                      {detail.expectedOutput || '(Trống)'}
                                    </pre>
                                  </div>
                                </div>
                                {detail.status === 'WA' && (detail.diff || detail.userOutput) && (
                                  <div style={{ marginTop: '4px' }}>
                                    <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '4px' }}>
                                      SO SÁNH KHÁC BIỆT (DIFF WA):
                                    </div>
                                    <DiffViewer
                                      diff={detail.diff || []}
                                      truncated={detail.diffTruncated}
                                      userOutput={detail.userOutput}
                                      expectedOutput={detail.expectedOutput}
                                      showRawFallback={true}
                                    />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {selectedSub.status === 'QUEUED'
                        ? 'Bài nộp đang chờ chấm điểm.'
                        : 'Không có chi tiết từng test case cho bài nộp này.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Solution / Editorial Modal */}
      {solutionModal.isOpen && (
        <div className="modal-overlay" onClick={() => setSolutionModal((prev) => ({ ...prev, isOpen: false }))}>
          <div
            role="dialog"
            aria-modal="true"
            className="glass-panel"
            style={{ width: '100%', maxWidth: '780px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Lightbulb size={20} color="var(--accent-amber)" />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.2rem', margin: 0, fontWeight: 600 }}>
                    Hướng Dẫn & Lời Giải: {solutionModal.problemCode}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {solutionModal.problemTitle}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                autoFocus
                onClick={() => setSolutionModal((prev) => ({ ...prev, isOpen: false }))}
              >
                <X size={15} />
              </button>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain' }}>
              {solutionModal.loading ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  Đang tải lời giải...
                </div>
              ) : solutionModal.error ? (
                <div style={{ background: 'rgba(244, 63, 94, 0.1)', border: '1px solid rgba(244, 63, 94, 0.3)', borderRadius: 'var(--radius-md)', padding: '20px', textAlign: 'center' }}>
                  <Lock size={32} style={{ color: 'var(--accent-rose)', margin: '0 auto 10px auto' }} />
                  <h4 style={{ color: 'var(--accent-rose)', margin: '0 0 6px 0', fontSize: '1.05rem' }}>Lời Giải Chưa Được Mở Khóa</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: 0, lineHeight: 1.5 }}>
                    {solutionModal.error}
                  </p>
                  <div style={{ marginTop: '14px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    Hãy thử tối ưu lại thuật toán và nộp bài để đạt 100 điểm AC trước khi xem lời giải .
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(34, 197, 94, 0.1)', border: '1px solid rgba(34, 197, 94, 0.3)', borderRadius: 'var(--radius-sm)', padding: '8px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                      <CheckCircle2 size={16} /> Đã mở khóa lời giải thuật toán chính thức
                    </div>
                    {solutionModal.solution && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '3px 10px', fontSize: '0.76rem' }}
                        onClick={() => copySolutionCode(solutionModal.solution || '')}
                      >
                        {copiedSolution ? <Check size={12} /> : <Copy size={12} />} {copiedSolution ? 'Đã sao chép' : 'Sao chép'}
                      </button>
                    )}
                  </div>

                  <div
                    style={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-medium)',
                      borderRadius: 'var(--radius-md)',
                      padding: '18px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.88rem',
                      lineHeight: 1.6,
                      color: 'var(--text-main)',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {solutionModal.solution}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
