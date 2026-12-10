import React, { useMemo, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Save,
  Trash2,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Users,
  Layers,
  Lock,
  FileCode2,
  Sparkles,
  Eye
} from 'lucide-react';
import { Contest, Problem, ClassGroup, User } from '../../types';
import { WizardImportedProblem, WizardStepIndex } from './types';
import { WizardStepInfo } from './WizardStepInfo';
import { WizardStepScope, computeEligibleStudents } from './WizardStepScope';
import { WizardStepProblems } from './WizardStepProblems';
import { WizardStepPolicy } from './WizardStepPolicy';

interface ContestWizardModalProps {
  serverUrl: string;
  editingContestId: string | null;
  wizardStep: WizardStepIndex;
  setWizardStep: React.Dispatch<React.SetStateAction<WizardStepIndex>>;
  formContest: Partial<Contest>;
  setFormContest: React.Dispatch<React.SetStateAction<Partial<Contest>>>;
  contests: Contest[];
  problems: Problem[];
  classes: ClassGroup[];
  users: User[];
  studentScopeSearch: string;
  setStudentScopeSearch: (q: string) => void;
  draftStatus: string;
  hasRestoredDraft: boolean;
  isSavingContest: boolean;
  handleManualSaveDraft: () => void;
  handleClearDraft: () => void;
  handleCloseModalWithCheck: () => void;
  handleSaveContest: (e: React.FormEvent) => void;
  handleDurationChange: (dur: number) => void;
  handleStartTimeChange: (startStr: string) => void;
  handleEndTimeChange: (endStr: string) => void;
  pendingContestPdf: { name: string; base64: string } | null;
  setPendingContestPdf: React.Dispatch<React.SetStateAction<{ name: string; base64: string } | null>>;
  removeContestPdf: boolean;
  setRemoveContestPdf: React.Dispatch<React.SetStateAction<boolean>>;
  contestPdfInputRef: React.RefObject<HTMLInputElement | null>;
  handleContestPdfSelected: (e: React.ChangeEvent<HTMLInputElement>) => void;
  isReformingContest: boolean;
  reformContestFileInputRef: React.RefObject<HTMLInputElement | null>;
  handleReformContestFile: (file: File) => void;
  setShowContestPasteModal: (open: boolean) => void;
  reformContestSuccess: string | null;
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
  onPreviewContest?: () => void;
}

const STEPS: { step: WizardStepIndex; title: string; subtitle: string }[] = [
  { step: 1, title: '1. Thông tin', subtitle: 'Mẫu & Lịch thi' },
  { step: 2, title: '2. Phạm vi', subtitle: 'Khối / Lớp N:N' },
  { step: 3, title: '3. Đề & Test', subtitle: 'Chọn bài & Review' },
  { step: 4, title: '4. Quy chế', subtitle: 'PIN & Pre-flight' }
];

