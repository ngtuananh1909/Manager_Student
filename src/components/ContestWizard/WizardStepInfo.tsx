import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Wifi,
  Globe,
  Clock,
  Calendar,
  FileText,
  Upload,
  Trash2,
  BookmarkPlus,
  Bookmark,
  X
} from 'lucide-react';
import { Contest } from '../../types';
import { ContestPreset } from './types';

const CUSTOM_PRESETS_KEY = 'schooljudge_custom_contest_presets_v1';

const BUILTIN_PRESETS: ContestPreset[] = [
  {
    id: 'preset-15p',
    name: 'Kiểm tra 15 phút',
    badge: '15p • LAN',
    description: 'Kiểm tra nhanh tại phòng máy, chấm trực tiếp, chống chuyển tab.',
    config: {
      mode: 'offline',
      durationMinutes: 15,
      totalScore: 10,
      gradingMode: 'direct',
      scoringMode: 'LIVE_BEST',
      requireFreopen: false,
      manualEndOnly: true,
      category: 'regular',
      antiCheat: { preventTabSwitch: true, maxTabViolations: 2, preventCopyPaste: true, matchDevice: false }
    }
  },
  {
    id: 'preset-45p',
    name: 'Kiểm tra 45 phút (1 tiết)',
    badge: '45p • LAN',
    description: 'Kiểm tra 1 tiết chuẩn trường học, thang 10 điểm, ẩn chi tiết test ẩn.',
    config: {
      mode: 'offline',
      durationMinutes: 45,
      totalScore: 10,
      gradingMode: 'direct',
      scoringMode: 'LIVE_BEST',
      requireFreopen: false,
      hideTestDetailsForStudents: true,
      manualEndOnly: true,
      category: 'regular',
      antiCheat: { preventTabSwitch: true, maxTabViolations: 3, preventCopyPaste: true, matchDevice: false }
    }
  },
  {
    id: 'preset-hsg',
    name: 'Thi HSG / Olympic',
    badge: '180p • Freopen',
    description: 'Kỳ thi học sinh giỏi: bắt buộc freopen .INP/.OUT, chấm bài cuối, đối chiếu máy.',
    config: {
      mode: 'offline',
      durationMinutes: 180,
      totalScore: 20,
      gradingMode: 'batch_after_deadline',
      scoringMode: 'OLYMPIC_LATEST',
      requireFreopen: true,
      hideTestDetailsForStudents: true,
      freezeScoreboardMinutes: 30,
      manualEndOnly: false,
      category: 'hsg',
      antiCheat: { preventTabSwitch: true, maxTabViolations: 2, preventCopyPaste: true, matchDevice: true }
    }
  },
  {
    id: 'preset-online',
    name: 'Bài tập Online',
    badge: 'Online • Tự do',
    description: 'Luyện tập về nhà qua Internet/Tunnel, không khóa tab, lấy điểm cao nhất.',
    config: {
      mode: 'online',
      durationMinutes: 120,
      totalScore: 100,
      gradingMode: 'direct',
      scoringMode: 'LIVE_BEST',
      requireFreopen: false,
      hideTestDetailsForStudents: false,
      manualEndOnly: false,
      category: 'regular',
      antiCheat: { preventTabSwitch: false, maxTabViolations: 10, preventCopyPaste: false, matchDevice: false }
    }
  }
];

interface WizardStepInfoProps {
  formContest: Partial<Contest>;
  setFormContest: React.Dispatch<React.SetStateAction<Partial<Contest>>>;
  handleDurationChange: (dur: number) => void;
  handleStartTimeChange: (startStr: string) => void;
  handleEndTimeChange: (endStr: string) => void;
  pendingContestPdf: { name: string; base64: string } | null;
  setPendingContestPdf: React.Dispatch<React.SetStateAction<{ name: string; base64: string } | null>>;
  removeContestPdf: boolean;
  setRemoveContestPdf: React.Dispatch<React.SetStateAction<boolean>>;
  contestPdfInputRef: React.RefObject<HTMLInputElement | null>;
  titleInputRef?: React.RefObject<HTMLInputElement | null>;
  titleError?: string;
  onClearTitleError?: () => void;
  handleContestPdfSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isReformingContest: boolean;
  reformContestFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleReformContestFile: (file: File) => void;
  setShowContestPasteModal: (open: boolean) => void;
  reformContestSuccess: string | null;
}

