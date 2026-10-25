import { AntiRoteTopicDetail } from '../../components/AntiRoteTopicDetail';
import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { 
  RoadmapStudentProgressResponse, 
  RoadmapLesson, 
  RoadmapExercise, 
  RoadmapTopic,
  Problem 
} from '../../types';
import { 
  Compass, 
  CheckCircle2, 
  Circle, 
  ChevronRight, 
  ChevronDown, 
  ChevronUp, 
  Award, 
  BookOpen, 
  Sparkles, 
  Flame, 
  ArrowRight,
  Target,
  Trophy,
  Code2,
  Terminal,
  Cpu,
  Layers,
  Search,
  Filter,
  Lock,
  Unlock,
  Play,
  Check,
  Copy,
  AlertCircle,
  HelpCircle,
  Clock,
  ExternalLink,
  X,
  Zap,
  BookmarkCheck
} from 'lucide-react';
import { MathText } from '../../components/MathText';

interface Props {
  onSelectProblem?: (problem: Problem, sourcePath?: string) => void;
}

export const RoadmapView: React.FC<Props> = ({ onSelectProblem }) => {
  const { user } = useAuth();
  const { serverUrl } = useNetwork();

  // Progress and curriculum data
  const [progressData, setProgressData] = useState<RoadmapStudentProgressResponse | null>(() => {
    try {
      const cached = sessionStorage.getItem('chaucaojudge_roadmap_progress');
      if (cached) return JSON.parse(cached);
    } catch {}
    return null;
  });
  const [legacyTopics, setLegacyTopics] = useState<RoadmapTopic[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem('chaucaojudge_roadmap_progress');
    } catch { return true; }
  });

  // Active view & filters
  const [viewMode, setViewMode] = useState<'curriculum' | 'topics'>('curriculum');
  const [selectedStageId, setSelectedStageId] = useState<string>('stage-1');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWeek, setFilterWeek] = useState<number | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | 'MUST' | 'NICE_TO_HAVE'>('all');

  // Modal / Detail state for Theory & Worked Example
  const [activeModalLesson, setActiveModalLesson] = useState<RoadmapLesson | null>(null);
  const [markingRead, setMarkingRead] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Anti-Rote State (Reviews today & Topic toggles)
  const [todayReviews, setTodayReviews] = useState<any[]>([]);
  const [antiRoteConfig, setAntiRoteConfig] = useState<any>(null);

  // Legacy topics expansion state
  const [expandedLegacyTopicId, setExpandedLegacyTopicId] = useState<string | null>(null);

  useEffect(() => {
    fetchAllData();
  }, [serverUrl, user?.id]);

  const fetchAllData = async () => {
    try {
      // High-speed path: fetch progress immediately without blocking on other endpoints
      const [resProgress, resReviews, resConfig] = await Promise.all([
        apiFetch(`${serverUrl}/api/roadmap/progress`),
        apiFetch(`${serverUrl}/api/anti-rote/reviews/today`).catch(() => null),
        apiFetch(`${serverUrl}/api/anti-rote/config`).catch(() => null)
      ]);

      if (resProgress.ok) {
        const prog: RoadmapStudentProgressResponse = await resProgress.json();
        setProgressData(prog);
        try { sessionStorage.setItem('chaucaojudge_roadmap_progress', JSON.stringify(prog)); } catch {}
        if (prog.summary?.currentStageId) {
          setSelectedStageId(prog.summary.currentStageId);
        } else if (prog.stages?.length > 0) {
          setSelectedStageId(prog.stages[0].id);
        }
      }

      if (resReviews && resReviews.ok) {
        setTodayReviews(await resReviews.json());
      }
      if (resConfig && resConfig.ok) {
        setAntiRoteConfig(await resConfig.json());
      }
    } catch (err) {
      console.error('Failed to load roadmap progress:', err);
    } finally {
      setLoading(false);
    }
  };

  // Lazy-load legacy topics only if student switches to 'topics' view
  useEffect(() => {
    if (viewMode === 'topics' && legacyTopics.length === 0) {
      apiFetch(`${serverUrl}/api/roadmap`).then(async res => {
        if (res.ok) {
          const topicsData = await res.json();
          setLegacyTopics(topicsData);
          if (topicsData.length > 0 && !expandedLegacyTopicId) {
            setExpandedLegacyTopicId(topicsData[0].id);
          }
        }
      }).catch(console.error);
    }
  }, [viewMode, serverUrl]);

  // Active Stage object
  const activeStage = useMemo(() => {
    if (!progressData?.stages) return null;
    return progressData.stages.find(s => s.id === selectedStageId) || progressData.stages[0];
  }, [progressData, selectedStageId]);

  // Lessons belonging to active stage
  const stageLessons = useMemo(() => {
    if (!progressData?.lessons || !activeStage) return [];
    return progressData.lessons.filter(l => l.stageId === activeStage.id);
  }, [progressData, activeStage]);

  // Distinct weeks in active stage
  const stageWeeks = useMemo(() => {
    const set = new Set<number>();
    stageLessons.forEach(l => {
      if (l.week) set.add(l.week);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [stageLessons]);

  // Filtered lessons
  const filteredLessons = useMemo(() => {
    return stageLessons.filter(l => {
      const matchWeek = filterWeek === 'all' || l.week === filterWeek;
      const matchPriority = filterPriority === 'all' || l.priority === filterPriority;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch = !q ||
        l.title.toLowerCase().includes(q) ||
        (l.exercises || []).some(e => e.code.toLowerCase().includes(q) || e.title.toLowerCase().includes(q)) ||
        (l.newSkills || []).some(s => s.toLowerCase().includes(q));
      return matchWeek && matchPriority && matchSearch;
    });
  }, [stageLessons, filterWeek, filterPriority, searchQuery]);

  // Handle starting a practice exercise
  const handleStartExercise = async (exercise: { code: string; title?: string }) => {
    const targetCode = (exercise.code || '').trim();
    let fullProb = problems.find(p => 
      (p.code || '').trim().toLowerCase() === targetCode.toLowerCase() ||
      p.id.toLowerCase() === targetCode.toLowerCase()
    );

    // Fast on-demand fetch if problem not yet loaded in memory
    if (!fullProb) {
      try {
        const res = await apiFetch(`${serverUrl}/api/problems/${encodeURIComponent(targetCode)}`);
        if (res.ok) {
          fullProb = await res.json();
          setProblems(prev => [...prev, fullProb!]);
        }
      } catch (e) {
        console.error('Error fetching problem details:', e);
      }
    }

    if (fullProb && onSelectProblem) {
      if (activeModalLesson) setActiveModalLesson(null);
      try {
        sessionStorage.setItem('schooljudge_problem_source', '/roadmap');
      } catch {}
      onSelectProblem(fullProb, '/roadmap');
    } else {
      alert(`Bài tập [${exercise.code}] hiện chưa có sẵn trong danh mục đề bài.`);
    }
  };

  // Mark lesson as read/understood
  const handleToggleLessonRead = async (lesson: RoadmapLesson) => {
    try {
      setMarkingRead(true);
      const nextReadStatus = !lesson.isReadMarked;
      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons/${lesson.id}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead: nextReadStatus, userId: user?.id })
      });

      if (res.ok) {
        // Refresh progress
        const updatedRes = await apiFetch(`${serverUrl}/api/roadmap/progress`);
        if (updatedRes.ok) {
          const updatedData = await updatedRes.json();
          setProgressData(updatedData);
          if (activeModalLesson?.id === lesson.id) {
            const updatedActive = updatedData.lessons?.find((l: RoadmapLesson) => l.id === lesson.id);
            if (updatedActive) setActiveModalLesson(updatedActive);
          }
        }
      }
    } catch (e) {
      console.error('Error toggling read status:', e);
    } finally {
      setMarkingRead(false);
    }
  };

  // Helper check if topic has Anti-Rote enabled
  const isTopicAntiRote = (tId: string) => {
    if (!tId) return false;
    if (antiRoteConfig?.topic_anti_rote_enabled?.[tId] !== undefined) {
      return !!antiRoteConfig.topic_anti_rote_enabled[tId];
    }
    const defaultEnabled = [
      'topic-1', 'topic-2', 'topic-3', 'topic-4', 'topic-5',
      'topic-6', 'topic-7', 'topic-8', 'topic-9', 'topic-10', 'topic-11'
    ];
    return defaultEnabled.includes(tId);
  };

  // Rank title and color helper
  const rankInfo = useMemo(() => {
    const percent = progressData?.summary?.overallProgressPercent || 0;
    if (percent >= 90) return { title: 'Bậc Thầy Olympic (Grandmaster)', color: 'var(--accent-amber)' };
    if (percent >= 60) return { title: 'Cao Thủ Thuật Toán (Expert)', color: '#c084fc' };
    if (percent >= 30) return { title: 'Chiến Binh Code (Warrior)', color: 'var(--accent-cyan)' };
    if (percent > 0) return { title: 'Tập Sự C++ (Apprentice)', color: 'var(--accent-emerald)' };
    return { title: 'Người Mới Bắt Đầu', color: 'var(--text-secondary)' };
  }, [progressData]);

  // Copy code helper
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      {/* ── Top Header Bar ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'rgba(56, 189, 248, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-cyan)'
            }}>
              <Compass size={22} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              Lộ Trình Thuật Toán & Lập Trình Thi Đấu C++17
            </h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: '4px 0 0 48px' }}>
            Chương trình huấn luyện 26 tuần (6 tháng) từ con số 0 đến Học sinh giỏi / Tin học trẻ / Olympic Tin học
          </p>
        </div>

        {/* View Switcher: 9 Stages vs Legacy Topics */}
        <div style={{ display: 'flex', background: 'var(--bg-surface-elevated)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
          <button
            onClick={() => setViewMode('curriculum')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: viewMode === 'curriculum' ? 'var(--primary)' : 'transparent',
              color: viewMode === 'curriculum' ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.15s ease'
            }}
          >
            Lộ Trình 9 Giai Đoạn
          </button>
          <button
            onClick={() => setViewMode('topics')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: viewMode === 'topics' ? 'var(--primary)' : 'transparent',
              color: viewMode === 'topics' ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.15s ease'
            }}
          >
            Chủ Đề Tự Do
          </button>
        </div>
      </div>

      {/* ── Banner: CẦN ÔN HÔM NAY (SPACED REVIEW) ── */}
      {todayReviews && todayReviews.length > 0 && (
        <div 
          className="glass-card" 
          style={{ 
            marginBottom: '20px', 
            padding: '16px 20px', 
            borderLeft: '5px solid #f59e0b', 
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.12) 0%, rgba(30, 41, 59, 0.7) 100%)' 
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '8px',
                background: 'rgba(245, 158, 11, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fbbf24'
              }}>
                <Clock size={20} />
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#fbbf24' }}>
                  HÔM NAY CÓ {todayReviews.length} BÀI ÔN TẬP ĐẾN HẠN (SPACED REVIEW)
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Ôn tập ngắt quãng đúng hạn để củng cố trí nhớ dài hạn và đưa điểm thành thạo của chủ đề lên ĐẠT CHUẨN!
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {todayReviews.map((rev: any) => (
                <button
                  key={rev.id}
                  className="btn btn-primary btn-sm"
                  style={{ background: '#d97706', borderColor: '#b45309', fontSize: '0.78rem', padding: '6px 14px', fontWeight: 700 }}
                  onClick={() => {
                    if (onSelectProblem) {
                      onSelectProblem({ id: rev.problemId, code: rev.problemCode || rev.problemId, title: rev.problemTitle || 'Bài ôn tập' } as any, `Ôn tập mốc +${rev.intervalDay} ngày`);
                    }
                  }}
                >
                  🚀 Ôn Mốc +${rev.intervalDay} Ngày: [{rev.problemCode || rev.problemId}]
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Hero KPI Banner ── */}
      <div 
        className="glass-card" 
        style={{ 
          padding: '20px 24px', 
          marginBottom: '20px', 
          background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.8) 0%, rgba(15, 23, 42, 0.95) 100%)', 
          border: '1px solid rgba(56, 189, 248, 0.25)',
          borderRadius: 'var(--radius-lg)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '20px' }}>
          {/* Left stats */}
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              TIẾN ĐỘ CHINH PHỤC LỘ TRÌNH C++
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '14px', marginTop: '6px' }}>
              <span style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
                {progressData?.summary?.completedLessonsCount || 0} 
                <span style={{ fontSize: '1.05rem', color: 'var(--text-muted)', fontWeight: 600 }}> / {progressData?.summary?.totalLessons || 168} Bài</span>
              </span>
              <span style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--accent-emerald)' }}>
                ({progressData?.summary?.overallProgressPercent || 0}%)
              </span>
            </div>
            
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '8px', flexWrap: 'wrap', fontSize: '0.84rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Award size={16} style={{ color: rankInfo.color }} />
                <span style={{ color: 'var(--text-secondary)' }}>Danh hiệu:</span>
                <strong style={{ color: rankInfo.color }}>{rankInfo.title}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Zap size={15} color="var(--accent-amber)" />
                <span style={{ color: 'var(--text-secondary)' }}>Kỹ năng làm chủ:</span>
                <strong style={{ color: 'var(--accent-amber)' }}>
                  {progressData?.summary?.masteredSkillsCount || 0} / {progressData?.summary?.totalSkillsCount || 42}
                </strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Trophy size={15} color="var(--accent-cyan)" />
                <span style={{ color: 'var(--text-secondary)' }}>Giai đoạn đạt:</span>
                <strong style={{ color: 'var(--accent-cyan)' }}>
                  {progressData?.summary?.passedStagesCount || 0} / {progressData?.summary?.totalStages || 9}
                </strong>
              </div>
            </div>
          </div>

          {/* Right progress meter */}
          <div style={{ width: '300px', maxWidth: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
              <span>Hoàn thành giáo trình</span>
              <span style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{progressData?.summary?.overallProgressPercent || 0}%</span>
            </div>
            <div style={{ width: '100%', height: '10px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '999px', overflow: 'hidden' }}>
              <div 
                style={{ 
                  height: '100%', 
                  width: `${progressData?.summary?.overallProgressPercent || 0}%`, 
                  background: 'linear-gradient(90deg, var(--accent-cyan), var(--accent-emerald))', 
                  borderRadius: '999px',
                  transition: 'width 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
                }} 
              />
            </div>
            <div style={{ marginTop: '8px', fontSize: '0.74rem', color: 'var(--text-muted)', textAlign: 'right' }}>
              Giai đoạn đang học: <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{progressData?.summary?.currentStageTitle || 'Stage 1'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Smart Recommendation (Next Up) ── */}
      {viewMode === 'curriculum' && progressData?.recommendations?.nextUp && (
        <div 
          className="glass-card" 
          style={{ 
            padding: '14px 20px', 
            marginBottom: '20px', 
            background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.12) 0%, rgba(30, 41, 59, 0.6) 100%)', 
            border: '1px solid rgba(56, 189, 248, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff'
            }}>
              <Flame size={18} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  GỢI Ý BÀI HỌC TIẾP THEO
                </span>
                <span className="badge diff-tag-easy" style={{ fontSize: '0.7rem' }}>
                  {progressData.recommendations.nextUp.estimatedMinutes} phút
                </span>
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-main)', marginTop: '2px' }}>
                {progressData.recommendations.nextUp.title}
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 400, marginLeft: '8px' }}>
                  ({progressData.recommendations.nextUp.reason})
                </span>
              </div>
            </div>
          </div>

          <button 
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
            onClick={() => {
              if (progressData.recommendations.nextUp?.stageId) {
                setSelectedStageId(progressData.recommendations.nextUp.stageId);
                const targetLesson = progressData.lessons.find(l => l.id === progressData.recommendations.nextUp?.lessonId);
                if (targetLesson) {
                  setActiveModalLesson(targetLesson);
                }
              }
            }}
          >
            Học Ngay <ArrowRight size={14} />
          </button>
        </div>
      )}

      {/* ── CURRICULUM VIEW (9 STAGES) ── */}
      {viewMode === 'curriculum' ? (
        <div>
          {/* Stage Selector Tabs */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '20px' }}>
            {progressData?.stages.map((stg, idx) => {
              const isSelected = stg.id === selectedStageId;
              const isPassed = stg.isPassed;
              const isCurrent = progressData?.summary?.currentStageId === stg.id;

              return (
                <button
                  key={stg.id}
                  onClick={() => setSelectedStageId(stg.id)}
                  style={{
                    flex: '0 0 auto',
                    minWidth: '150px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected 
                      ? '1.5px solid var(--accent-cyan)' 
                      : isPassed 
                      ? '1px solid rgba(34, 197, 94, 0.4)'
                      : '1px solid var(--border-subtle)',
                    background: isSelected 
                      ? 'rgba(56, 189, 248, 0.12)' 
                      : 'var(--bg-surface-elevated)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.72rem', color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)', fontWeight: 800 }}>
                      GIAI ĐOẠN {idx + 1}
                    </span>
                    {isPassed ? (
                      <CheckCircle2 size={14} color="var(--accent-emerald)" />
                    ) : isCurrent ? (
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-cyan)' }} />
                    ) : null}
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: isSelected ? 'var(--text-main)' : 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {stg.title.replace(/^Stage \d+:\s*/, '')}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {stg.weekRange} ({stg.estimatedHours}h)
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Stage Details */}
          {activeStage && (
            <div 
              className="glass-panel" 
              style={{ 
                borderRadius: 'var(--radius-lg)', 
                border: '1px solid var(--border-medium)', 
                padding: '20px', 
                marginBottom: '20px',
                background: 'var(--bg-surface)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                      {activeStage.title}
                    </h3>
                    <span className="badge diff-tag-medium" style={{ fontSize: '0.74rem' }}>
                      {activeStage.monthRange} • {activeStage.weekRange}
                    </span>
                    {activeStage.isPassed && (
                      <span className="badge diff-tag-easy" style={{ fontSize: '0.74rem' }}>
                        ✓ Đã Vượt Qua Checkpoint
                      </span>
                    )}
                  </div>
                  <div style={{ marginTop: '8px', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--text-main)' }}>Mục tiêu:</strong> {activeStage.goal}
                  </div>
                  <div style={{ marginTop: '4px', fontSize: '0.84rem', color: 'var(--accent-cyan)', lineHeight: 1.5 }}>
                    <strong>Chuẩn đầu ra:</strong> {activeStage.skillGained}
                  </div>
                </div>

                <div style={{ textAlign: 'right', minWidth: '130px' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Tiến độ giai đoạn</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 800, color: activeStage.isPassed ? 'var(--accent-emerald)' : 'var(--accent-cyan)' }}>
                    {activeStage.completedLessonsCount || 0} / {activeStage.totalLessonsCount || stageLessons.length} Bài
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Đạt: {activeStage.lessonCompletionPercent || 0}%
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Filter & Search Bar */}
          <div 
            className="glass-card" 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between', 
              padding: '12px 18px', 
              marginBottom: '20px', 
              flexWrap: 'wrap', 
              gap: '12px' 
            }}
          >
            <div style={{ position: 'relative', width: '280px' }}>
              <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="text"
                className="input-field"
                placeholder="Tìm bài học, mã bài tập, kỹ năng..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '34px', fontSize: '0.84rem' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Week filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Tuần:</span>
                <button
                  onClick={() => setFilterWeek('all')}
                  style={{
                    background: filterWeek === 'all' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                    color: filterWeek === 'all' ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    padding: '3px 10px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Tất cả
                </button>
                {stageWeeks.map(w => (
                  <button
                    key={w}
                    onClick={() => setFilterWeek(w)}
                    style={{
                      background: filterWeek === w ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                      color: filterWeek === w ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '3px 10px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Tuần {w}
                  </button>
                ))}
              </div>

              {/* Priority filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Độ ưu tiên:</span>
                {[
                  { key: 'all', label: 'Tất cả' },
                  { key: 'MUST', label: 'Bắt buộc' },
                  { key: 'NICE_TO_HAVE', label: 'Mở rộng' }
                ].map(p => (
                  <button
                    key={p.key}
                    onClick={() => setFilterPriority(p.key as any)}
                    style={{
                      background: filterPriority === p.key ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                      color: filterPriority === p.key ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '3px 10px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lessons Grid / List */}
          {filteredLessons.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Không có bài học nào phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '30px' }}>
              {filteredLessons.map((lesson, idx) => {
                const isPassed = lesson.isCompleted;
                const isRead = lesson.isReadMarked;
                const exercises = lesson.exercises || [];

                return (
                  <div
                    key={lesson.id}
                    className="glass-panel"
                    style={{
                      borderRadius: 'var(--radius-md)',
                      border: isPassed 
                        ? '1px solid rgba(34, 197, 94, 0.4)' 
                        : '1px solid var(--border-subtle)',
                      padding: '16px 20px',
                      background: 'var(--bg-surface)',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                      {/* Left: lesson info */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '8px',
                          background: isPassed ? 'rgba(34, 197, 94, 0.18)' : 'rgba(56, 189, 248, 0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: isPassed ? 'var(--accent-emerald)' : 'var(--accent-cyan)',
                          fontWeight: 800,
                          fontSize: '0.85rem'
                        }}>
                          {isPassed ? <CheckCircle2 size={18} /> : (lesson.order || idx + 1)}
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <h4 style={{ fontSize: '0.96rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                              {lesson.title}
                            </h4>
                            <span className="badge diff-tag-medium" style={{ fontSize: '0.7rem' }}>
                              Tuần {lesson.week}
                            </span>
                            <span className={`badge ${lesson.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.7rem' }}>
                              {lesson.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '3px' }}>
                              <Clock size={12} /> {lesson.estimatedMinutes}p
                            </span>
                          </div>

                          {/* Skill tags */}
                          {lesson.newSkills && lesson.newSkills.length > 0 && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                              {lesson.newSkills.map(sk => (
                                <span 
                                  key={sk} 
                                  style={{ 
                                    fontSize: '0.7rem', 
                                    color: 'var(--accent-cyan)', 
                                    background: 'rgba(56, 189, 248, 0.08)', 
                                    padding: '2px 7px', 
                                    borderRadius: '4px' 
                                  }}
                                >
                                  #{sk}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {/* Theory modal button */}
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '0.78rem',
                            padding: '6px 12px',
                            borderColor: isRead ? 'rgba(34, 197, 94, 0.4)' : undefined
                          }}
                          onClick={() => setActiveModalLesson(lesson)}
                        >
                          <BookOpen size={14} color={isRead ? 'var(--accent-emerald)' : 'var(--accent-cyan)'} />
                          {isRead ? 'Xem Lý Thuyết (Đã đọc)' : 'Lý Thuyết & Ví Dụ'}
                        </button>
                      </div>
                    </div>

                    {/* Attached exercises */}
                    {exercises.length > 0 && (
                      <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '8px', textTransform: 'uppercase' }}>
                          Bài tập thực hành đính kèm:
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '10px' }}>
                          {exercises.map((ex, exIdx) => (
                            <div
                              key={ex.code || exIdx}
                              className="glass-card"
                              style={{
                                padding: '10px 14px',
                                borderLeft: ex.isPassed 
                                  ? '3.5px solid var(--accent-emerald)' 
                                  : (ex.userScore || 0) > 0 
                                  ? '3.5px solid var(--accent-amber)' 
                                  : '3.5px solid var(--border-medium)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: 'var(--bg-app)'
                              }}
                            >
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '0.84rem', color: 'var(--accent-cyan)' }}>
                                    {ex.code}
                                  </span>
                                  <span className={`badge ${
                                    ex.difficulty === 'Dễ' ? 'diff-tag-easy' : 
                                    ex.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'
                                  }`} style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                                    {ex.difficulty}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ex.title}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                {ex.isPassed ? (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--accent-emerald)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '3px' }}>
                                    <CheckCircle2 size={13} /> AC
                                  </span>
                                ) : (ex.userScore || 0) > 0 ? (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--accent-amber)', fontWeight: 700 }}>
                                    {ex.userScore}đ
                                  </span>
                                ) : null}

                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{
                                    padding: '3px 10px',
                                    fontSize: '0.76rem',
                                    background: ex.isPassed ? 'rgba(34, 197, 94, 0.2)' : 'var(--primary)',
                                    color: ex.isPassed ? 'var(--accent-emerald)' : '#fff',
                                    borderColor: ex.isPassed ? 'var(--accent-emerald)' : 'transparent'
                                  }}
                                  onClick={() => handleStartExercise(ex)}
                                >
                                  {ex.isPassed ? 'Luyện Lại' : 'Làm Bài'}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Stage Checkpoint Section ── */}
          {activeStage?.checkpointProblemIds && activeStage.checkpointProblemIds.length > 0 && (
            <div 
              className="glass-card" 
              style={{ 
                padding: '20px 24px', 
                borderRadius: 'var(--radius-lg)', 
                border: '1.5px solid rgba(234, 179, 8, 0.4)', 
                background: 'linear-gradient(135deg, rgba(30, 41, 59, 0.9) 0%, rgba(41, 37, 36, 0.7) 100%)',
                marginBottom: '30px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  background: 'rgba(234, 179, 8, 0.2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-amber)'
                }}>
                  <Trophy size={18} />
                </div>
                <div>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                    Bài Thi Đánh Giá Giai Đoạn (Stage Checkpoint)
                  </h4>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Hoàn thành 3 bài toán tổng hợp độc lập không gợi ý cú pháp. Cần đạt tối thiểu {activeStage.passScore || 70}% để vượt qua giai đoạn.
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px', marginTop: '14px' }}>
                {activeStage.checkpointProblemIds.map((cpCode, cpIdx) => {
                  const prob = problems.find(p => p.code?.toUpperCase() === cpCode.toUpperCase());
                  return (
                    <div 
                      key={cpCode} 
                      className="glass-card" 
                      style={{ 
                        padding: '12px 16px', 
                        background: 'var(--bg-app)', 
                        border: '1px solid var(--border-medium)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '0.86rem', color: 'var(--accent-amber)' }}>
                            {cpCode}
                          </span>
                          <span className="badge diff-tag-medium" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                            Checkpoint #{cpIdx + 1}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '3px' }}>
                          {prob?.title || `Bài thi tổng hợp ${cpCode}`}
                        </div>
                      </div>

                      <button
                        className="btn btn-primary btn-sm"
                        style={{ padding: '4px 12px', fontSize: '0.78rem', background: 'var(--accent-amber)', color: '#000', fontWeight: 700 }}
                        onClick={() => handleStartExercise({ code: cpCode, title: prob?.title })}
                      >
                        Thi Ngay
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ── LEGACY TOPICS VIEW (ACCORDION) ── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {legacyTopics.map((topic) => {
            const isExpanded = expandedLegacyTopicId === topic.id;
            const isCompleted = (topic.total || 0) > 0 && topic.completed === topic.total;
            const exercises = topic.exercises || [];

            return (
              <div 
                key={topic.id}
                className="glass-panel"
                style={{ 
                  borderRadius: 'var(--radius-md)', 
                  border: isCompleted 
                    ? '1px solid rgba(34, 197, 94, 0.4)' 
                    : isExpanded 
                    ? '1px solid rgba(56, 189, 248, 0.4)' 
                    : '1px solid var(--border-subtle)',
                  overflow: 'hidden'
                }}
              >
                <div 
                  onClick={() => setExpandedLegacyTopicId(isExpanded ? null : topic.id)}
                  style={{ 
                    padding: '16px 20px', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    background: isExpanded ? 'var(--bg-surface-elevated)' : 'transparent',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{ 
                      width: '36px', 
                      height: '36px', 
                      borderRadius: '8px', 
                      background: isCompleted ? 'rgba(34, 197, 94, 0.18)' : 'rgba(56, 189, 248, 0.12)', 
                      display: 'flex', 
                      alignItems: 'center', 
                      justifyContent: 'center',
                      color: isCompleted ? 'var(--accent-emerald)' : 'var(--accent-cyan)'
                    }}>
                      {isCompleted ? <CheckCircle2 size={20} /> : <Code2 size={20} />}
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                          {topic.title}
                        </h3>
                        <span className={`badge ${
                          topic.level === 'Cơ bản' ? 'diff-tag-easy' : 
                          topic.level === 'Trung cấp' ? 'diff-tag-medium' : 'diff-tag-hard'
                        }`}>
                          {topic.level}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {topic.description}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ 
                        fontSize: '0.82rem', 
                        fontWeight: 700, 
                        color: isCompleted ? 'var(--accent-emerald)' : 'var(--accent-cyan)' 
                      }}>
                        {topic.completed || 0} / {topic.total || exercises.length} Bài
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-app)' }}>
                    {isTopicAntiRote(topic.id) ? (
                      <AntiRoteTopicDetail
                        topicId={topic.id}
                        topicTitle={topic.title}
                        onSelectProblem={(prob, pTitle) => {
                          const matched = problems.find(p => p.id === prob.id || p.code === prob.code);
                          if (matched && onSelectProblem) onSelectProblem(matched, pTitle);
                          else if (onSelectProblem) onSelectProblem(prob, pTitle);
                        }}
                        serverUrl={serverUrl}
                      />
                    ) : (
                      <>
                        {topic.guide && (
                          <div style={{ 
                            marginBottom: '16px', 
                            padding: '14px 18px', 
                            borderRadius: '10px', 
                            background: 'rgba(56, 189, 248, 0.06)', 
                            border: '1px solid rgba(56, 189, 248, 0.22)' 
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-cyan)', fontWeight: 700, fontSize: '0.88rem' }}>
                              <BookOpen size={16} /> Hướng Dẫn & Lý Thuyết Trọng Tâm
                            </div>
                            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                              {topic.guide}
                            </div>
                          </div>
                        )}

                        {exercises.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                            Chủ đề này chưa có bài tập đính kèm.
                          </div>
                        ) : (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                            {exercises.map((ex, exIdx) => (
                              <div 
                                key={ex.code || exIdx}
                                className="glass-card"
                                style={{ 
                                  padding: '12px 14px', 
                                  borderLeft: ex.isPassed ? '4px solid var(--accent-emerald)' : '4px solid var(--border-medium)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  background: 'var(--bg-surface)'
                                }}
                              >
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '0.86rem', color: 'var(--accent-cyan)' }}>
                                      {ex.code}
                                    </span>
                                    <span className="badge diff-tag-easy" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                                      {ex.difficulty}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                                    {ex.title}
                                  </div>
                                </div>

                                <button 
                                  className="btn btn-primary btn-sm"
                                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                                  onClick={() => handleStartExercise(ex)}
                                >
                                  Làm Bài
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Theory & Worked Example Modal ── */}
      {activeModalLesson && (
        <div 
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(5px)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => setActiveModalLesson(null)}
        >
          <div 
            className="glass-panel"
            style={{
              width: '840px',
              maxWidth: '95vw',
              maxHeight: '90vh',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface-elevated)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.5)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ 
              padding: '16px 24px', 
              borderBottom: '1px solid var(--border-subtle)', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              background: 'var(--bg-surface)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                    Tuần {activeModalLesson.week}
                  </span>
                  <span className={`badge ${activeModalLesson.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.72rem' }}>
                    {activeModalLesson.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
                  </span>
                </div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '4px 0 0 0', color: 'var(--text-main)' }}>
                  {activeModalLesson.title}
                </h3>
              </div>

              <button 
                onClick={() => setActiveModalLesson(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
              {/* Section 1: Theory Note */}
              <div style={{ marginBottom: '22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--accent-cyan)', fontWeight: 800, fontSize: '0.92rem' }}>
                  <BookOpen size={18} /> Lý Thuyết Trọng Tâm
                </div>
                <div style={{ 
                  background: 'var(--bg-app)', 
                  border: '1px solid var(--border-subtle)', 
                  borderRadius: 'var(--radius-md)', 
                  padding: '16px', 
                  fontSize: '0.86rem', 
                  lineHeight: 1.6, 
                  color: 'var(--text-secondary)',
                  fontFamily: 'inherit'
                }}>
                  <MathText content={activeModalLesson.theoryNote || activeModalLesson.shortTheoryNote} />
                </div>
              </div>

              {/* Section 2: Worked Example */}
              {activeModalLesson.workedExample && (
                <div style={{ marginBottom: '22px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--accent-emerald)', fontWeight: 800, fontSize: '0.92rem' }}>
                    <Code2 size={18} /> Ví Dụ Mẫu & Lời Giải Hoàn Chỉnh
                  </div>

                  <div style={{ 
                    background: 'var(--bg-app)', 
                    border: '1px solid var(--border-subtle)', 
                    borderRadius: 'var(--radius-md)', 
                    padding: '16px' 
                  }}>
                    {/* Problem Statement */}
                    <div style={{ marginBottom: '12px' }}>
                      <strong style={{ color: 'var(--text-main)', fontSize: '0.86rem' }}>Đề bài ví dụ:</strong>
                      <div style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                        <MathText content={activeModalLesson.workedExample.statement} />
                      </div>
                    </div>

                    {/* Sample IO */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div>
                        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)' }}>INPUT MẪU:</span>
                        <pre style={{ 
                          background: 'rgba(0,0,0,0.3)', 
                          padding: '8px 12px', 
                          borderRadius: '6px', 
                          fontSize: '0.82rem', 
                          fontFamily: 'var(--font-mono)',
                          margin: '4px 0 0 0',
                          color: 'var(--accent-cyan)'
                        }}>
                          {activeModalLesson.workedExample.sampleInput}
                        </pre>
                      </div>
                      <div>
                        <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)' }}>OUTPUT MẪU:</span>
                        <pre style={{ 
                          background: 'rgba(0,0,0,0.3)', 
                          padding: '8px 12px', 
                          borderRadius: '6px', 
                          fontSize: '0.82rem', 
                          fontFamily: 'var(--font-mono)',
                          margin: '4px 0 0 0',
                          color: 'var(--accent-emerald)'
                        }}>
                          {activeModalLesson.workedExample.sampleOutput}
                        </pre>
                      </div>
                    </div>

                    {/* Solution Code */}
                    <div style={{ marginBottom: '14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)' }}>MÃ NGUỒN C++17 CHUẨN:</span>
                        <button
                          onClick={() => handleCopyCode(activeModalLesson.workedExample.solutionCode)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: copiedCode ? 'var(--accent-emerald)' : 'var(--text-secondary)',
                            fontSize: '0.74rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            cursor: 'pointer'
                          }}
                        >
                          {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                          {copiedCode ? 'Đã sao chép!' : 'Sao chép mã'}
                        </button>
                      </div>
                      <pre style={{ 
                        background: '#0d1117', 
                        padding: '12px 14px', 
                        borderRadius: '8px', 
                        fontSize: '0.82rem', 
                        fontFamily: 'var(--font-mono)', 
                        lineHeight: 1.5, 
                        color: '#e6edf3',
                        overflowX: 'auto',
                        border: '1px solid rgba(255,255,255,0.08)'
                      }}>
                        {activeModalLesson.workedExample.solutionCode}
                      </pre>
                    </div>

                    {/* Step by step explanation */}
                    {activeModalLesson.workedExample.explanationSteps && activeModalLesson.workedExample.explanationSteps.length > 0 && (
                      <div>
                        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)' }}>CÁC BƯỚC TƯ DUY GIẢI THUẬT:</span>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                          {activeModalLesson.workedExample.explanationSteps.map((step, sIdx) => (
                            <div key={sIdx} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                              <span style={{ color: 'var(--accent-cyan)', fontWeight: 800 }}>•</span>
                              <MathText content={step} style={{ display: 'inline', flex: 1 }} />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Section 3: Hints */}
              {activeModalLesson.hints && activeModalLesson.hints.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-amber)', fontWeight: 800, fontSize: '0.88rem' }}>
                    <HelpCircle size={16} /> Gợi Ý Tư Duy Làm Bài
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {activeModalLesson.hints.map((hint, hIdx) => (
                      <div key={hIdx} style={{ 
                        fontSize: '0.82rem', 
                        color: 'var(--text-secondary)', 
                        background: 'rgba(234, 179, 8, 0.06)', 
                        border: '1px solid rgba(234, 179, 8, 0.2)',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '6px'
                      }}>
                        <span>💡</span>
                        <MathText content={hint} style={{ display: 'inline', flex: 1 }} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{ 
              padding: '14px 24px', 
              borderTop: '1px solid var(--border-subtle)', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between',
              background: 'var(--bg-surface)'
            }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => handleToggleLessonRead(activeModalLesson)}
                disabled={markingRead}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderColor: activeModalLesson.isReadMarked ? 'var(--accent-emerald)' : undefined,
                  color: activeModalLesson.isReadMarked ? 'var(--accent-emerald)' : 'var(--text-main)'
                }}
              >
                <BookmarkCheck size={16} />
                {activeModalLesson.isReadMarked ? 'Đã Hiểu Bài Này ✓' : 'Đánh Dấu Đã Hiểu'}
              </button>

              <div style={{ display: 'flex', gap: '10px' }}>
                {activeModalLesson.exercises && activeModalLesson.exercises.length > 0 && (
                  <button
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    onClick={() => {
                      if (activeModalLesson.exercises?.[0]) {
                        handleStartExercise(activeModalLesson.exercises[0]);
                      }
                    }}
                  >
                    Làm Bài Tập Thực Hành <ArrowRight size={14} />
                  </button>
                )}
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveModalLesson(null)}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
