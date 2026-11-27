import React, { useState, useEffect } from 'react';
import { apiFetch } from '../lib/api';
import { Problem } from '../types';
import {
  CheckCircle2,
  Circle,
  Lock,
  Unlock,
  BookOpen,
  HelpCircle,
  Code2,
  GitBranch,
  Bug,
  RefreshCw,
  Trophy,
  Clock,
  Play,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Sparkles,
  ChevronRight,
  Check
} from 'lucide-react';
import { MathText } from './MathText';

interface AntiRoteTopicDetailProps {
  topicId: string;
  topicTitle: string;
  onSelectProblem?: (problem: Problem, sourcePath?: string) => void;
  serverUrl: string;
}

export const AntiRoteTopicDetail: React.FC<AntiRoteTopicDetailProps> = ({
  topicId,
  topicTitle,
  onSelectProblem,
  serverUrl
}) => {
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<any>(null);
  const [predictions, setPredictions] = useState<any[]>([]);
  const [answeringQId, setAnsweringQId] = useState<number | null>(null);
  const [examSession, setExamSession] = useState<any>(null);
  const [remainingExamSeconds, setRemainingExamSeconds] = useState<number>(0);
  const [startingExam, setStartingExam] = useState(false);
  const [activeStepTab, setActiveStepTab] = useState<number>(1);
  const [theoryRead, setTheoryRead] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`chaucao_theory_read_${topicId}`) === 'true';
    } catch { return false; }
  });
  const [topicLesson, setTopicLesson] = useState<{ tieuDe?: string; noiDungMarkdown?: string } | null>(null);
  const [lessonTimerSeconds, setLessonTimerSeconds] = useState<number>(20);
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState<boolean>(false);
  const [showExamConfirmModal, setShowExamConfirmModal] = useState<boolean>(false);
  const [examInfo, setExamInfo] = useState<{ totalExamProblemsInPool?: number; problemsPerExam?: number; gioiHanPhut?: number } | null>(null);

  useEffect(() => {
    fetchTopicData();
  }, [topicId, serverUrl]);

  // Đếm ngược 20 giây tối thiểu cho Bước 1 đọc lý thuyết
  useEffect(() => {
    if (activeStepTab !== 1 || theoryRead) return;
    if (lessonTimerSeconds <= 0) return;
    const interval = setInterval(() => {
      setLessonTimerSeconds(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [activeStepTab, theoryRead, lessonTimerSeconds]);

  // Exam countdown timer
  useEffect(() => {
    if (remainingExamSeconds <= 0) return;
    const timer = setInterval(() => {
      setRemainingExamSeconds(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          fetchTopicData();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [remainingExamSeconds]);

  const fetchTopicData = async () => {
    setLoading(true);
    try {
      const [stepRes, predRes, lessonRes, examInfoRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/anti-rote/topics/${topicId}/steps`),
        apiFetch(`${serverUrl}/api/anti-rote/topics/${topicId}/predictions`),
        apiFetch(`${serverUrl}/api/anti-rote/topics/${topicId}/lesson`),
        apiFetch(`${serverUrl}/api/anti-rote/topics/${topicId}/exam-info`)
      ]);

      if (stepRes.ok) {
        const stepData = await stepRes.json();
        setProgress(stepData);

        if (stepData.examStep?.activeSession) {
          setExamSession(stepData.examStep.activeSession);
          const endMs = new Date(stepData.examStep.activeSession.ketThucLuc).getTime();
          setRemainingExamSeconds(Math.max(0, Math.round((endMs - Date.now()) / 1000)));
        }

        // Tự động focus vào bước chưa hoàn thành đầu tiên
        if (stepData.steps) {
          const firstIncomplete = stepData.steps.find((s: any) => !s.isCompleted && s.isUnlocked);
          if (firstIncomplete) {
            setActiveStepTab(firstIncomplete.step);
          } else if (stepData.examStep?.isUnlocked && !stepData.examStep?.isCompleted) {
            setActiveStepTab(7); // Exam step
          }
        }
      }

      if (predRes.ok) {
        const predData = await predRes.json();
        setPredictions(predData.questions || []);
      }

      if (lessonRes.ok) {
        const lData = await lessonRes.json();
        setTopicLesson(lData);
      }

      if (examInfoRes.ok) {
        const eData = await examInfoRes.json();
        setExamInfo(eData);
      }
    } catch (e) {
      console.error('Lỗi tải dữ liệu chủ đề anti-rote:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkTheoryRead = () => {
    setTheoryRead(true);
    try {
      localStorage.setItem(`chaucao_theory_read_${topicId}`, 'true');
    } catch {}
    setActiveStepTab(2); // Chuyển sang bước 2 (Đoán trước)
  };

  const handleAnswerPrediction = async (questionId: number, chosenIndex: number) => {
    setAnsweringQId(questionId);
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/predictions/${questionId}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chosenIndex })
      });
      if (res.ok) {
        const data = await res.json();
        setPredictions(prev => prev.map(q => {
          if (q.id === questionId) {
            return {
              ...q,
              hasAnswered: true,
              lastChosen: chosenIndex,
              lastIsCorrect: data.dung,
              dapAnDung: data.dapAnDung,
              giaiThich: data.giaiThich
            };
          }
          return q;
        }));
        // Cập nhật lại tiến trình 6 bước
        const stepRes = await apiFetch(`${serverUrl}/api/anti-rote/topics/${topicId}/steps`);
        if (stepRes.ok) setProgress(await stepRes.json());
      }
    } catch (e: any) {
      alert('Lỗi nộp câu trả lời: ' + e.message);
    } finally {
      setAnsweringQId(null);
    }
  };

  const handleStartExam = async () => {
    setStartingExam(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/topics/${topicId}/exam-session`, {
        method: 'POST'
      });
      const data = await res.json();
      if (res.ok) {
        setExamSession(data.session);
        setRemainingExamSeconds(data.remainingSeconds || 2700);
        fetchTopicData();
      } else {
        alert(data.error || 'Không thể bắt đầu phiên kiểm tra');
      }
    } catch (e: any) {
      alert('Lỗi kết nối máy chủ: ' + e.message);
    } finally {
      setStartingExam(false);
    }
  };

  const formatCountdown = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (loading) {
    return (
      <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
        <RefreshCw size={24} className="spin" style={{ marginBottom: '8px' }} />
        <div>Đang nạp tiến trình 6 bước và điểm thành thạo...</div>
      </div>
    );
  }

  const mastery = progress?.mastery || { diem: 0, trangThai: 'chua_hoc', chiTietDiem: {} };
  const steps = progress?.steps || [];
  const examStep = progress?.examStep;

  const getTrangThaiBadge = (st: string) => {
    switch (st) {
      case 'dat':
        return { label: 'ĐÃ ĐẠT CHUẨN', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)', border: '#10b98140' };
      case 'tam_dat':
        return { label: 'TẠM ĐẠT (CHỜ ÔN +7)', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)', border: '#f59e0b40' };
      case 'can_on':
        return { label: 'CẦN ÔN TẬP LẠI', color: '#f97316', bg: 'rgba(249, 115, 22, 0.15)', border: '#f9731640' };
      case 'dang_hoc':
        return { label: 'ĐANG HỌC', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.15)', border: '#38bdf840' };
      default:
        return { label: 'CHƯA HỌC', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)', border: '#94a3b840' };
    }
  };

  const stBadge = getTrangThaiBadge(mastery.trangThai);
  const chiTiet = mastery.chiTietDiem || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* ======================================================== */}
      {/* 1. THẺ ĐIỂM THÀNH THẠO (MASTERY CARD)                    */}
      {/* ======================================================== */}
      <div
        className="glass-panel"
        style={{
          padding: '20px 24px',
          borderRadius: '12px',
          background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.8) 0%, rgba(15, 23, 42, 0.95) 100%)',
          border: `1.5px solid ${stBadge.border}`
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginBottom: '16px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <ShieldCheck size={22} style={{ color: stBadge.color }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0, color: '#f8fafc' }}>
                Độ Thành Thạo Chủ Đề: {topicTitle}
              </h3>
              <span className="badge" style={{ background: stBadge.bg, color: stBadge.color, border: `1px solid ${stBadge.border}`, fontWeight: 600 }}>
                {stBadge.label}
              </span>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '4px 0 0 32px' }}>
              Yêu cầu qua chủ đề: Điểm thành thạo ≥ 70 điểm VÀ đạt AC ít nhất 1 bài biến thể.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>ĐIỂM MASTERY</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 600, color: stBadge.color, lineHeight: 1 }}>
                {mastery.diem ?? 0}<span style={{ fontSize: '0.9rem', color: 'var(--text-muted)', fontWeight: 600 }}>/100</span>
              </div>
            </div>
          </div>
        </div>

        {/* 4 Thành phần điểm */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginTop: '12px' }}>
          <div style={{ background: 'rgba(0,0,0,0.25)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>1. BÀI BIẾN THỂ (35%)</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#38bdf8', marginTop: '2px' }}>
              {chiTiet.variant ?? 0}đ
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              {chiTiet.variantHasAc ? '✅ Đã AC ít nhất 1 bài' : '⚠️ Chưa có bài AC'}
            </div>
          </div>

          <div style={{ background: 'rgba(0,0,0,0.25)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>2. BÀI KIỂM TRA (30%)</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#a855f7', marginTop: '2px' }}>
              {chiTiet.exam ?? 0}đ
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              {chiTiet.examAvailable ? 'Phiên thi tốt nhất' : 'Chưa tham gia thi'}
            </div>
          </div>

          <div style={{ background: 'rgba(0,0,0,0.25)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>3. ÔN LẠI +7 NGÀY (20%)</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#10b981', marginTop: '2px' }}>
              {chiTiet.reviewDay7 ?? 0}đ
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              {chiTiet.reviewDay7Available ? 'Đã hoàn thành mốc +7' : 'Chưa đến hạn'}
            </div>
          </div>

          <div style={{ background: 'rgba(0,0,0,0.25)', padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>4. ĐIỂM TỰ LỰC (15%)</div>
            <div style={{ fontSize: '1.1rem', fontWeight: 600, color: '#f59e0b', marginTop: '2px' }}>
              {chiTiet.independence ?? 100}đ
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
              Trừ gợi ý & nộp sai
            </div>
          </div>
        </div>

        {mastery.lyDo && (
          <div style={{ marginTop: '12px', fontSize: '0.8rem', color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={14} /> {mastery.lyDo}
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* 2. THANH ĐIỀU HƯỚNG 6 BƯỚC TUẦN TỰ                        */}
      {/* ======================================================== */}
      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
        {[
          { step: 1, label: '1. Học ngắn', icon: BookOpen, isUnlocked: true, isCompleted: theoryRead },
          { step: 2, label: '2. Đoán trước', icon: HelpCircle, isUnlocked: theoryRead, isCompleted: steps[1]?.isCompleted },
          { step: 3, label: '3. Bài gốc', icon: Code2, isUnlocked: steps[1]?.isCompleted, isCompleted: steps[2]?.isCompleted },
          { step: 4, label: '4. Biến thể', icon: GitBranch, isUnlocked: steps[2]?.isCompleted, isCompleted: steps[3]?.isCompleted },
          { step: 5, label: '5. Tìm lỗi', icon: Bug, isUnlocked: steps[3]?.isCompleted, isCompleted: steps[4]?.isCompleted },
          { step: 6, label: '6. Ôn lại', icon: RefreshCw, isUnlocked: examStep?.isCompleted, isCompleted: steps[5]?.isCompleted },
          { step: 7, label: '📝 Kiểm tra cuối', icon: Trophy, isUnlocked: steps[4]?.isCompleted, isCompleted: examStep?.isCompleted }
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeStepTab === tab.step;
          return (
            <button
              key={tab.step}
              onClick={() => {
                if (tab.isUnlocked) setActiveStepTab(tab.step);
              }}
              disabled={!tab.isUnlocked}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 16px',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: isActive ? 'var(--primary)' : tab.isUnlocked ? 'var(--border-subtle)' : 'rgba(255,255,255,0.05)',
                background: isActive ? 'var(--primary)' : tab.isUnlocked ? 'var(--bg-surface)' : 'rgba(0,0,0,0.2)',
                color: isActive ? '#fff' : tab.isUnlocked ? 'var(--text-main)' : 'var(--text-muted)',
                cursor: tab.isUnlocked ? 'pointer' : 'not-allowed',
                fontSize: '0.82rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {tab.isCompleted ? (
                <CheckCircle2 size={14} color="#10b981" />
              ) : !tab.isUnlocked ? (
                <Lock size={12} color="var(--text-muted)" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ======================================================== */}
      {/* 3. NỘI DUNG TỪNG BƯỚC                                    */}
      {/* ======================================================== */}

      {/* BƯỚC 1: HỌC NGẮN (LÝ THUYẾT CỐT LÕI) */}
      {activeStepTab === 1 && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BookOpen size={20} color="var(--accent-cyan)" />
              <h4 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                Bước 1: {topicLesson?.tieuDe || 'Lý Thuyết Cốt Lõi (Đọc Dưới 10 Phút)'}
              </h4>
            </div>
            {!theoryRead && (
              <span className="badge" style={{
                background: (hasScrolledToBottom || lessonTimerSeconds <= 0) ? 'rgba(16, 185, 129, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                color: (hasScrolledToBottom || lessonTimerSeconds <= 0) ? '#10b981' : '#f59e0b',
                fontWeight: 600
              }}>
                {(hasScrolledToBottom || lessonTimerSeconds <= 0) ? '✅ Đã đủ điều kiện xác nhận' : `⏳ Vui lòng đọc kỹ (${lessonTimerSeconds}s hoặc cuộn hết)`}
              </span>
            )}
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.6, marginBottom: '14px' }}>
            Nắm chắc nguyên lý bản chất của chủ đề <strong>{topicTitle}</strong> trước khi bước vào câu hỏi tư duy và giải các bài tập biến thể.
          </p>

          <div
            onScroll={(e) => {
              const el = e.currentTarget;
              if (el.scrollHeight - el.scrollTop - el.clientHeight < 30) {
                setHasScrolledToBottom(true);
              }
            }}
            style={{
              background: 'var(--bg-app)',
              padding: '20px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              maxHeight: '460px',
              overflowY: 'auto'
            }}
          >
            {topicLesson?.noiDungMarkdown ? (
              <MathText content={topicLesson.noiDungMarkdown} />
            ) : (
              <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px' }}>
                Đang nạp bài học lý thuyết từ hệ thống...
              </div>
            )}
          </div>

          <div style={{ marginTop: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {!theoryRead && (
                hasScrolledToBottom ? '✅ Bạn đã cuộn đến cuối trang lý thuyết.' :
                lessonTimerSeconds > 0 ? `⏱️ Thời gian đọc tối thiểu: còn ${lessonTimerSeconds} giây.` : '✅ Đã đủ 20 giây đọc lý thuyết.'
              )}
            </div>
            <button
              className="btn btn-primary"
              onClick={handleMarkTheoryRead}
              disabled={!theoryRead && !hasScrolledToBottom && lessonTimerSeconds > 0}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '8px 20px',
                fontWeight: 600,
                opacity: (!theoryRead && !hasScrolledToBottom && lessonTimerSeconds > 0) ? 0.6 : 1,
                cursor: (!theoryRead && !hasScrolledToBottom && lessonTimerSeconds > 0) ? 'not-allowed' : 'pointer'
              }}
            >
              <Check size={16} />
              {(!theoryRead && !hasScrolledToBottom && lessonTimerSeconds > 0)
                ? `Vui Lòng Đọc Kỹ (Còn ${lessonTimerSeconds}s)`
                : 'Đã Đọc Xong & Chuyển Sang Bước 2 (Đoán Trước)'}
            </button>
          </div>
        </div>
      )}

      {/* BƯỚC 2: ĐOÁN TRƯỚC (CÂU HỎI TRẮC NGHIỆM TƯ DUY) */}
      {activeStepTab === 2 && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <HelpCircle size={20} color="#a855f7" />
              <h4 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                Bước 2: Câu Hỏi Tư Duy Code (Đoán Trước Kết Quả)
              </h4>
            </div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Đã làm: <strong>{predictions.filter(q => q.hasAnswered).length} / {predictions.length}</strong> câu
            </div>
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginBottom: '16px' }}>
            Đọc đoạn code dưới đây và suy luận kết quả trước khi chạy. Chọn đáp án để xem ngay giải thích chi tiết.
          </p>

          {predictions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
              Chưa có câu hỏi trắc nghiệm nào cho chủ đề này.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {predictions.map((q, idx) => (
                <div
                  key={q.id}
                  style={{
                    background: 'var(--bg-app)',
                    padding: '16px 20px',
                    borderRadius: '8px',
                    border: `1px solid ${q.hasAnswered ? (q.lastIsCorrect ? '#10b98150' : '#ef444450') : 'var(--border-subtle)'}`
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                    <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                      Câu #{idx + 1}: {q.cauHoi}
                    </span>
                    {q.hasAnswered && (
                      <span className="badge" style={{
                        background: q.lastIsCorrect ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                        color: q.lastIsCorrect ? '#10b981' : '#f87171'
                      }}>
                        {q.lastIsCorrect ? '✅ Trả lời đúng' : '❌ Chưa chính xác'}
                      </span>
                    )}
                  </div>

                  {q.code && (
                    <pre style={{
                      background: 'rgba(0,0,0,0.3)',
                      padding: '10px 14px',
                      borderRadius: '6px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: '0.82rem',
                      color: '#cbd5e1',
                      overflowX: 'auto',
                      marginBottom: '12px'
                    }}>
                      <code>{q.code}</code>
                    </pre>
                  )}

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {(q.dapAn || []).map((ans: string, aIdx: number) => {
                      const isChosen = q.lastChosen === aIdx;
                      const isCorrect = q.dapAnDung === aIdx;
                      return (
                        <button
                          key={aIdx}
                          disabled={answeringQId === q.id}
                          onClick={() => handleAnswerPrediction(q.id, aIdx)}
                          style={{
                            textAlign: 'left',
                            padding: '8px 12px',
                            borderRadius: '6px',
                            fontSize: '0.82rem',
                            cursor: 'pointer',
                            border: '1px solid',
                            borderColor: isChosen
                              ? (isCorrect || q.lastIsCorrect ? '#10b981' : '#ef4444')
                              : (q.hasAnswered && isCorrect ? '#10b981' : 'var(--border-subtle)'),
                            background: isChosen
                              ? (isCorrect || q.lastIsCorrect ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)')
                              : (q.hasAnswered && isCorrect ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-surface)'),
                            color: isChosen
                              ? (isCorrect || q.lastIsCorrect ? '#10b981' : '#f87171')
                              : 'var(--text-main)',
                            fontWeight: isChosen ? 700 : 500
                          }}
                        >
                          <strong>{String.fromCharCode(65 + aIdx)}.</strong> {ans}
                        </button>
                      );
                    })}
                  </div>

                  {q.hasAnswered && q.giaiThich && (
                    <div style={{ marginTop: '12px', padding: '8px 12px', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)', fontSize: '0.8rem', color: '#93c5fd' }}>
                      <strong>💡 Lời giải thích:</strong> {q.giaiThich}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BƯỚC 3, 4, 5: DANH SÁCH BÀI TẬP (BÀI GỐC, BIẾN THỂ, TÌM LỖI) */}
      {[3, 4, 5].includes(activeStepTab) && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <h4 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                {activeStepTab === 3 && 'Bước 3: Bài Tập Gốc (Nắm Vững Bản Chất)'}
                {activeStepTab === 4 && 'Bước 4: Bài Tập Biến Thể (Đổi Ngữ Cảnh / Tham Số)'}
                {activeStepTab === 5 && 'Bước 5: Bài Tập Tìm Lỗi Sai (Debug Code)'}
              </h4>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '4px 0 0 0' }}>
                {activeStepTab === 3 && 'Giải quyết 3 bài toán cơ bản để nắm vững cú pháp và thuật toán chuẩn.'}
                {activeStepTab === 4 && 'Yêu cầu đạt AC ít nhất 1 bài biến thể để đủ điều kiện vượt qua chủ đề.'}
                {activeStepTab === 5 && 'Đọc mã nguồn có lỗi cho sẵn, tìm ra nguyên nhân và sửa thành lời giải đúng.'}
              </p>
            </div>
          </div>

          {(() => {
            const stepObj = steps[activeStepTab - 1];
            const probList = stepObj?.problems || [];

            if (probList.length === 0) {
              return (
                <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                  Chủ đề này chưa có bài tập cho bước {activeStepTab}.
                </div>
              );
            }

            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {probList.map((prob: any) => (
                  <div
                    key={prob.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 18px',
                      borderRadius: '8px',
                      background: 'var(--bg-app)',
                      border: `1px solid ${prob.isPassed ? '#10b98140' : 'var(--border-subtle)'}`
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: '#38bdf8', fontSize: '0.88rem' }}>
                          [{prob.code}]
                        </span>
                        <span style={{ fontWeight: 600, fontSize: '0.92rem', color: '#f8fafc' }}>
                          {prob.title}
                        </span>
                        <span className="badge" style={{ fontSize: '0.72rem' }}>
                          {prob.difficulty || 'Trung bình'}
                        </span>
                        {prob.isPassed && (
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                            ✅ Đã AC
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      className={`btn btn-sm ${prob.isPassed ? 'btn-outline' : 'btn-primary'}`}
                      onClick={() => onSelectProblem && onSelectProblem(prob, topicTitle)}
                      style={{ padding: '6px 14px', fontSize: '0.78rem', fontWeight: 600 }}
                    >
                      {activeStepTab === 5 ? 'Sửa Code Lỗi' : prob.isPassed ? 'Luyện Lại' : 'Làm Bài'}
                    </button>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* BƯỚC 6: ÔN LẠI (SPACED REVIEW) */}
      {activeStepTab === 6 && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
            <RefreshCw size={20} color="#10b981" />
            <h4 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
              Bước 6: Lịch Ôn Tập Ngắt Quãng (Spaced Review: +3, +7, +14 ngày)
            </h4>
          </div>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginBottom: '16px' }}>
            Lịch ôn được tạo tự động khi bạn đạt điểm tạm đạt. Làm bài đúng hạn để củng cố trí nhớ dài hạn và đưa trạng thái lên <strong>ĐẠT CHUẨN</strong>.
          </p>

          {(() => {
            const schedules = steps[5]?.schedules || [];
            if (schedules.length === 0) {
              return (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                  Chưa có lịch ôn tập nào được kích hoạt. Hãy hoàn thành bài kiểm tra và đạt điều kiện tạm đạt!
                </div>
              );
            }

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                {schedules.map((sch: any) => (
                  <div
                    key={sch.id}
                    style={{
                      background: 'var(--bg-app)',
                      padding: '14px 18px',
                      borderRadius: '8px',
                      border: `1px solid ${sch.daLam ? (sch.ketQua === 'AC' ? '#10b98150' : '#ef444450') : 'var(--border-subtle)'}`
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 600, color: '#f59e0b', fontSize: '0.84rem' }}>
                        Mốc +{sch.intervalDay} Ngày
                      </span>
                      <span className="badge" style={{ fontSize: '0.72rem' }}>
                        Hạn: {new Date(sch.ngayDenHan).toLocaleDateString('vi-VN')}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      Trạng thái: <strong>{sch.daLam ? (sch.ketQua === 'AC' ? '✅ Đã AC (Đạt)' : `❌ Kết quả: ${sch.ketQua}`) : (sch.isDue ? '⏰ Đã đến hạn làm' : '⏳ Chưa đến hạn')}</strong>
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* BƯỚC 7: BÀI KIỂM TRA CUỐI CHỦ ĐỀ */}
      {activeStepTab === 7 && (
        <div className="glass-card" style={{ padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Trophy size={22} color="#fbbf24" />
              <div>
                <h4 style={{ fontSize: '1.1rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                  Bài Kiểm Tra Cuối Chủ Đề (3 Bài Chưa Từng Gặp)
                </h4>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Thời gian làm bài: {examInfo?.gioiHanPhut || 45} phút. Hệ thống sẽ bốc ngẫu nhiên 3 bài từ kho đề kiểm tra.
                </div>
              </div>
            </div>

            {remainingExamSeconds > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 14px',
                borderRadius: '8px',
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#f87171',
                fontWeight: 600,
                fontSize: '1.1rem'
              }}>
                <Clock size={16} />
                <span>{formatCountdown(remainingExamSeconds)}</span>
              </div>
            )}
          </div>

          {!examSession || remainingExamSeconds <= 0 ? (
            <div style={{ textAlign: 'center', padding: '30px' }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '500px', margin: '0 auto 20px auto' }}>
                Khi bấm bắt đầu, đồng hồ {examInfo?.gioiHanPhut || 45} phút sẽ chạy. Sau khi hết giờ, hệ thống sẽ tự động khóa nộp bài và tính điểm kiểm tra vào Mastery.
              </p>
              <button
                className="btn btn-primary"
                onClick={() => setShowExamConfirmModal(true)}
                disabled={startingExam}
                style={{ padding: '10px 24px', fontSize: '0.9rem', fontWeight: 600, background: '#d97706', borderColor: '#b45309' }}
              >
                {startingExam ? 'Đang tạo đề thi...' : `🚀 Bắt Đầu Làm Bài Kiểm Tra (${examInfo?.gioiHanPhut || 45} Phút)`}
              </button>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#f8fafc', marginBottom: '12px' }}>
                DANH SÁCH 3 BÀI THI CỦA PHIÊN:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {(examSession.selectedProblemIds || []).map((pId: string, idx: number) => (
                  <div
                    key={pId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '12px 18px',
                      background: 'var(--bg-app)',
                      borderRadius: '8px',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: '#fbbf24', fontSize: '0.88rem' }}>
                        Bài #{idx + 1}:
                      </span>{' '}
                      <span style={{ color: '#f8fafc', fontWeight: 600, fontSize: '0.9rem' }}>
                        {pId}
                      </span>
                    </div>

                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => onSelectProblem && onSelectProblem({ id: pId, code: pId, title: `Bài thi #${idx + 1}` } as any, `Kiểm tra - ${topicTitle}`)}
                      style={{ padding: '4px 14px', fontSize: '0.78rem', fontWeight: 600 }}
                    >
                      Làm Bài
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODAL XÁC NHẬN BẮT ĐẦU BÀI KIỂM TRA */}
      {showExamConfirmModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.75)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
        }}>
          <div className="glass-card" style={{
            maxWidth: '520px',
            width: '90%',
            padding: '24px',
            borderRadius: '12px',
            border: '1px solid var(--border-medium)',
            background: 'var(--bg-surface)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <Trophy size={24} color="#fbbf24" />
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-main)' }}>
                Xác Nhận Bắt Đầu Bài Kiểm Tra Cuối Chủ Đề
              </h3>
            </div>

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.6, marginBottom: '16px' }}>
              Bạn chuẩn bị bắt đầu phiên kiểm tra đánh giá năng lực độc lập cho chủ đề <strong>{topicTitle}</strong>.
            </p>

            <div style={{ background: 'var(--bg-app)', padding: '14px 18px', borderRadius: '8px', border: '1px solid var(--border-subtle)', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.86rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Số lượng bài tập:</span>
                <strong style={{ color: 'var(--text-main)' }}>3 bài tập ngẫu nhiên</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Thời gian làm bài:</span>
                <strong style={{ color: '#38bdf8' }}>{examInfo?.gioiHanPhut || 45} phút</strong>
              </div>
            </div>

            <div style={{
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              padding: '12px 16px',
              borderRadius: '8px',
              marginBottom: '20px',
              color: '#f87171',
              fontSize: '0.84rem',
              lineHeight: 1.5
            }}>
              <strong>⚠️ CẢNH BÁO QUAN TRỌNG:</strong>
              <ul style={{ margin: '6px 0 0 0', paddingLeft: '18px' }}>
                <li>Đồng hồ đếm ngược sẽ chạy liên tục và <strong>KHÔNG THỂ TẠM DỪNG</strong> một khi đã bắt đầu.</li>
                <li>Hết giờ, hệ thống sẽ tự động khóa nộp bài và tính điểm vào chỉ số Đạt Chuẩn (Mastery).</li>
              </ul>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                className="btn btn-outline"
                onClick={() => setShowExamConfirmModal(false)}
                style={{ padding: '8px 18px', fontWeight: 600 }}
              >
                Hủy / Xem lại bài
              </button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  setShowExamConfirmModal(false);
                  handleStartExam();
                }}
                disabled={startingExam}
                style={{
                  padding: '8px 20px',
                  fontWeight: 600,
                  background: '#d97706',
                  borderColor: '#b45309'
                }}
              >
                {startingExam ? 'Đang tạo đề thi...' : 'Tôi Đã Sẵn Sàng — Bắt Đầu Ngay'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