export const WizardStepInfo: React.FC<WizardStepInfoProps> = ({
  formContest,
  setFormContest,
  handleDurationChange,
  handleStartTimeChange,
  handleEndTimeChange,
  pendingContestPdf,
  setPendingContestPdf,
  removeContestPdf,
  setRemoveContestPdf,
  contestPdfInputRef,
  titleInputRef,
  titleError,
  onClearTitleError,
  handleContestPdfSelected,
  isReformingContest,
  reformContestFileInputRef,
  handleReformContestFile,
  setShowContestPasteModal,
  reformContestSuccess
}) => {
  const [customPresets, setCustomPresets] = useState<ContestPreset[]>([]);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [savingPreset, setSavingPreset] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCustomPresets(parsed);
      }
    } catch {}
  }, []);

  const applyPreset = (preset: ContestPreset) => {
    setActivePresetId(preset.id);
    const dur = preset.config.durationMinutes || 45;
    setFormContest(prev => ({
      ...prev,
      ...preset.config,
      antiCheat: {
        ...(prev.antiCheat || { preventTabSwitch: true, maxTabViolations: 3, preventCopyPaste: true, matchDevice: false }),
        ...preset.config.antiCheat
      }
    }));
    handleDurationChange(dur);
  };

  const handleSaveCustomPreset = () => {
    const cleanName = newPresetName.trim();
    if (!cleanName) return;
    const item: ContestPreset = {
      id: `custom-${Date.now()}`,
      name: cleanName,
      badge: `${formContest.durationMinutes || 45}p • ${formContest.mode === 'online' ? 'Online' : 'LAN'}`,
      description: `Thang ${formContest.totalScore || 100}đ • ${formContest.requireFreopen ? 'Freopen' : 'Stdin'}`,
      isCustom: true,
      config: {
        mode: formContest.mode,
        durationMinutes: formContest.durationMinutes,
        totalScore: formContest.totalScore,
        gradingMode: formContest.gradingMode,
        scoringMode: formContest.scoringMode,
        requireFreopen: formContest.requireFreopen,
        hideTestDetailsForStudents: formContest.hideTestDetailsForStudents,
        freezeScoreboardMinutes: formContest.freezeScoreboardMinutes,
        manualEndOnly: formContest.manualEndOnly,
        memoryLimit: formContest.memoryLimit,
        category: formContest.category,
        antiCheat: formContest.antiCheat
      }
    };
    const next = [item, ...customPresets].slice(0, 8);
    setCustomPresets(next);
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
    } catch {}
    setNewPresetName('');
    setSavingPreset(false);
    setActivePresetId(item.id);
  };

  const handleDeleteCustomPreset = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const next = customPresets.filter(p => p.id !== id);
    setCustomPresets(next);
    try {
      localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(next));
    } catch {}
  };

  const allPresets = [...BUILTIN_PRESETS, ...customPresets];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* 1-Click Presets & Save Custom Template */}
      <div
        style={{
          padding: '14px 16px',
          borderRadius: '14px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
            <Sparkles size={15} style={{ color: 'var(--accent-amber)' }} />
            Mẫu Cấu Hình Nhanh (1-Click Presets)
          </div>
          {!savingPreset ? (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setSavingPreset(true)}
              style={{ fontSize: '0.75rem', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <BookmarkPlus size={13} /> Lưu mẫu riêng
            </button>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <input
                type="text"
                className="input-field"
                value={newPresetName}
                onChange={e => setNewPresetName(e.target.value)}
                placeholder="VD: Đề thi Tin 11"
                style={{ padding: '4px 9px', fontSize: '0.78rem', width: '175px' }}
                autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveCustomPreset();
                  }
                }}
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveCustomPreset} style={{ padding: '4px 9px', fontSize: '0.75rem' }}>
                Lưu
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSavingPreset(false)} style={{ padding: '4px 7px' }}>
                <X size={13} />
              </button>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '8px' }}>
          {allPresets.map(preset => {
            const isActive = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                style={{
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: '11px',
                  border: `1.5px solid ${isActive ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                  background: isActive ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-elevated)',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease',
                  position: 'relative'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', marginBottom: '4px' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {preset.isCustom && <Bookmark size={11} style={{ color: 'var(--accent-primary)' }} />}
                    {preset.name}
                  </span>
                  {preset.isCustom && (
                    <span
                      onClick={(e) => handleDeleteCustomPreset(preset.id, e)}
                      title="Xóa mẫu riêng"
                      style={{ color: 'var(--text-muted)', padding: '2px', borderRadius: '4px' }}
                    >
                      <X size={11} />
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--accent-primary)', marginBottom: '3px' }}>
                  {preset.badge}
                </div>
                <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Auto-Parse Exam File (DOCX OMML / PDF Coords) */}
      <div
        style={{
          padding: '13px 16px',
          borderRadius: '14px',
          background: 'var(--ccj-surface-container-low, var(--bg-surface-elevated))',
          border: '1px dashed var(--accent-primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px'
        }}
      >
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FileText size={15} style={{ color: 'var(--accent-primary)' }} />
            Tự động bóc tách đề thi v2 (.DOCX công thức OMML / .PDF)
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Tự động nhận diện công thức toán LaTeX, số mũ 10⁵, bảng ví dụ nhiều dòng, giới hạn thời gian & bộ nhớ.
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input
            ref={reformContestFileInputRef}
            type="file"
            accept=".docx,.doc,.pdf,.txt,.md"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleReformContestFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={isReformingContest}
            onClick={() => reformContestFileInputRef.current?.click()}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Upload size={14} /> {isReformingContest ? 'Đang bóc tách...' : 'Tải Đề (.docx / .pdf)'}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={isReformingContest}
            onClick={() => setShowContestPasteModal(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            Dán Văn Bản
          </button>
        </div>
      </div>

      {reformContestSuccess && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.12)',
            border: '1px solid rgba(16, 185, 129, 0.35)',
            color: 'var(--accent-emerald)',
            fontSize: '0.82rem',
            fontWeight: 600
          }}
        >
          {reformContestSuccess}
        </div>
      )}

      {/* Core Metadata Inputs */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
        <div style={{ gridColumn: '1 / -1' }}>
          <label className="input-label">Tên kỳ thi *</label>
          <input
            ref={titleInputRef}
            autoFocus
            type="text"
            className="input-field"
            placeholder="VD: Kiểm tra 45 phút Tin học 11 — Học kỳ I"
            value={formContest.title || ''}
            onChange={e => {
              setFormContest(prev => ({ ...prev, title: e.target.value }));
              if (titleError && onClearTitleError) onClearTitleError();
            }}
            style={{ borderColor: titleError ? 'var(--accent-rose)' : undefined }}
          />
          {titleError && (
            <div role="alert" style={{ fontSize: '0.78rem', color: 'var(--accent-rose)', marginTop: '4px', fontWeight: 500 }}>
              {titleError}
            </div>
          )}
        </div>

        <div style={{ gridColumn: '1 / -1' }}>
          <label className="input-label">Mô tả / Hướng dẫn thí sinh</label>
          <textarea
            className="input-field"
            rows={2}
            placeholder="Ghi chú ngắn về quy chế, cấu trúc đề hoặc hướng dẫn nộp bài"
            value={formContest.description || ''}
            onChange={e => setFormContest(prev => ({ ...prev, description: e.target.value }))}
          />
        </div>

        {/* Mode Selector */}
        <div>
          <label className="input-label">Hình thức tổ chức</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setFormContest(prev => ({ ...prev, mode: 'offline' }))}
              style={{
                padding: '9px 10px',
                borderRadius: '10px',
                border: `1.5px solid ${formContest.mode !== 'online' ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                background: formContest.mode !== 'online' ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Wifi size={14} /> Offline (LAN)
            </button>
            <button
              type="button"
              onClick={() => setFormContest(prev => ({ ...prev, mode: 'online' }))}
              style={{
                padding: '9px 10px',
                borderRadius: '10px',
                border: `1.5px solid ${formContest.mode === 'online' ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                background: formContest.mode === 'online' ? 'rgba(99, 102, 241, 0.12)' : 'var(--bg-surface)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.8rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <Globe size={14} /> Online (Web)
            </button>
          </div>
        </div>

        {/* Total Score & Duration */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div>
            <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Clock size={13} /> Thời lượng (phút)
            </label>
            <input
              type="number"
              className="input-field"
              min={1}
              max={600}
              value={formContest.durationMinutes || 45}
              onChange={e => handleDurationChange(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="input-label">Tổng điểm kỳ thi</label>
            <input
              type="number"
              className="input-field"
              min={1}
              max={10000}
              value={formContest.totalScore || 100}
              onChange={e => setFormContest(prev => ({ ...prev, totalScore: Math.max(1, Number(e.target.value) || 100) }))}
            />
          </div>
        </div>

        {/* Start / End Time */}
        <div>
          <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Calendar size={13} /> Thời gian bắt đầu
          </label>
          <input
            type="datetime-local"
            className="input-field"
            value={formContest.startTime || ''}
            onChange={e => handleStartTimeChange(e.target.value)}
          />
        </div>
        <div>
          <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Calendar size={13} /> Thời gian kết thúc
          </label>
          <input
            type="datetime-local"
            className="input-field"
            value={formContest.endTime || ''}
            onChange={e => handleEndTimeChange(e.target.value)}
          />
        </div>

        {/* Manual End & Category */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={formContest.manualEndOnly !== false}
              onChange={e => setFormContest(prev => ({ ...prev, manualEndOnly: e.target.checked }))}
            />
            Chỉ kết thúc khi giáo viên bấm Dừng thủ công
          </label>
        </div>

        {/* Optional Contest-Level Statement PDF Attachment */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px' }}>
          <input
            ref={contestPdfInputRef}
            type="file"
            accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.txt,.md"
            style={{ display: 'none' }}
            onChange={handleContestPdfSelected}
          />
          {pendingContestPdf ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}>
              <FileText size={13} style={{ color: 'var(--accent-primary)' }} />
              <span style={{ maxWidth: '170px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {pendingContestPdf.name}
              </span>
              <button
                type="button"
                onClick={() => setPendingContestPdf(null)}
                style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer', padding: 0 }}
                title="Gỡ file đề đính kèm"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ) : formContest.pdfUrl && !removeContestPdf ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem' }}>
              <FileText size={13} style={{ color: 'var(--accent-emerald)' }} />
              <span>{formContest.pdfFileName || 'Đề đính kèm hiện tại'}</span>
              <button
                type="button"
                onClick={() => setRemoveContestPdf(true)}
                style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer', padding: 0 }}
                title="Xóa file đề đính kèm"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => contestPdfInputRef.current?.click()}
              style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Upload size={13} /> Đính kèm File Đề Chung (PDF/DOCX)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
