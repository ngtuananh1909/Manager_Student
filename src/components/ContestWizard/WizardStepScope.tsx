import React, { useMemo } from 'react';
import { School, Layers, Users, Search, CheckCircle2, Globe } from 'lucide-react';
import { Contest, ClassGroup, User } from '../../types';

interface WizardStepScopeProps {
  formContest: Partial<Contest>;
  setFormContest: React.Dispatch<React.SetStateAction<Partial<Contest>>>;
  classes: ClassGroup[];
  users: User[];
  studentScopeSearch: string;
  setStudentScopeSearch: (q: string) => void;
}

export function extractGradeFromClass(cls: ClassGroup): number | null {
  if (cls.grade !== undefined && cls.grade !== null && !Number.isNaN(Number(cls.grade))) {
    return Number(cls.grade);
  }
  const m = String(cls.name || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

export function getStudentClassIds(u: User): string[] {
  const set = new Set<string>();
  if (Array.isArray(u.classes)) {
    for (const cId of u.classes) {
      if (cId) set.add(String(cId));
    }
  }
  if (u.classId) set.add(String(u.classId));
  return Array.from(set);
}

/**
 * Compute exact deduplicated eligible student list across N:N multi-class enrollments (AGENTS.md rules 27-41)
 */
export function computeEligibleStudents(
  formContest: Partial<Contest>,
  classes: ClassGroup[],
  users: User[]
): User[] {
  const students = (users || []).filter(u => u && u.role === 'user');
  const scopeType = (formContest.scopeType || 'ALL').toUpperCase();

  if (scopeType === 'ALL') {
    return students;
  }

  if (scopeType === 'GRADE') {
    const targetGrades = new Set((formContest.targetGrades || []).map(Number).filter(n => !Number.isNaN(n)));
    if (targetGrades.size === 0) return [];
    const classGradeMap = new Map<string, number>();
    for (const c of classes) {
      const g = extractGradeFromClass(c);
      if (g !== null) classGradeMap.set(c.id, g);
    }
    return students.filter(s => {
      const enrolled = getStudentClassIds(s);
      return enrolled.some(cId => {
        const g = classGradeMap.get(cId);
        return g !== undefined && targetGrades.has(g);
      });
    });
  }

  if (scopeType === 'CLASS') {
    const targetClasses = new Set(formContest.targetClasses || formContest.classIds || []);
    if (targetClasses.size === 0) return [];
    return students.filter(s => getStudentClassIds(s).some(cId => targetClasses.has(cId)));
  }

  if (scopeType === 'STUDENT') {
    const targetStudents = new Set(formContest.targetStudents || formContest.candidateIds || []);
    if (targetStudents.size === 0) return [];
    return students.filter(s => targetStudents.has(s.id));
  }

  return students;
}

export const WizardStepScope: React.FC<WizardStepScopeProps> = ({
  formContest,
  setFormContest,
  classes,
  users,
  studentScopeSearch,
  setStudentScopeSearch
}) => {
  const scopeType = formContest.scopeType || 'ALL';
  const students = useMemo(() => users.filter(u => u.role === 'user'), [users]);

  const availableGrades = useMemo(() => {
    const gradeMap = new Map<number, ClassGroup[]>();
    for (const c of classes) {
      const g = extractGradeFromClass(c);
      if (g !== null) {
        const list = gradeMap.get(g) || [];
        list.push(c);
        gradeMap.set(g, list);
      }
    }
    return Array.from(gradeMap.entries()).sort((a, b) => a[0] - b[0]);
  }, [classes]);

  const classStudentCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of students) {
      for (const cId of getStudentClassIds(s)) {
        map.set(cId, (map.get(cId) || 0) + 1);
      }
    }
    return map;
  }, [students]);

  const eligibleStudents = useMemo(
    () => computeEligibleStudents(formContest, classes, users),
    [formContest, classes, users]
  );

  const filteredStudents = useMemo(() => {
    const q = studentScopeSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter(s =>
      (s.fullName || '').toLowerCase().includes(q) ||
      (s.username || '').toLowerCase().includes(q)
    );
  }, [students, studentScopeSearch]);

  const toggleGrade = (g: number) => {
    const cur = formContest.targetGrades || [];
    const next = cur.includes(g) ? cur.filter(x => x !== g) : [...cur, g];
    setFormContest(prev => ({ ...prev, scopeType: 'GRADE', targetGrades: next }));
  };

  const toggleClass = (cId: string) => {
    const cur = formContest.targetClasses || formContest.classIds || [];
    const next = cur.includes(cId) ? cur.filter(x => x !== cId) : [...cur, cId];
    setFormContest(prev => ({ ...prev, scopeType: 'CLASS', targetClasses: next, classIds: next }));
  };

  const toggleStudent = (sId: string) => {
    const cur = formContest.targetStudents || formContest.candidateIds || [];
    const next = cur.includes(sId) ? cur.filter(x => x !== sId) : [...cur, sId];
    setFormContest(prev => ({ ...prev, scopeType: 'STUDENT', targetStudents: next, candidateIds: next }));
  };

  const scopeCards = [
    { key: 'ALL', label: 'Toàn trường', desc: 'Mọi học sinh đều thấy đề', icon: Globe },
    { key: 'GRADE', label: 'Theo Khối', desc: 'Gộp nhiều lớp cùng khối', icon: Layers },
    { key: 'CLASS', label: 'Chọn Lớp (N:N)', desc: 'Học sinh thuộc bất kỳ lớp nào đã chọn', icon: School },
    { key: 'STUDENT', label: 'Chọn Cá nhân', desc: 'Chỉ định thí sinh cụ thể (đội tuyển)', icon: Users }
  ] as const;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Live Real-Time Eligible Student Count Banner */}
      <div
        style={{
          padding: '14px 18px',
          borderRadius: '14px',
          background: 'var(--ccj-surface-container-low, var(--bg-surface-elevated))',
          border: '1px solid rgba(16, 185, 129, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap'
        }}
      >
        <div>
          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Số thí sinh đủ điều kiện (khử trùng lặp đa lớp N:N)
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--accent-emerald)', marginTop: '2px' }}>
            {eligibleStudents.length} <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-secondary)' }}>/ {students.length} học sinh</span>
          </div>
        </div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', maxWidth: '340px', textAlign: 'right' }}>
          Một học sinh học nhiều lớp (VD: 10A1 + Đội tuyển HSG) chỉ được tính 1 lần duy nhất và không cần nhân bản đề thi.
        </div>
      </div>

      {/* Scope Mode Selector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '10px' }}>
        {scopeCards.map(card => {
          const Icon = card.icon;
          const active = scopeType === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setFormContest(prev => ({ ...prev, scopeType: card.key }))}
              style={{
                padding: '12px',
                borderRadius: '12px',
                border: `1.5px solid ${active ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                background: active ? 'rgba(99, 102, 241, 0.13)' : 'var(--bg-surface)',
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 600, fontSize: '0.84rem', color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                <Icon size={15} />
                {card.label}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '4px', lineHeight: 1.35 }}>
                {card.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Scope Detail Selector */}
      {scopeType === 'ALL' && (
        <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.84rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <CheckCircle2 size={18} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
          Tất cả <strong>{students.length} học sinh</strong> trong hệ thống đều có quyền nhìn thấy và tham gia kỳ thi này.
        </div>
      )}

      {scopeType === 'GRADE' && (
        <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontWeight: 600, fontSize: '0.84rem', marginBottom: '10px', color: 'var(--text-primary)' }}>
            Chọn một hoặc nhiều Khối:
          </div>
          {availableGrades.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Chưa có lớp nào được gắn thông tin khối (VD: 6A1, 10A2...).</div>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {availableGrades.map(([grade, gradeClasses]) => {
                const selected = (formContest.targetGrades || []).includes(grade);
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => toggleGrade(grade)}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: `1.5px solid ${selected ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                      background: selected ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-elevated)',
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: '0.82rem',
                      cursor: 'pointer'
                    }}
                  >
                    Khối {grade} <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>({gradeClasses.length} lớp)</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {scopeType === 'CLASS' && (
        <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
              Chọn các Lớp / Nhóm học tập ({(formContest.targetClasses || formContest.classIds || []).length} đã chọn):
            </span>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ fontSize: '0.73rem', padding: '3px 8px' }}
                onClick={() => {
                  const allIds = classes.map(c => c.id);
                  setFormContest(prev => ({ ...prev, targetClasses: allIds, classIds: allIds }));
                }}
              >
                Chọn tất cả
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ fontSize: '0.73rem', padding: '3px 8px' }}
                onClick={() => setFormContest(prev => ({ ...prev, targetClasses: [], classIds: [] }))}
              >
                Bỏ chọn
              </button>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '8px', maxHeight: '220px', overflowY: 'auto' }}>
            {classes.map(cls => {
              const selected = (formContest.targetClasses || formContest.classIds || []).includes(cls.id);
              const count = classStudentCounts.get(cls.id) || 0;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => toggleClass(cls.id)}
                  style={{
                    padding: '9px 11px',
                    borderRadius: '10px',
                    border: `1.5px solid ${selected ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    background: selected ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-elevated)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{cls.name}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{count} HS</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {scopeType === 'STUDENT' && (
        <div style={{ padding: '16px', borderRadius: '12px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-field"
                value={studentScopeSearch}
                onChange={e => setStudentScopeSearch(e.target.value)}
                placeholder="Tìm thí sinh theo họ tên hoặc username"
                style={{ paddingLeft: '32px', fontSize: '0.82rem' }}
              />
            </div>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent-primary)' }}>
              {(formContest.targetStudents || formContest.candidateIds || []).length} đã chọn
            </span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '6px', maxHeight: '220px', overflowY: 'auto' }}>
            {filteredStudents.slice(0, 120).map(s => {
              const selected = (formContest.targetStudents || formContest.candidateIds || []).includes(s.id);
              return (
                <label
                  key={s.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '7px 10px',
                    borderRadius: '8px',
                    border: `1px solid ${selected ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                    background: selected ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-elevated)',
                    cursor: 'pointer',
                    fontSize: '0.8rem'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleStudent(s.id)}
                  />
                  <div style={{ overflow: 'hidden' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.fullName || s.username}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>@{s.username}</div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
