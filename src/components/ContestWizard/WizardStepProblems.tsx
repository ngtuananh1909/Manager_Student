import React, { useMemo, useState } from 'react';
import {
  Search,
  ArrowUp,
  ArrowDown,
  Trash2,
  FolderUp,
  Upload,
  Sparkles,
  AlertTriangle,
  Plus,
  CheckCircle2,
  Layers,
  Scale,
  FileSearch
} from 'lucide-react';
import { Contest, Problem, ClassGroup } from '../../types';
import { WizardImportedProblem } from './types';
import { ParserReviewSplit } from './ParserReviewSplit';

interface WizardStepProblemsProps {
  formContest: Partial<Contest>;
  editingContestId: string | null;
  contests: Contest[];
  allProblems: Problem[];
  classes: ClassGroup[];
  importedFolderProblems: WizardImportedProblem[];
  setImportedFolderProblems: React.Dispatch<React.SetStateAction<WizardImportedProblem[]>>;
  folderErrors: string[];
  folderSuccessMsg: string | null;
  isReadingFolder: boolean;
  folderInputRef: React.RefObject<HTMLInputElement | null>;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  handleTestFilesUpload: (files: File[]) => void;
  handleDistributePoints: () => void;
  updateProblemConfig: (
    probCode: string,
    field: 'points' | 'timeLimit' | 'memoryLimit' | 'title' | 'ioMode' | 'inputFile' | 'outputFile',
    value: any
  ) => void;
  handleDeleteImportedProblem: (code: string) => void;
  handleOpenSampleModal: () => void;
}

