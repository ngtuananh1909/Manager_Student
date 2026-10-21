import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../../lib/api';
import { 
  RoadmapStage, 
  RoadmapLesson, 
  RoadmapTopic, 
  RoadmapClassMatrixResponse,
  Problem 
} from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { MathText } from '../../components/MathText';
import { 
  Compass, 
  Plus, 
  Trash2, 
  Edit3, 
  Save, 
  X, 
  Layers, 
  ArrowUp, 
  ArrowDown, 
  CheckCircle2, 
  Search, 
  Filter, 
  Check, 
  BookOpen, 
  Code2, 
  Trophy, 
  Clock, 
  Users, 
  Target, 
  Flame, 
  Sparkles,
  ChevronRight,
  ExternalLink,
  Award
} from 'lucide-react';

export const RoadmapManager: React.FC = () => {
  const { serverUrl } = useNetwork();

  // Tab mode
  const [activeTab, setActiveTab] = useState<'curriculum' | 'matrix' | 'topics'>('curriculum');
  const [loading, setLoading] = useState(true);

  // 1. Curriculum State
  const [stages, setStages] = useState<RoadmapStage[]>([]);
  const [selectedStageId, setSelectedStageId] = useState<string>('stage-1');
  const [lessons, setLessons] = useState<RoadmapLesson[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);

  // Search & filter for curriculum lessons
  const [lessonSearch, setLessonSearch] = useState('');
  const [filterWeek, setFilterWeek] = useState<number | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | 'MUST' | 'NICE_TO_HAVE'>('all');

  // Stage edit modal
  const [isStageModalOpen, setIsStageModalOpen] = useState(false);
  const [stageForm, setStageForm] = useState<Partial<RoadmapStage>>({});

  // Lesson create/edit modal
  const [isLessonModalOpen, setIsLessonModalOpen] = useState(false);
  const [lessonForm, setLessonForm] = useState<Partial<RoadmapLesson>>({});
  const [explanationStepInput, setExplanationStepInput] = useState('');
  const [hintInput, setHintInput] = useState('');

  // Problem assign modal (for lesson or topic)
  const [assignTarget, setAssignTarget] = useState<{ type: 'lesson' | 'topic' | 'checkpoint'; id: string; title: string } | null>(null);
  const [selectedProblemCodes, setSelectedProblemCodes] = useState<string[]>([]);
  const [problemSearchQuery, setProblemSearchQuery] = useState('');

  // 2. Class Matrix State
  const [matrixData, setMatrixData] = useState<RoadmapClassMatrixResponse | null>(null);
  const [matrixLoading, setMatrixLoading] = useState(false);

  // 3. Legacy Topics State
  const [legacyTopics, setLegacyTopics] = useState<RoadmapTopic[]>([]);
  const [isTopicModalOpen, setIsTopicModalOpen] = useState(false);
  const [currentTopic, setCurrentTopic] = useState<Partial<RoadmapTopic>>({
    title: '',
    description: '',
    level: 'Cơ bản',
    order: 1,
    problemCodes: []
  });

  useEffect(() => {
    fetchInitialData();
  }, [serverUrl]);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      const [resStages, resLessons, resProbs, resTopics] = await Promise.all([
        apiFetch(`${serverUrl}/api/roadmap/stages`),
        apiFetch(`${serverUrl}/api/roadmap/lessons`),
        apiFetch(`${serverUrl}/api/problems`),
        apiFetch(`${serverUrl}/api/roadmap`)
      ]);

      if (resStages.ok) {
        const sData = await resStages.json();
        setStages(sData);
        if (sData.length > 0) setSelectedStageId(sData[0].id);
      }
      if (resLessons.ok) {
        setLessons(await resLessons.json());
      }
      if (resProbs.ok) {
        setProblems(await resProbs.json());
      }
      if (resTopics.ok) {
        setLegacyTopics(await resTopics.json());
      }
    } catch (err) {
      console.error('Error fetching roadmap manager data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Reload lessons
  const reloadLessons = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons`);
      if (res.ok) setLessons(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  // Reload stages
  const reloadStages = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/stages`);
      if (res.ok) setStages(await res.json());
    } catch (e) {
      console.error(e);
    }
  };

  // Fetch Matrix
  const fetchMatrix = async () => {
    try {
      setMatrixLoading(true);
      const res = await apiFetch(`${serverUrl}/api/roadmap/class-matrix`);
      if (res.ok) {
        setMatrixData(await res.json());
      }
    } catch (err) {
      console.error(err);
    } finally {
      setMatrixLoading(false);
    }
  };

  // Active stage
  const activeStage = useMemo(() => {
    return stages.find(s => s.id === selectedStageId) || stages[0];
  }, [stages, selectedStageId]);

  // Lessons belonging to active stage
  const stageLessons = useMemo(() => {
    if (!activeStage) return [];
    return lessons.filter(l => l.stageId === activeStage.id);
  }, [lessons, activeStage]);

  // Weeks in active stage
  const stageWeeks = useMemo(() => {
    const set = new Set<number>();
    stageLessons.forEach(l => { if (l.week) set.add(l.week); });
    return Array.from(set).sort((a, b) => a - b);
  }, [stageLessons]);

  // Filtered lessons
  const filteredLessons = useMemo(() => {
    return stageLessons.filter(l => {
      const matchWeek = filterWeek === 'all' || l.week === filterWeek;
      const matchPriority = filterPriority === 'all' || l.priority === filterPriority;
      const q = lessonSearch.trim().toLowerCase();
      const matchSearch = !q ||
        l.title.toLowerCase().includes(q) ||
        (l.problemIds || []).some(id => id.toLowerCase().includes(q)) ||
        (l.newSkills || []).some(s => s.toLowerCase().includes(q));
      return matchWeek && matchPriority && matchSearch;
    });
  }, [stageLessons, filterWeek, filterPriority, lessonSearch]);

  // ── STAGE ACTIONS ──
  const handleOpenEditStage = (stage: RoadmapStage) => {
    setStageForm({ ...stage });
    setIsStageModalOpen(true);
  };

  const handleSaveStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageForm.id) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/stages/${stageForm.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(stageForm)
      });
      if (res.ok) {
        setIsStageModalOpen(false);
        reloadStages();
      } else {
        const err = await res.json();
        alert('Lỗi: ' + (err.error || 'Không thể lưu chặng'));
      }
    } catch (err: any) {
      alert('Lỗi: ' + err.message);
    }
  };

  // ── LESSON ACTIONS ──
  const handleOpenCreateLesson = () => {
    const nextOrder = stageLessons.length + 1;
    setLessonForm({
      id: `L${activeStage ? activeStage.order : 1}_${String(nextOrder).padStart(2, '0')}`,
      stageId: activeStage ? activeStage.id : 'stage-1',
      order: nextOrder,
      week: stageWeeks[0] || 1,
      priority: 'MUST',
      title: '',
      difficulty: 'Dễ',
      estimatedMinutes: 45,
      completionType: 'solve',
      shortTheoryNote: '',
      theoryNote: '',
      workedExample: {
        statement: '',
        sampleInput: '',
        sampleOutput: '',
        solutionCode: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code giải mẫu\n    return 0;\n}\n',
        explanationSteps: [],
        reviewStatus: 'reviewed'
      },
      problemIds: [],
      hints: [],
      newSkills: []
    });
    setExplanationStepInput('');
    setHintInput('');
    setIsLessonModalOpen(true);
  };

  const handleOpenEditLesson = (lesson: RoadmapLesson) => {
    setLessonForm({
      ...lesson,
      workedExample: lesson.workedExample || {
        statement: '',
        sampleInput: '',
        sampleOutput: '',
        solutionCode: '',
        explanationSteps: [],
        reviewStatus: 'reviewed'
      }
    });
    setExplanationStepInput('');
    setHintInput('');
    setIsLessonModalOpen(true);
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title?.trim()) {
      alert('Vui lòng nhập tiêu đề bài học');
      return;
    }

    try {
      const isUpdate = lessons.some(l => l.id === lessonForm.id);
      const url = isUpdate 
        ? `${serverUrl}/api/roadmap/lessons/${lessonForm.id}`
        : `${serverUrl}/api/roadmap/lessons`;
      const method = isUpdate ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(lessonForm)
      });

      if (res.ok) {
        setIsLessonModalOpen(false);
        reloadLessons();
      } else {
        const err = await res.json();
        alert('Lỗi: ' + (err.error || 'Không thể lưu bài học'));
      }
    } catch (err: any) {
      alert('Lỗi: ' + err.message);
    }
  };

  const handleDeleteLesson = async (id: string) => {
    if (!confirm(`Bạn có chắc muốn xóa bài học [${id}] khỏi lộ trình?`)) return;
    try {
      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons/${id}`, { method: 'DELETE' });
      if (res.ok) {
        reloadLessons();
      } else {
        const err = await res.json();
        alert('Lỗi: ' + (err.error || 'Không thể xóa bài học'));
      }
    } catch (err: any) {
      alert('Lỗi xóa bài học: ' + err.message);
    }
  };

  // ── ASSIGN PROBLEMS MODAL ──
  const handleOpenAssignToLesson = (lesson: RoadmapLesson) => {
    setAssignTarget({ type: 'lesson', id: lesson.id, title: lesson.title });
    setSelectedProblemCodes([...(lesson.problemIds || [])]);
    setProblemSearchQuery('');
  };

  const handleOpenAssignToCheckpoints = (stage: RoadmapStage) => {
    setAssignTarget({ type: 'checkpoint', id: stage.id, title: `${stage.title} (Checkpoints)` });
    setSelectedProblemCodes([...(stage.checkpointProblemIds || [])]);
    setProblemSearchQuery('');
  };

  const handleOpenAssignToTopic = (topic: RoadmapTopic) => {
    setAssignTarget({ type: 'topic', id: topic.id, title: topic.title });
    setSelectedProblemCodes([...(topic.problemCodes || [])]);
    setProblemSearchQuery('');
  };

  const handleToggleProblemCode = (code: string) => {
    setSelectedProblemCodes(prev => {
      if (prev.includes(code)) return prev.filter(c => c !== code);
      return [...prev, code];
    });
  };

  const handleSaveAssignedProblems = async () => {
    if (!assignTarget) return;
    try {
      if (assignTarget.type === 'lesson') {
        const res = await apiFetch(`${serverUrl}/api/roadmap/lessons/${assignTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemIds: selectedProblemCodes })
        });
        if (res.ok) {
          setAssignTarget(null);
          reloadLessons();
        }
      } else if (assignTarget.type === 'checkpoint') {
        const res = await apiFetch(`${serverUrl}/api/roadmap/stages/${assignTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ checkpointProblemIds: selectedProblemCodes })
        });
        if (res.ok) {
          setAssignTarget(null);
          reloadStages();
        }
      } else if (assignTarget.type === 'topic') {
        const res = await apiFetch(`${serverUrl}/api/roadmap/${assignTarget.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemCodes: selectedProblemCodes })
        });
        if (res.ok) {
          setAssignTarget(null);
          const r = await apiFetch(`${serverUrl}/api/roadmap`);
          if (r.ok) setLegacyTopics(await r.json());
        }
      }
    } catch (e: any) {
      alert('Lỗi lưu bài tập: ' + e.message);
    }
  };

  return (
    <div style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      {/* ── Top Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              background: 'rgba(56, 189, 248, 0.15)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-cyan)'
            }}>
              <Compass size={22} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              Quản Trị Lộ Trình & Giáo Trình Thuật Toán (Roadmap Editor)
            </h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: '4px 0 0 46px' }}>
            Biên tập giáo trình 9 giai đoạn, cập nhật bài học, ví dụ mẫu C++17, gán bài tập thực hành & theo dõi ma trận tiến độ học sinh.
          </p>
        </div>

        {/* Tab Switcher */}
        <div style={{ display: 'flex', background: 'var(--bg-surface-elevated)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
          <button
            onClick={() => setActiveTab('curriculum')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'curriculum' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'curriculum' ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.15s ease'
            }}
          >
            9 Giai Đoạn & Bài Học
          </button>
          <button
            onClick={() => {
              setActiveTab('matrix');
              fetchMatrix();
            }}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'matrix' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'matrix' ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.15s ease'
            }}
          >
            Ma Trận Tiến Độ
          </button>
          <button
            onClick={() => setActiveTab('topics')}
            style={{
              padding: '6px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              borderRadius: '6px',
              border: 'none',
              cursor: 'pointer',
              background: activeTab === 'topics' ? 'var(--primary)' : 'transparent',
              color: activeTab === 'topics' ? '#fff' : 'var(--text-secondary)',
              transition: 'all 0.15s ease'
            }}
          >
            Chủ Đề Tự Do
          </button>
        </div>
      </div>

      {/* ── TAB 1: 9 STAGES & CURRICULUM LESSONS ── */}
      {activeTab === 'curriculum' && (
        <div>
          {/* Stage Selector Bar */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '8px', marginBottom: '18px' }}>
            {stages.map((stg, idx) => {
              const isSelected = stg.id === selectedStageId;
              const count = lessons.filter(l => l.stageId === stg.id).length;

              return (
                <button
                  key={stg.id}
                  onClick={() => setSelectedStageId(stg.id)}
                  style={{
                    flex: '0 0 auto',
                    minWidth: '150px',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: isSelected ? '1.5px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                    background: isSelected ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-surface-elevated)',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ fontSize: '0.72rem', color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)', fontWeight: 800 }}>
                      GIAI ĐOẠN {idx + 1}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.05)', padding: '1px 6px', borderRadius: '4px' }}>
                      {count} bài
                    </span>
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: isSelected ? 'var(--text-main)' : 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {stg.title.replace(/^Stage \d+:\s*/, '')}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {stg.weekRange} ({stg.estimatedHours || stg.estimatedTotalHours || 24}h)
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Stage Header & Actions */}
          {activeStage && (
            <div 
              className="glass-panel" 
              style={{ 
                borderRadius: 'var(--radius-lg)', 
                border: '1px solid var(--border-medium)', 
                padding: '18px 22px', 
                marginBottom: '18px',
                background: 'var(--bg-surface)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.2rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                      {activeStage.title}
                    </h3>
                    <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                      {activeStage.monthRange} • {activeStage.weekRange}
                    </span>
                    <span className="badge diff-tag-easy" style={{ fontSize: '0.72rem' }}>
                      Đạt chuẩn: ≥{activeStage.passScore || 70}%
                    </span>
                  </div>

                  <div style={{ marginTop: '8px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    <strong style={{ color: 'var(--text-main)' }}>Mục tiêu:</strong> {activeStage.goal}
                  </div>
                  <div style={{ marginTop: '3px', fontSize: '0.82rem', color: 'var(--accent-cyan)', lineHeight: 1.5 }}>
                    <strong>Chuẩn đầu ra:</strong> {activeStage.skillGained || activeStage.skillGainedAtEnd}
                  </div>

                  {activeStage.checkpointProblemIds && activeStage.checkpointProblemIds.length > 0 && (
                    <div style={{ marginTop: '6px', fontSize: '0.78rem', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Trophy size={14} /> 
                      <strong>Bài thi Checkpoints ({activeStage.checkpointProblemIds.length}):</strong>
                      {activeStage.checkpointProblemIds.map(cp => (
                        <span key={cp} style={{ fontFamily: 'var(--font-mono)', background: 'rgba(234, 179, 8, 0.15)', padding: '1px 6px', borderRadius: '4px' }}>
                          {cp}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleOpenAssignToCheckpoints(activeStage)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                  >
                    <Trophy size={13} color="var(--accent-amber)" /> Gán Checkpoints
                  </button>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleOpenEditStage(activeStage)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                  >
                    <Edit3 size={13} /> Sửa Giai Đoạn
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleOpenCreateLesson}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 700 }}
                  >
                    <Plus size={14} /> Thêm Bài Học Mới
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Lessons Filter Toolbar */}
          <div 
            className="glass-card" 
            style={{ 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'space-between', 
              padding: '10px 16px', 
              marginBottom: '16px', 
              flexWrap: 'wrap', 
              gap: '12px' 
            }}
          >
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input 
                type="text"
                className="input-field"
                placeholder="Tìm bài học, mã bài tập, kỹ năng..."
                value={lessonSearch}
                onChange={(e) => setLessonSearch(e.target.value)}
                style={{ paddingLeft: '34px', fontSize: '0.82rem' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
              {/* Week filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Tuần:</span>
                <button
                  onClick={() => setFilterWeek('all')}
                  style={{
                    background: filterWeek === 'all' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                    color: filterWeek === 'all' ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    padding: '3px 9px',
                    fontSize: '0.74rem',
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
                      padding: '3px 9px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    Tuần {w}
                  </button>
                ))}
              </div>

              {/* Priority filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Ưu tiên:</span>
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
                      padding: '3px 9px',
                      fontSize: '0.74rem',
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

          {/* Lessons Table */}
          {filteredLessons.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Không tìm thấy bài học nào phù hợp. Bấm "+ Thêm Bài Học Mới" để tạo bài học.
            </div>
          ) : (
            <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '12px 16px', width: '60px' }}>#</th>
                    <th style={{ padding: '12px 16px', width: '80px' }}>Mã / Tuần</th>
                    <th style={{ padding: '12px 16px' }}>Tiêu Đề Bài Học</th>
                    <th style={{ padding: '12px 16px', width: '100px' }}>Ưu Tiên</th>
                    <th style={{ padding: '12px 16px', width: '90px' }}>Độ Khó</th>
                    <th style={{ padding: '12px 16px', width: '90px' }}>Thời Lượng</th>
                    <th style={{ padding: '12px 16px' }}>Bài Tập Đính Kèm</th>
                    <th style={{ padding: '12px 16px', width: '140px', textAlign: 'right' }}>Thao Tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLessons.map((l, idx) => (
                    <tr 
                      key={l.id} 
                      style={{ borderBottom: '1px solid var(--border-subtle)', transition: 'background 0.15s ease' }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                    >
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)' }}>
                        {l.order || idx + 1}
                      </td>

                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--accent-cyan)' }}>
                          {l.id}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          Tuần {l.week}
                        </div>
                      </td>

                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                          {l.title}
                        </div>
                        {l.newSkills && l.newSkills.length > 0 && (
                          <div style={{ display: 'flex', gap: '4px', marginTop: '3px' }}>
                            {l.newSkills.map(sk => (
                              <span key={sk} style={{ fontSize: '0.68rem', color: 'var(--accent-cyan)', background: 'rgba(56, 189, 248, 0.08)', padding: '1px 5px', borderRadius: '3px' }}>
                                #{sk}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '12px 16px' }}>
                        <span className={`badge ${l.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.7rem' }}>
                          {l.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
                        </span>
                      </td>

                      <td style={{ padding: '12px 16px' }}>
                        <span className={`badge ${
                          l.difficulty === 'Dễ' ? 'diff-tag-easy' : 
                          l.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'
                        }`} style={{ fontSize: '0.7rem' }}>
                          {l.difficulty}
                        </span>
                      </td>

                      <td style={{ padding: '12px 16px', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {l.estimatedMinutes} phút
                      </td>

                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          {(!l.problemIds || l.problemIds.length === 0) ? (
                            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              Chưa gán bài tập
                            </span>
                          ) : (
                            l.problemIds.map(pid => (
                              <span 
                                key={pid}
                                style={{
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: '0.74rem',
                                  fontWeight: 700,
                                  color: 'var(--accent-emerald)',
                                  background: 'rgba(34, 197, 94, 0.1)',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  border: '1px solid rgba(34, 197, 94, 0.25)'
                                }}
                              >
                                {pid}
                              </span>
                            ))
                          )}
                          <button
                            onClick={() => handleOpenAssignToLesson(l)}
                            style={{
                              background: 'transparent',
                              border: '1px dashed var(--border-medium)',
                              borderRadius: '4px',
                              padding: '2px 6px',
                              fontSize: '0.7rem',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer'
                            }}
                          >
                            + Gán
                          </button>
                        </div>
                      </td>

                      <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '6px' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                            onClick={() => handleOpenEditLesson(l)}
                            title="Chỉnh sửa bài học"
                          >
                            <Edit3 size={13} />
                          </button>
                          <button
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.76rem', color: 'var(--accent-rose)', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                            onClick={() => handleDeleteLesson(l.id)}
                            title="Xóa bài học"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: CLASS PROGRESS MATRIX ── */}
      {activeTab === 'matrix' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                Ma Trận Tiến Độ Lộ Trình Của Học Sinh
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Theo dõi mức độ hoàn thành bài học và kết quả checkpoint theo từng học sinh.
              </p>
            </div>
            <button
              className="btn btn-secondary btn-sm"
              onClick={fetchMatrix}
              disabled={matrixLoading}
            >
              {matrixLoading ? 'Đang tải...' : 'Làm Mới Dữ Liệu'}
            </button>
          </div>

          {matrixLoading ? (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang tải dữ liệu ma trận...</div>
          ) : !matrixData || matrixData.students.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Chưa có dữ liệu tiến độ học sinh nào trên hệ thống.
            </div>
          ) : (
            <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '12px 16px' }}>Học Sinh</th>
                    <th style={{ padding: '12px 16px' }}>Tài Khoản</th>
                    <th style={{ padding: '12px 16px' }}>Lớp Học</th>
                    <th style={{ padding: '12px 16px' }}>Chặng Hiện Tại</th>
                    <th style={{ padding: '12px 16px' }}>Bài Hoàn Thành</th>
                    <th style={{ padding: '12px 16px' }}>Tiến Độ Tổng</th>
                  </tr>
                </thead>
                <tbody>
                  {matrixData.students.map((st) => (
                    <tr key={st.userId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-main)' }}>
                        {st.fullName || st.username}
                      </td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>
                        {st.username}
                      </td>
                      <td style={{ padding: '12px 16px', color: 'var(--accent-cyan)' }}>
                        {st.className || 'Tự do'}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                          {st.currentStageTitle || 'Stage 1'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontWeight: 700 }}>
                        {st.completedLessonsCount} bài
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ width: '100px', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '999px', overflow: 'hidden' }}>
                            <div style={{ height: '100%', width: `${st.overallProgressPercent || 0}%`, background: 'var(--accent-emerald)', borderRadius: '999px' }} />
                          </div>
                          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                            {st.overallProgressPercent || 0}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: LEGACY TOPICS VIEW ── */}
      {activeTab === 'topics' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                Quản Lý Chủ Đề Tự Do (Legacy Topics)
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Tạo và chỉnh sửa các danh mục chủ đề tự do ngoài khung giáo trình 9 giai đoạn.
              </p>
            </div>
            <button
              className="btn btn-primary btn-sm"
              onClick={() => {
                setCurrentTopic({
                  title: '',
                  description: '',
                  guide: '',
                  level: 'Cơ bản',
                  order: legacyTopics.length + 1,
                  problemCodes: []
                });
                setIsTopicModalOpen(true);
              }}
            >
              <Plus size={14} /> Thêm Chủ Đề Mới
            </button>
          </div>

          <div className="glass-panel" style={{ overflowX: 'auto', borderRadius: 'var(--radius-md)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '12px 16px', width: '60px' }}>Thứ tự</th>
                  <th style={{ padding: '12px 16px' }}>Tên Chủ Đề</th>
                  <th style={{ padding: '12px 16px', width: '120px' }}>Cấp Độ</th>
                  <th style={{ padding: '12px 16px' }}>Bài Tập Gán Kèm</th>
                  <th style={{ padding: '12px 16px', width: '140px', textAlign: 'right' }}>Thao Tác</th>
                </tr>
              </thead>
              <tbody>
                {legacyTopics.map((t, idx) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '12px 16px', fontWeight: 700, color: 'var(--text-muted)' }}>
                      {t.order || idx + 1}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>{t.title}</div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{t.description}</div>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className={`badge ${t.level === 'Cơ bản' ? 'diff-tag-easy' : t.level === 'Trung cấp' ? 'diff-tag-medium' : 'diff-tag-hard'}`}>
                        {t.level}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        {(t.problemCodes || []).map(c => (
                          <span key={c} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', background: 'rgba(56, 189, 248, 0.1)', color: 'var(--accent-cyan)', padding: '2px 6px', borderRadius: '4px' }}>
                            {c}
                          </span>
                        ))}
                        <button
                          onClick={() => handleOpenAssignToTopic(t)}
                          style={{
                            background: 'transparent',
                            border: '1px dashed var(--border-medium)',
                            borderRadius: '4px',
                            padding: '2px 6px',
                            fontSize: '0.7rem',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer'
                          }}
                        >
                          + Gán ({t.problemCodes?.length || 0})
                        </button>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        style={{ padding: '4px 8px', marginRight: '6px' }}
                        onClick={() => {
                          setCurrentTopic({ ...t });
                          setIsTopicModalOpen(true);
                        }}
                      >
                        <Edit3 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── MODAL: EDIT STAGE ── */}
      {isStageModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '640px', maxWidth: '95vw', maxHeight: '90vh', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Chỉnh Sửa Giai Đoạn</h3>
              <button onClick={() => setIsStageModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveStage} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Tiêu Đề Giai Đoạn</label>
                <input 
                  type="text" 
                  className="input-field" 
                  value={stageForm.title || ''} 
                  onChange={e => setStageForm({ ...stageForm, title: e.target.value })} 
                  style={{ width: '100%', marginTop: '4px' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Phạm Vi Tuần</label>
                  <input 
                    type="text" 
                    className="input-field" 
                    value={stageForm.weekRange || ''} 
                    onChange={e => setStageForm({ ...stageForm, weekRange: e.target.value })} 
                    placeholder="VD: Tuần 1–3"
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Tháng</label>
                  <input 
                    type="text" 
                    className="input-field" 
                    value={stageForm.monthRange || ''} 
                    onChange={e => setStageForm({ ...stageForm, monthRange: e.target.value })} 
                    placeholder="VD: Tháng 1"
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Điểm Chuẩn Vượt (%)</label>
                  <input 
                    type="number" 
                    className="input-field" 
                    value={stageForm.passScore ?? 70} 
                    onChange={e => setStageForm({ ...stageForm, passScore: Number(e.target.value) })} 
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Mục Tiêu Giai Đoạn</label>
                <textarea 
                  className="input-field" 
                  rows={3} 
                  value={stageForm.goal || ''} 
                  onChange={e => setStageForm({ ...stageForm, goal: e.target.value })}
                  style={{ width: '100%', marginTop: '4px', resize: 'vertical' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Chuẩn Kỹ Năng Đầu Ra</label>
                <textarea 
                  className="input-field" 
                  rows={2} 
                  value={stageForm.skillGained || stageForm.skillGainedAtEnd || ''} 
                  onChange={e => setStageForm({ ...stageForm, skillGained: e.target.value, skillGainedAtEnd: e.target.value })}
                  style={{ width: '100%', marginTop: '4px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsStageModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ fontWeight: 700 }}>Lưu Thay Đổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: CREATE/EDIT LESSON ── */}
      {isLessonModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '880px', maxWidth: '95vw', maxHeight: '92vh', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>
                {lessons.some(l => l.id === lessonForm.id) ? `Chỉnh Sửa Bài Học [${lessonForm.id}]` : 'Thêm Bài Học Mới'}
              </h3>
              <button onClick={() => setIsLessonModalOpen(false)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <form onSubmit={handleSaveLesson} style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Row 1: ID, Title, Stage, Week */}
              <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 140px 90px', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Mã Bài Học</label>
                  <input 
                    type="text" 
                    className="input-field" 
                    value={lessonForm.id || ''} 
                    onChange={e => setLessonForm({ ...lessonForm, id: e.target.value })} 
                    style={{ width: '100%', marginTop: '4px', fontFamily: 'var(--font-mono)' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Tiêu Đề Bài Học *</label>
                  <input 
                    type="text" 
                    className="input-field" 
                    value={lessonForm.title || ''} 
                    onChange={e => setLessonForm({ ...lessonForm, title: e.target.value })} 
                    placeholder="VD: Cấu trúc chương trình C++ & Fast I/O"
                    style={{ width: '100%', marginTop: '4px' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Giai Đoạn</label>
                  <select
                    className="input-field"
                    value={lessonForm.stageId || 'stage-1'}
                    onChange={e => setLessonForm({ ...lessonForm, stageId: e.target.value })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    {stages.map(stg => (
                      <option key={stg.id} value={stg.id}>Stage {stg.order}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Tuần</label>
                  <input 
                    type="number" 
                    className="input-field" 
                    value={lessonForm.week || 1} 
                    onChange={e => setLessonForm({ ...lessonForm, week: Number(e.target.value) })} 
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>

              {/* Row 2: Priority, Difficulty, Estimated Minutes, Order */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Độ Ưu Tiên</label>
                  <select
                    className="input-field"
                    value={lessonForm.priority || 'MUST'}
                    onChange={e => setLessonForm({ ...lessonForm, priority: e.target.value as any })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    <option value="MUST">Bắt buộc (MUST)</option>
                    <option value="NICE_TO_HAVE">Mở rộng (NICE_TO_HAVE)</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Độ Khó</label>
                  <select
                    className="input-field"
                    value={lessonForm.difficulty || 'Dễ'}
                    onChange={e => setLessonForm({ ...lessonForm, difficulty: e.target.value as any })}
                    style={{ width: '100%', marginTop: '4px' }}
                  >
                    <option value="Dễ">Dễ</option>
                    <option value="Trung bình">Trung bình</option>
                    <option value="Khó">Khó</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Thời Lượng (Phút)</label>
                  <input 
                    type="number" 
                    className="input-field" 
                    value={lessonForm.estimatedMinutes || 45} 
                    onChange={e => setLessonForm({ ...lessonForm, estimatedMinutes: Number(e.target.value) })} 
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Thứ Tự Bài</label>
                  <input 
                    type="number" 
                    className="input-field" 
                    value={lessonForm.order || 1} 
                    onChange={e => setLessonForm({ ...lessonForm, order: Number(e.target.value) })} 
                    style={{ width: '100%', marginTop: '4px' }}
                  />
                </div>
              </div>

              {/* Theory Note */}
              <div>
                <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BookOpen size={14} /> Tóm Tắt Lý Thuyết Trọng Tâm (Markdown & C++ Code)
                </label>
                <textarea 
                  className="input-field" 
                  rows={5} 
                  value={lessonForm.theoryNote || lessonForm.shortTheoryNote || ''} 
                  onChange={e => setLessonForm({ ...lessonForm, theoryNote: e.target.value, shortTheoryNote: e.target.value })} 
                  style={{ width: '100%', marginTop: '4px', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', resize: 'vertical' }}
                  placeholder="### Kiến thức trọng tâm&#10;Giải thích ngắn gọn lý thuyết và đoạn code mẫu..."
                />
                {(lessonForm.theoryNote || lessonForm.shortTheoryNote) && (
                  <div style={{ marginTop: '8px', padding: '10px 14px', background: 'rgba(0,0,0,0.3)', borderRadius: '6px', border: '1px dashed var(--border-subtle)', fontSize: '0.82rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '4px' }}>XEM TRƯỚC HIỂN THỊ CÔNG THỨC TOÁN (KATEX):</div>
                    <MathText content={lessonForm.theoryNote || lessonForm.shortTheoryNote} />
                  </div>
                )}
              </div>

              {/* Worked Example */}
              <div style={{ background: 'rgba(0,0,0,0.2)', padding: '14px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--accent-emerald)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Code2 size={16} /> Ví Dụ Minh Họa & Lời Giải Mẫu C++17
                </div>

                <div style={{ marginBottom: '10px' }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Đề Bài Ví Dụ Minh Họa</label>
                  <input 
                    type="text" 
                    className="input-field" 
                    value={lessonForm.workedExample?.statement || ''} 
                    onChange={e => setLessonForm({
                      ...lessonForm,
                      workedExample: {
                        ...(lessonForm.workedExample as any),
                        statement: e.target.value
                      }
                    })} 
                    placeholder="VD: Cho hai số A và B. Tính và in ra tổng A + B..."
                    style={{ width: '100%', marginTop: '3px' }}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Input Mẫu</label>
                    <textarea 
                      className="input-field" 
                      rows={2} 
                      value={lessonForm.workedExample?.sampleInput || ''} 
                      onChange={e => setLessonForm({
                        ...lessonForm,
                        workedExample: {
                          ...(lessonForm.workedExample as any),
                          sampleInput: e.target.value
                        }
                      })} 
                      style={{ width: '100%', marginTop: '3px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Output Mẫu</label>
                    <textarea 
                      className="input-field" 
                      rows={2} 
                      value={lessonForm.workedExample?.sampleOutput || ''} 
                      onChange={e => setLessonForm({
                        ...lessonForm,
                        workedExample: {
                          ...(lessonForm.workedExample as any),
                          sampleOutput: e.target.value
                        }
                      })} 
                      style={{ width: '100%', marginTop: '3px', fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Mã Nguồn C++17 Giải Mẫu</label>
                  <textarea 
                    className="input-field" 
                    rows={6} 
                    value={lessonForm.workedExample?.solutionCode || ''} 
                    onChange={e => setLessonForm({
                      ...lessonForm,
                      workedExample: {
                        ...(lessonForm.workedExample as any),
                        solutionCode: e.target.value
                      }
                    })} 
                    style={{ width: '100%', marginTop: '3px', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', resize: 'vertical' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsLessonModalOpen(false)}>Hủy</button>
                <button type="submit" className="btn btn-primary btn-sm" style={{ fontWeight: 700 }}>Lưu Bài Học</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ASSIGN PROBLEMS (TO LESSON, STAGE CHECKPOINT, OR TOPIC) ── */}
      {assignTarget && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div className="glass-panel" style={{ width: '720px', maxWidth: '95vw', maxHeight: '88vh', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-lg)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-cyan)', fontWeight: 800, textTransform: 'uppercase' }}>
                  GÁN BÀI TẬP VÀO:
                </span>
                <h3 style={{ margin: '2px 0 0 0', fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  {assignTarget.title}
                </h3>
              </div>
              <button onClick={() => setAssignTarget(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}><X size={18} /></button>
            </div>

            <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input 
                  type="text" 
                  className="input-field" 
                  placeholder="Tìm mã hoặc tên bài tập trong kho..." 
                  value={problemSearchQuery} 
                  onChange={e => setProblemSearchQuery(e.target.value)} 
                  style={{ width: '100%', paddingLeft: '32px', fontSize: '0.82rem' }}
                />
              </div>
              <span style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', fontWeight: 700 }}>
                Đã chọn: {selectedProblemCodes.length} bài
              </span>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '8px' }}>
              {problems
                .filter(p => {
                  if (!problemSearchQuery) return true;
                  const q = problemSearchQuery.toLowerCase();
                  return p.code.toLowerCase().includes(q) || p.title.toLowerCase().includes(q);
                })
                .map(p => {
                  const isChecked = selectedProblemCodes.includes(p.code);
                  return (
                    <div
                      key={p.id}
                      onClick={() => handleToggleProblemCode(p.code)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '6px',
                        border: isChecked ? '1.5px solid var(--accent-emerald)' : '1px solid var(--border-subtle)',
                        background: isChecked ? 'rgba(34, 197, 94, 0.12)' : 'var(--bg-app)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, fontSize: '0.82rem', color: isChecked ? 'var(--accent-emerald)' : 'var(--accent-cyan)' }}>
                            {p.code}
                          </span>
                          <span className={`badge ${p.difficulty === 'Dễ' ? 'diff-tag-easy' : p.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'}`} style={{ fontSize: '0.64rem', padding: '1px 5px' }}>
                            {p.difficulty}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {p.title}
                        </div>
                      </div>

                      <div style={{ width: '18px', height: '18px', borderRadius: '4px', border: `1.5px solid ${isChecked ? 'var(--accent-emerald)' : 'var(--border-medium)'}`, background: isChecked ? 'var(--accent-emerald)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {isChecked && <Check size={12} color="#000" strokeWidth={3} />}
                      </div>
                    </div>
                  );
                })}
            </div>

            <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-secondary btn-sm" onClick={() => setAssignTarget(null)}>Hủy</button>
              <button className="btn btn-primary btn-sm" onClick={handleSaveAssignedProblems} style={{ fontWeight: 700 }}>
                Lưu Danh Sách Bài Tập
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