export const ContestWizardModal: React.FC<ContestWizardModalProps> = (props) => {
  const {
    serverUrl,
    editingContestId,
    wizardStep,
    setWizardStep,
    formContest,
    setFormContest,
    contests,
    problems,
    classes,
    users,
    studentScopeSearch,
    setStudentScopeSearch,
    draftStatus,
    hasRestoredDraft,
    isSavingContest,
    handleManualSaveDraft,
    handleClearDraft,
    handleCloseModalWithCheck,
    handleSaveContest,
    importedFolderProblems,
    onPreviewContest
  } = props;

  const isEditMode = Boolean(editingContestId);
  const eligibleStudents = useMemo(
    () => computeEligibleStudents(formContest, classes, users),
    [formContest, classes, users]
  );

  const totalScore = Number(formContest.totalScore) || 100;
  const currentPointsSum = importedFolderProblems.reduce((s, p) => s + (Number(p.points) || 0), 0);

  const [titleError, setTitleError] = useState<string>('');
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseModalWithCheck();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleCloseModalWithCheck]);

  const canAdvanceStep1 = Boolean(formContest.title && formContest.title.trim().length > 0);

  const handleStepClick = (targetStep: WizardStepIndex) => {
    if (isEditMode || targetStep <= wizardStep) {
      setTitleError('');
      setWizardStep(targetStep);
      return;
    }
    if (targetStep > 1 && !canAdvanceStep1) {
      setTitleError('Vui lòng nhập Tên kỳ thi ở Bước 1 trước khi chuyển sang bước tiếp theo.');
      titleInputRef.current?.focus();
      return;
    }
    setTitleError('');
    setWizardStep(targetStep);
  };

  const handleNext = () => {
    if (wizardStep === 1 && !canAdvanceStep1) {
      setTitleError('Vui lòng nhập Tên kỳ thi trước khi tiếp tục.');
      titleInputRef.current?.focus();
      return;
    }
    setTitleError('');
    if (wizardStep < 4) {
      setWizardStep((wizardStep + 1) as WizardStepIndex);
    }
  };

  const handleBack = () => {
    if (wizardStep > 1) {
      setWizardStep((wizardStep - 1) as WizardStepIndex);
    }
  };

  return createPortal(
    <div className="modal-overlay" onClick={handleCloseModalWithCheck} style={{ zIndex: 1250 }}>
      <div
        className="glass-panel"
        role="dialog"
        aria-modal="true"
        style={{
          width: '100%',
          maxWidth: '1120px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          padding: '22px 24px',
          overflow: 'hidden',
          background: 'var(--ccj-surface-container, var(--bg-card))',
          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))'
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 600, fontFamily: 'var(--font-display)', color: 'var(--ccj-on-surface, var(--text-main))' }}>
              {isEditMode ? 'Chỉnh Sửa Kỳ Thi' : 'Tạo Kỳ Thi Mới (Wizard 4 Bước)'}
            </h2>
            {!isEditMode && (
              <span
                style={{
                  fontSize: '0.73rem',
                  fontWeight: 600,
                  padding: '3px 10px',
                  borderRadius: '999px',
                  background: hasRestoredDraft ? 'var(--primary-subtle)' : 'var(--ccj-surface-low, var(--bg-surface))',
                  color: hasRestoredDraft ? 'var(--ccj-primary, var(--primary-light))' : 'var(--ccj-outline, var(--text-muted))',
                  border: '1px solid var(--ccj-outline-variant, var(--border-subtle))'
                }}
              >
                {draftStatus}
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            {!isEditMode && (
              <>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleManualSaveDraft}
                  style={{ fontSize: '0.75rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Save size={13} /> Lưu nháp
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleClearDraft}
                  style={{ fontSize: '0.75rem', color: 'var(--accent-rose)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Trash2 size={13} /> Xóa nháp
                </button>
              </>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleCloseModalWithCheck}
              style={{ padding: '5px' }}
              title="Đóng"
              aria-label="Đóng"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 4-Step Progress Stepper */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '8px',
            marginBottom: '16px'
          }}
        >
          {STEPS.map(({ step, title, subtitle }) => {
            const isCurrent = wizardStep === step;
            const isDone = wizardStep > step;
            return (
              <button
                key={step}
                type="button"
                onClick={() => handleStepClick(step)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: `1px solid ${isCurrent ? 'var(--ccj-primary, var(--primary-light))' : isDone ? 'var(--ccj-success, var(--accent-emerald))' : 'var(--ccj-outline-variant, var(--border-subtle))'}`,
                  background: isCurrent
                    ? 'var(--primary-subtle)'
                    : isDone
                    ? 'var(--status-ac-bg, rgba(16, 185, 129, 0.08))'
                    : 'var(--ccj-surface-low, var(--bg-surface))',
                  textAlign: 'left',
                  cursor: 'pointer',
                  transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, opacity 0.15s ease, transform 0.15s ease'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                  <span style={{ fontWeight: 600, fontSize: '0.8rem', color: isCurrent ? 'var(--ccj-primary, var(--primary-light))' : isDone ? 'var(--ccj-success, var(--accent-emerald))' : 'var(--ccj-on-surface, var(--text-main))' }}>
                    {title}
                  </span>
                  {isDone && <CheckCircle2 size={14} style={{ color: 'var(--ccj-success, var(--accent-emerald))' }} />}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--ccj-outline, var(--text-muted))', marginTop: '2px' }}>
                  {subtitle}
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Content + Sticky Summary Sidebar */}
        <form
          onSubmit={handleSaveContest}
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 255px',
            gap: '18px',
            flex: 1,
            minHeight: 0,
            overflow: 'hidden'
          }}
        >
          {/* Left Active Step Body */}
          <div style={{ overflowY: 'auto', paddingRight: '6px' }}>
            {wizardStep === 1 && (
              <WizardStepInfo
                formContest={formContest}
                setFormContest={setFormContest}
                handleDurationChange={props.handleDurationChange}
                handleStartTimeChange={props.handleStartTimeChange}
                handleEndTimeChange={props.handleEndTimeChange}
                pendingContestPdf={props.pendingContestPdf}
                setPendingContestPdf={props.setPendingContestPdf}
                removeContestPdf={props.removeContestPdf}
                setRemoveContestPdf={props.setRemoveContestPdf}
                contestPdfInputRef={props.contestPdfInputRef}
                handleContestPdfSelected={props.handleContestPdfSelected}
                isReformingContest={props.isReformingContest}
                reformContestFileInputRef={props.reformContestFileInputRef}
                handleReformContestFile={props.handleReformContestFile}
                setShowContestPasteModal={props.setShowContestPasteModal}
                reformContestSuccess={props.reformContestSuccess}
                titleInputRef={titleInputRef}
                titleError={titleError}
                onClearTitleError={() => setTitleError('')}
              />
            )}

            {wizardStep === 2 && (
              <WizardStepScope
                formContest={formContest}
                setFormContest={setFormContest}
                classes={classes}
                users={users}
                studentScopeSearch={studentScopeSearch}
                setStudentScopeSearch={setStudentScopeSearch}
              />
            )}

            {wizardStep === 3 && (
              <WizardStepProblems
                formContest={formContest}
                editingContestId={editingContestId}
                contests={contests}
                allProblems={problems}
                classes={classes}
                importedFolderProblems={importedFolderProblems}
                setImportedFolderProblems={props.setImportedFolderProblems}
                folderErrors={props.folderErrors}
                folderSuccessMsg={props.folderSuccessMsg}
                isReadingFolder={props.isReadingFolder}
                folderInputRef={props.folderInputRef}
                fileInputRef={props.fileInputRef}
                handleTestFilesUpload={props.handleTestFilesUpload}
                handleDistributePoints={props.handleDistributePoints}
                updateProblemConfig={props.updateProblemConfig}
                handleDeleteImportedProblem={props.handleDeleteImportedProblem}
                handleOpenSampleModal={props.handleOpenSampleModal}
              />
            )}

            {wizardStep === 4 && (
              <WizardStepPolicy
                serverUrl={serverUrl}
                formContest={formContest}
                setFormContest={setFormContest}
                importedFolderProblems={importedFolderProblems}
                eligibleStudentCount={eligibleStudents.length}
              />
            )}
          </div>

          {/* Right Sticky Summary Sidebar */}
          <div
            style={{
              borderRadius: '12px',
              background: 'var(--ccj-surface-low, var(--bg-surface))',
              border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
              padding: '15px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
              gap: '14px',
              overflowY: 'auto'
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ccj-outline, var(--text-muted))', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Sparkles size={13} style={{ color: 'var(--ccj-primary, var(--primary-light))' }} /> Tóm tắt kỳ thi
              </div>

              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--ccj-outline, var(--text-muted))' }}>Tên kỳ thi</div>
                <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--ccj-on-surface, var(--text-main))', marginTop: '2px', wordBreak: 'break-word' }}>
                  {formContest.title?.trim() || 'Chưa đặt tên'}
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Clock size={13} /> Thời lượng</span>
                  <strong className="tabular-nums" style={{ color: 'var(--ccj-on-surface, var(--text-main))' }}>{formContest.durationMinutes || 45} phút</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Users size={13} /> Thí sinh</span>
                  <strong className="tabular-nums" style={{ color: 'var(--ccj-success, var(--accent-emerald))' }}>{eligibleStudents.length} HS</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Layers size={13} /> Bài tập</span>
                  <strong className="tabular-nums" style={{ color: importedFolderProblems.length > 0 ? 'var(--ccj-on-surface, var(--text-main))' : 'var(--ccj-error, var(--accent-rose))' }}>
                    {importedFolderProblems.length} bài
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <span>Tổng điểm</span>
                  <strong className="tabular-nums" style={{ color: Math.abs(currentPointsSum - totalScore) < 0.01 ? 'var(--ccj-success, var(--accent-emerald))' : 'var(--ccj-warning, var(--accent-amber))' }}>
                    {currentPointsSum} / {totalScore}đ
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><FileCode2 size={13} /> I/O</span>
                  <strong style={{ color: 'var(--ccj-on-surface, var(--text-main))' }}>{formContest.requireFreopen ? 'Freopen' : 'Stdin'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}><Lock size={13} /> PIN</span>
                  <strong className="tabular-nums" style={{ fontFamily: 'var(--font-mono, monospace)', color: formContest.pinCode ? 'var(--ccj-primary, var(--primary-light))' : 'var(--ccj-outline, var(--text-muted))' }}>
                    {formContest.pinCode || 'Mở tự do'}
                  </strong>
                </div>
              </div>
            </div>

            {/* Wizard Navigation Footer Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid var(--border-subtle)', paddingTop: '12px' }}>
              {onPreviewContest && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={onPreviewContest}
                  style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', color: 'var(--accent-cyan)', borderColor: 'rgba(56, 189, 248, 0.38)' }}
                  title="Xem trước giao diện kỳ thi dưới góc nhìn học sinh (ngay cả bản nháp)"
                >
                  <Eye size={14} /> Xem Trước Như Học Sinh
                </button>
              )}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  disabled={wizardStep === 1}
                  onClick={handleBack}
                  style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                >
                  <ChevronLeft size={14} /> Quay lại
                </button>
                {wizardStep < 4 && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={handleNext}
                    style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                  >
                    Tiếp theo <ChevronRight size={14} />
                  </button>
                )}
              </div>

              {(wizardStep === 4 || isEditMode) && (
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isSavingContest}
                  style={{ width: '100%', fontWeight: 600, padding: '9px 12px', fontSize: '0.86rem' }}
                >
                  {isSavingContest
                    ? 'Đang lưu kỳ thi...'
                    : isEditMode
                    ? 'Lưu Thay Đổi Kỳ Thi'
                    : 'Xuất Bản Kỳ Thi Ngay'}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