export const WizardStepProblems: React.FC<WizardStepProblemsProps> = ({
  formContest,
  editingContestId,
  contests,
  allProblems,
  classes,
  importedFolderProblems,
  setImportedFolderProblems,
  folderErrors,
  folderSuccessMsg,
  isReadingFolder,
  folderInputRef,
  fileInputRef,
  handleTestFilesUpload,
  handleDistributePoints,
  updateProblemConfig,
  handleDeleteImportedProblem,
  handleOpenSampleModal
}) => {
  const [subTab, setSubTab] = useState<'selected' | 'bank' | 'review'>('selected');
  const [searchQ, setSearchQ] = useState('');
  const [diffFilter, setDiffFilter] = useState<'ALL' | 'Dễ' | 'Trung bình' | 'Khó'>('ALL');
  const [onlyWithTests, setOnlyWithTests] = useState(false);

  const classNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of classes) m.set(c.id, c.name);
    return m;
  }, [classes]);

  // Compute duplicate-class warnings: detect if a problem was already used in an earlier contest targeting overlapping classes
  const duplicateUsageMap = useMemo(() => {
    const map = new Map<string, string[]>();
    const currentScope = (formContest.scopeType || 'ALL').toUpperCase();
    const currentClasses = new Set(formContest.targetClasses || formContest.classIds || []);

    for (const c of contests) {
      if (editingContestId && c.id === editingContestId) continue;
      const otherScope = (c.scopeType || 'ALL').toUpperCase();
      const otherClasses = new Set(c.targetClasses || c.classIds || []);

      let overlaps = false;
      let overlapDesc = '';
      if (currentScope === 'ALL' || otherScope === 'ALL') {
        overlaps = true;
        overlapDesc = 'Toàn trường';
      } else if (currentScope === 'CLASS' && otherScope === 'CLASS') {
        const common = Array.from(currentClasses).filter(cid => otherClasses.has(cid));
        if (common.length > 0) {
          overlaps = true;
          overlapDesc = common.map(cid => classNameMap.get(cid) || cid).join(', ');
        }
      } else if (currentScope === 'GRADE' && otherScope === 'GRADE') {
        const gSet = new Set(formContest.targetGrades || []);
        const commonG = (c.targetGrades || []).filter(g => gSet.has(g));
        if (commonG.length > 0) {
          overlaps = true;
          overlapDesc = commonG.map(g => `Khối ${g}`).join(', ');
        }
      }

      if (!overlaps) continue;
      for (const pRef of (c.problemIds || [])) {
        const key = String(pRef).toLowerCase();
        const existing = map.get(key) || [];
        existing.push(`"${c.title}" (${overlapDesc})`);
        map.set(key, existing);
      }
    }
    return map;
  }, [contests, editingContestId, formContest.scopeType, formContest.targetClasses, formContest.classIds, formContest.targetGrades, classNameMap]);

  const totalContestScore = Number(formContest.totalScore) || 100;
  const currentPointsSum = importedFolderProblems.reduce((acc, p) => acc + (Number(p.points) || 0), 0);
  const pointsMismatch = importedFolderProblems.length > 0 && Math.abs(currentPointsSum - totalContestScore) > 0.01;

  const moveProblem = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= importedFolderProblems.length) return;
    setImportedFolderProblems(prev => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(targetIdx, 0, item);
      return copy;
    });
  };

  const addExistingProblemToWizard = (p: Problem) => {
    const already = importedFolderProblems.some(
      ip => (ip.id && ip.id === p.id) || ip.code.toLowerCase() === p.code.toLowerCase()
    );
    if (already) return;
    const rawCount = p.testCount !== undefined ? p.testCount : (p.testCases || []).length;
    const mapped: WizardImportedProblem = {
      id: p.id,
      code: p.code.toLowerCase(),
      title: p.title || p.code,
      description: p.description || '',
      points: p.points || 20,
      timeLimit: Math.round(((p.timeLimit || 1000) / 1000) * 10) / 10,
      memoryLimit: p.memoryLimit || 256,
      ioMode: p.ioMode || (formContest.requireFreopen ? 'freopen' : 'stdin'),
      inputFile: p.inputFile || `${p.code.toLowerCase()}.inp`,
      outputFile: p.outputFile || `${p.code.toLowerCase()}.out`,
      samples: Array.isArray(p.samples) ? p.samples : [],
      testCases: Array.isArray(p.testCases)
        ? p.testCases.map((tc, idx) => ({
            name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
            input: tc.input || '',
            expectedOutput: tc.expectedOutput || '',
            points: tc.score ?? tc.points ?? Math.round((p.points || 100) / Math.max(1, p.testCases?.length || 1))
          }))
        : [],
      testCount: rawCount,
      isExisting: true,
      status: 'valid'
    };
    setImportedFolderProblems(prev => [...prev, mapped]);
  };

  const filteredBankProblems = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return allProblems.filter(p => {
      if (diffFilter !== 'ALL' && p.difficulty !== diffFilter) return false;
      const tcCount = p.testCount !== undefined ? p.testCount : (p.testCases?.length || 0);
      if (onlyWithTests && tcCount === 0) return false;
      if (!q) return true;
      return (
        (p.code || '').toLowerCase().includes(q) ||
        (p.title || '').toLowerCase().includes(q)
      );
    });
  }, [allProblems, searchQ, diffFilter, onlyWithTests]);

  const handlePatchParsedProblem = (code: string, patch: Partial<WizardImportedProblem>) => {
    setImportedFolderProblems(prev =>
      prev.map(p => (p.code === code ? { ...p, ...patch } : p))
    );
  };

  const handleAddSampleToParsed = (code: string, sample: { input: string; output: string; explanation?: string }) => {
    setImportedFolderProblems(prev =>
      prev.map(p => (p.code === code ? { ...p, samples: [...(p.samples || []), sample] } : p))
    );
  };

  const handleDeleteSampleFromParsed = (code: string, sampleIdx: number) => {
    setImportedFolderProblems(prev =>
      prev.map(p => (p.code === code ? { ...p, samples: (p.samples || []).filter((_, i) => i !== sampleIdx) } : p))
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Action Toolbar: Sub-tabs + Folder/File Upload + Equal Score Balance */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ display: 'inline-flex', gap: '6px', padding: '4px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => setSubTab('selected')}
            style={{
              padding: '6px 11px',
              borderRadius: '7px',
              border: 'none',
              background: subTab === 'selected' ? 'var(--accent-indigo, #6366f1)' : 'transparent',
              color: subTab === 'selected' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <Layers size={13} /> Đã chọn ({importedFolderProblems.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('bank')}
            style={{
              padding: '6px 11px',
              borderRadius: '7px',
              border: 'none',
              background: subTab === 'bank' ? 'var(--accent-indigo, #6366f1)' : 'transparent',
              color: subTab === 'bank' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <Plus size={13} /> Ngân hàng ({allProblems.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('review')}
            style={{
              padding: '6px 11px',
              borderRadius: '7px',
              border: 'none',
              background: subTab === 'review' ? 'var(--accent-indigo, #6366f1)' : 'transparent',
              color: subTab === 'review' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <FileSearch size={13} /> Review Đề & Ví Dụ
          </button>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <input
            ref={folderInputRef}
            type="file"
            multiple
            // @ts-ignore webkitdirectory is supported in Chromium/Electron
            webkitdirectory=""
            style={{ display: 'none' }}
            onChange={e => {
              if (e.target.files) handleTestFilesUpload(Array.from(e.target.files));
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".inp,.out,.in,.ans,.txt"
            style={{ display: 'none' }}
            onChange={e => {
              if (e.target.files) handleTestFilesUpload(Array.from(e.target.files));
            }}
          />
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={isReadingFolder}
            onClick={() => folderInputRef.current?.click()}
            style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <FolderUp size={13} /> {isReadingFolder ? 'Đang nạp...' : 'Nạp Thư Mục Test'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={isReadingFolder}
            onClick={() => fileInputRef.current?.click()}
            style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <Upload size={13} /> File .INP/.OUT
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleOpenSampleModal}
            style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            <Sparkles size={13} /> Kho TEST/
          </button>
        </div>
      </div>

      {/* Feedback alerts */}
      {folderSuccessMsg && (
        <div style={{ padding: '8px 12px', borderRadius: '9px', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', color: 'var(--accent-emerald)', fontSize: '0.78rem', fontWeight: 600 }}>
          {folderSuccessMsg}
        </div>
      )}
      {folderErrors.length > 0 && (
        <div style={{ padding: '8px 12px', borderRadius: '9px', background: 'rgba(244, 63, 94, 0.10)', border: '1px solid rgba(244, 63, 94, 0.3)', color: 'var(--accent-rose)', fontSize: '0.76rem' }}>
          {folderErrors.slice(0, 4).map((e, i) => <div key={i}>{e}</div>)}
        </div>
      )}

      {/* Score Sum Bar */}
      <div
        style={{
          padding: '10px 14px',
          borderRadius: '11px',
          background: pointsMismatch ? 'rgba(245, 158, 11, 0.10)' : 'var(--bg-surface)',
          border: `1px solid ${pointsMismatch ? 'rgba(245, 158, 11, 0.4)' : 'var(--border-subtle)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap'
        }}
      >
        <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '7px' }}>
          <Scale size={15} style={{ color: pointsMismatch ? 'var(--accent-amber)' : 'var(--accent-emerald)' }} />
          <span>
            Tổng trọng số điểm các bài: <strong>{currentPointsSum}</strong> / <strong>{totalContestScore}</strong> điểm
            {pointsMismatch && (
              <span style={{ color: 'var(--accent-amber)', marginLeft: '6px', fontWeight: 600 }}>
                ({currentPointsSum < totalContestScore ? `thiếu ${totalContestScore - currentPointsSum}` : `thừa ${currentPointsSum - totalContestScore}`})
              </span>
            )}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={importedFolderProblems.length === 0}
          onClick={handleDistributePoints}
          style={{ fontSize: '0.75rem', padding: '4px 10px' }}
        >
          Tự động chia đều điểm
        </button>
      </div>

      {/* TAB 1: Selected Problems with Up/Down Reordering + Duplicate-Class Warnings */}
      {subTab === 'selected' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto' }}>
          {importedFolderProblems.length === 0 ? (
            <div style={{ padding: '26px', textAlign: 'center', borderRadius: '12px', border: '1px dashed var(--border-subtle)', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
              Chưa có bài tập nào trong kỳ thi. Hãy chọn từ tab <strong>Ngân hàng</strong>, nạp <strong>Thư mục Test</strong>, hoặc tải đề <strong>.DOCX/.PDF</strong> ở Bước 1.
            </div>
          ) : (
            importedFolderProblems.map((p, idx) => {
              const tcCount = p.testCases?.length || p.testCount || 0;
              const dupList =
                duplicateUsageMap.get((p.id || '').toLowerCase()) ||
                duplicateUsageMap.get(p.code.toLowerCase()) ||
                [];

              return (
                <div
                  key={p.code + idx}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '11px',
                    background: 'var(--bg-surface)',
                    border: `1px solid ${tcCount === 0 ? 'rgba(244, 63, 94, 0.45)' : 'var(--border-subtle)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '200px' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.76rem', color: 'var(--text-muted)', width: '22px' }}>
                        #{idx + 1}
                      </span>
                      <span className="code-pill" style={{ fontSize: '0.74rem' }}>
                        {p.code.toUpperCase()}
                      </span>
                      <input
                        type="text"
                        className="input-field"
                        value={p.title}
                        onChange={e => updateProblemConfig(p.code, 'title', e.target.value)}
                        style={{ flex: 1, fontSize: '0.8rem', padding: '4px 8px' }}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: tcCount > 0 ? 'rgba(16, 185, 129, 0.14)' : 'rgba(244, 63, 94, 0.14)',
                          color: tcCount > 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)'
                        }}
                      >
                        {tcCount} tests
                      </span>
                      <input
                        type="number"
                        className="input-field"
                        min={1}
                        value={p.points || 0}
                        onChange={e => updateProblemConfig(p.code, 'points', Math.max(0, Number(e.target.value) || 0))}
                        style={{ width: '68px', fontSize: '0.78rem', padding: '4px 7px', textAlign: 'center' }}
                        title="Điểm của bài"
                      />
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>đ</span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={idx === 0}
                        onClick={() => moveProblem(idx, -1)}
                        style={{ padding: '4px' }}
                        title="Di chuyển lên"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={idx === importedFolderProblems.length - 1}
                        onClick={() => moveProblem(idx, 1)}
                        style={{ padding: '4px' }}
                        title="Di chuyển xuống"
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleDeleteImportedProblem(p.code)}
                        style={{ padding: '4px', color: 'var(--accent-rose)' }}
                        title="Gỡ bài khỏi kỳ thi"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Duplicate-Class Usage Warning */}
                  {dupList.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.73rem',
                        color: 'var(--accent-amber)',
                        background: 'rgba(245, 158, 11, 0.10)',
                        padding: '5px 9px',
                        borderRadius: '7px'
                      }}
                    >
                      <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                      Cảnh báo trùng đề lớp: bài này đã xuất hiện trong {dupList.slice(0, 2).join(', ')}.
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: Problem Bank Picker with Difficulty, Has-Tests & Search Filters */}
      {subTab === 'bank' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '180px' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                className="input-field"
                value={searchQ}
                onChange={e => setSearchQ(e.target.value)}
                placeholder="Tìm mã bài hoặc tiêu đề trong ngân hàng..."
                style={{ paddingLeft: '32px', fontSize: '0.8rem' }}
              />
            </div>
            <select
              className="input-field"
              value={diffFilter}
              onChange={e => setDiffFilter(e.target.value as any)}
              style={{ width: '130px', fontSize: '0.8rem' }}
            >
              <option value="ALL">Mọi độ khó</option>
              <option value="Dễ">Dễ</option>
              <option value="Trung bình">Trung bình</option>
              <option value="Khó">Khó</option>
            </select>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
              <input type="checkbox" checked={onlyWithTests} onChange={e => setOnlyWithTests(e.target.checked)} />
              Chỉ bài đã có Test
            </label>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '8px', maxHeight: '300px', overflowY: 'auto' }}>
            {filteredBankProblems.slice(0, 80).map(p => {
              const isPicked = importedFolderProblems.some(
                ip => (ip.id && ip.id === p.id) || ip.code.toLowerCase() === p.code.toLowerCase()
              );
              const tcCount = p.testCount !== undefined ? p.testCount : (p.testCases?.length || 0);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addExistingProblemToWizard(p)}
                  disabled={isPicked}
                  style={{
                    textAlign: 'left',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: `1px solid ${isPicked ? 'var(--accent-emerald)' : 'var(--border-subtle)'}`,
                    background: isPicked ? 'rgba(16, 185, 129, 0.10)' : 'var(--bg-surface)',
                    cursor: isPicked ? 'default' : 'pointer',
                    opacity: isPicked ? 0.85 : 1
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                    <span className="code-pill" style={{ fontSize: '0.7rem' }}>{p.code}</span>
                    <span style={{ fontSize: '0.7rem', color: tcCount > 0 ? 'var(--accent-emerald)' : 'var(--accent-rose)', fontWeight: 600 }}>
                      {isPicked ? <CheckCircle2 size={13} /> : `${tcCount} tests`}
                    </span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)', marginTop: '4px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {p.title}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {p.difficulty || 'Trung bình'} • {p.points || 100}đ
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: Side-by-Side Parser Review */}
      {subTab === 'review' && (
        <ParserReviewSplit
          problems={importedFolderProblems}
          onUpdateProblem={handlePatchParsedProblem}
          onAddSample={handleAddSampleToParsed}
          onDeleteSample={handleDeleteSampleFromParsed}
        />
      )}
    </div>
  );
};
