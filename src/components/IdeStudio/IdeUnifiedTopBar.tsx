import React from 'react';
import {
  ArrowLeft,
  Clock,
  Eye,
  Hammer,
  Lightbulb,
  Loader2,
  LogOut,
  Play,
  Rocket,
  Save,
  Settings2,
  Sparkles,
} from 'lucide-react';
import {
  IDE_SKIN_PRESETS,
  IDE_SKIN_PRESET_MAP,
  type IdeSkinId,
  type IdeWorkspaceViewMode,
} from './ideStudioConfig';

export interface IdeUnifiedTopBarProps {
  onBack: () => void;
  backLabel?: string;
  isOfficialContest: boolean;
  isVirtualSession: boolean;
  contestTitle?: string;
  contestFolderName: string;
  problemCode: string;
  problemTitle: string;
  remainingSeconds?: number | null;
  viewMode: IdeWorkspaceViewMode;
  onChangeViewMode: (mode: IdeWorkspaceViewMode) => void;
  isPeekStatementOpen: boolean;
  onTogglePeekStatement: () => void;
  skin: IdeSkinId;
  onSelectSkin: (skin: IdeSkinId) => void;
  mainSubmissionFileName: string;
  activeCppFileName: string;
  isBuilding: boolean;
  isRunningCustom: boolean;
  isSubmitting: boolean;
  isExamLocked: boolean;
  buildErrorCount: number;
  onBuild: () => void;
  onRun: () => void;
  onSubmit: () => void;
  onManualSave: () => void;
  onOpenHints?: () => void;
  onOpenCustomizer: () => void;
  onOpenVfxStudio?: () => void;
  onFinishExam?: () => void;
  onFinishVirtualSession?: () => void;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export const IdeUnifiedTopBar: React.FC<IdeUnifiedTopBarProps> = ({
  onBack,
  backLabel,
  isOfficialContest,
  isVirtualSession,
  contestTitle,
  contestFolderName,
  problemCode,
  problemTitle,
  remainingSeconds,
  viewMode,
  onChangeViewMode,
  isPeekStatementOpen,
  onTogglePeekStatement,
  skin,
  onSelectSkin,
  mainSubmissionFileName,
  activeCppFileName,
  isBuilding,
  isRunningCustom,
  isSubmitting,
  isExamLocked,
  buildErrorCount,
  onBuild,
  onRun,
  onSubmit,
  onManualSave,
  onOpenHints,
  onOpenCustomizer,
  onOpenVfxStudio,
  onFinishExam,
  onFinishVirtualSession,
}) => {
  const skinPreset = IDE_SKIN_PRESET_MAP[skin] || IDE_SKIN_PRESET_MAP.modern;
  const isLight = skinPreset.chrome.isLightChrome;
  const isTimerUrgent =
    typeof remainingSeconds === 'number' && remainingSeconds >= 0 && remainingSeconds <= 300;
  const isContest = isOfficialContest || isVirtualSession;

  const shortMainName =
    mainSubmissionFileName && mainSubmissionFileName.length > 14
      ? `${mainSubmissionFileName.slice(0, 11)}…`
      : mainSubmissionFileName || 'main.cpp';

  const modeClass = isOfficialContest
    ? 'is-official'
    : isVirtualSession
      ? 'is-virtual'
      : 'is-practice';
  const modeLabel = isOfficialContest
    ? '🏆 THI ĐẤU'
    : isVirtualSession
      ? '⚡ THI THỬ'
      : '💻 WORKSPACE';

  const finishHandler = isOfficialContest
    ? onFinishExam
    : isVirtualSession
      ? onFinishVirtualSession
      : undefined;

  const skinVars = {
    '--ide-toolbar-bg': skinPreset.chrome.toolbarBg,
    '--ide-border': skinPreset.chrome.toolbarBorder,
    '--ide-fg': skinPreset.chrome.toolbarText,
    '--ide-accent': skinPreset.chrome.accent,
    '--ide-accent-secondary': skinPreset.chrome.accentSecondary,
  } as React.CSSProperties;

  return (
    <header
      className="ide-unified-topbar"
      data-testid="ide-unified-topbar"
      data-ide-skin={skin}
      data-ide-light={isLight ? 'true' : 'false'}
      style={skinVars}
    >
      {/* LEFT: Back + Mode Badge + Contest Folder / Problem Breadcrumb + Timer */}
      <div className="ide-unified-topbar-left">
        <button
          type="button"
          className="ide-unified-back-btn"
          data-testid="btn-ide-back"
          onClick={onBack}
          title={backLabel || 'Quay lại'}
          aria-label={backLabel || 'Quay lại'}
        >
          <ArrowLeft size={14} />
        </button>

        <span className={`ide-unified-mode-badge ${modeClass}`}>{modeLabel}</span>

        <div
          className="ide-unified-crumb"
          style={{ maxWidth: 'none', minWidth: '140px', flex: '1 1 auto' }}
          title={`${contestTitle || contestFolderName} — ${problemCode}: ${problemTitle}`}
        >
          {isContest ? (
            <>
              <span style={{ opacity: 0.78 }}>{contestFolderName}</span>
              <span style={{ opacity: 0.45, margin: '0 4px' }}>/</span>
              <strong style={{ color: skinPreset.chrome.accent }}>{problemCode}</strong>
              {problemTitle ? <span style={{ opacity: 0.82 }}> · {problemTitle}</span> : null}
            </>
          ) : (
            <>
              <strong style={{ color: skinPreset.chrome.accent }}>{problemCode}</strong>
              {problemTitle ? <span style={{ opacity: 0.82 }}> · {problemTitle}</span> : null}
            </>
          )}
        </div>

        {typeof remainingSeconds === 'number' && remainingSeconds >= 0 && (
          <span
            className={`ide-unified-timer ${isTimerUrgent ? 'is-urgent' : ''}`}
            data-testid="ide-contest-timer"
            title="Thời gian còn lại của kỳ thi"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            <Clock size={12} />
            {formatCountdown(remainingSeconds)}
          </span>
        )}
      </div>

      {/* CENTER: 3-Way View Mode Switcher (Alt+1 / Alt+2 / Alt+3) + Alt+Q Quick Peek */}
      <div className="ide-unified-topbar-center">
        <div
          className="ide-view-mode-switcher"
          data-testid="ide-view-mode-switcher"
          role="group"
          aria-label="Chế độ hiển thị không gian làm việc"
        >
          {(
            [
              { id: 'statement', label: '📄 Đọc Đề', shortcut: 'Alt+1', testId: 'btn-view-statement' },
              { id: 'full-ide', label: '💻 Full IDE', shortcut: 'Alt+2', testId: 'btn-view-full-ide' },
              { id: 'split', label: '◫ Chia Đôi', shortcut: 'Alt+3', testId: 'btn-view-split' },
            ] as const
          ).map(tab => {
            const active = viewMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={tab.testId}
                aria-pressed={active}
                title={`${tab.label} (${tab.shortcut})`}
                onClick={() => onChangeViewMode(tab.id)}
                className={`ide-view-mode-btn ${active ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {viewMode === 'full-ide' && (
          <button
            type="button"
            data-testid="btn-peek-statement"
            aria-pressed={isPeekStatementOpen}
            onClick={onTogglePeekStatement}
            title="Mở / Đóng bảng Xem Nhanh Đề bài tức thì (Alt+Q)"
            className={`ide-peek-pill-btn ${isPeekStatementOpen ? 'active' : ''}`}
          >
            <Eye size={13} />
            <span>Xem Đề</span>
          </button>
        )}
      </div>

      {/* RIGHT: Skin Select + Build/Run/Submit Cluster + Compact Utility Icons */}
      <div className="ide-unified-topbar-right">
        <select
          aria-label="Chọn giao diện IDE Skin"
          data-testid="ide-skin-selector"
          value={skin}
          onChange={e => onSelectSkin(e.target.value as IdeSkinId)}
          className="ide-unified-skin-select"
          title="Chuyển nhanh phong cách IDE (Modern / Sublime / Code::Blocks / Dev-C++)"
        >
          {IDE_SKIN_PRESETS.map(p => (
            <option key={p.id} value={p.id} style={{ color: '#0f172a', background: '#ffffff' }}>
              {p.shortName}
            </option>
          ))}
        </select>

        <div className="ide-unified-action-cluster">
          {/* Build (Ctrl+F9) */}
          <button
            type="button"
            className="ide-chrome-cta-build"
            data-testid="btn-ide-build"
            disabled={isBuilding || isExamLocked}
            onClick={onBuild}
            title={`Biên dịch kiểm tra lỗi C++ (${activeCppFileName}) · Ctrl+F9`}
            style={{ height: '26px' }}
          >
            {isBuilding ? <Loader2 size={12} className="animate-spin" /> : <Hammer size={12} />}
            <span>Build</span>
            {buildErrorCount > 0 && (
              <span
                className="ide-unified-error-dot"
                data-testid="ide-build-error-dot"
                aria-label={`${buildErrorCount} lỗi biên dịch`}
              />
            )}
          </button>

          {/* Run (F9) */}
          <button
            type="button"
            className="ide-chrome-cta-run"
            data-testid="btn-ide-build-run"
            disabled={isRunningCustom || isBuilding || isExamLocked}
            onClick={onRun}
            title={`Biên dịch & Chạy thử (${activeCppFileName}) · F9`}
            style={{ height: '26px' }}
          >
            {isRunningCustom ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
            <span>Run</span>
          </button>

          {/* Submit Main File (Ctrl+Shift+Enter) */}
          <button
            type="button"
            className="ide-chrome-cta-submit"
            data-testid="btn-ide-submit"
            disabled={isSubmitting || isExamLocked}
            onClick={onSubmit}
            title={`Nộp bài chấm điểm tệp chính ${mainSubmissionFileName} · Ctrl+Shift+Enter`}
            style={{ height: '26px', maxWidth: '154px' }}
          >
            {isSubmitting ? <Loader2 size={12} className="animate-spin" /> : <Rocket size={12} />}
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              Nộp {shortMainName} ★
            </span>
          </button>
        </div>

        {/* Compact Utility Icon Cluster */}
        <button
          type="button"
          className="ide-unified-icon-btn"
          data-testid="btn-ide-save"
          onClick={onManualSave}
          disabled={isExamLocked}
          title="Lưu bản nháp thủ công (Ctrl+S)"
          aria-label="Lưu bản nháp thủ công"
        >
          <Save size={13} />
        </button>

        {onOpenHints && !isOfficialContest && (
          <button
            type="button"
            className="ide-unified-icon-btn"
            data-testid="btn-ide-hints"
            onClick={onOpenHints}
            title="Xem gợi ý thuật toán"
            aria-label="Xem gợi ý thuật toán"
          >
            <Lightbulb size={13} />
          </button>
        )}

        <button
          type="button"
          className="ide-unified-icon-btn"
          data-testid="btn-open-ide-customizer"
          onClick={onOpenCustomizer}
          title="Tùy chỉnh Pro IDE Studio (Skin, Bố cục, Bảng màu, Cỡ chữ)"
          aria-label="Tùy chỉnh Pro IDE Studio"
        >
          <Settings2 size={13} />
        </button>

        {!isOfficialContest && onOpenVfxStudio && (
          <button
            type="button"
            className="ide-unified-icon-btn"
            data-testid="btn-ide-vfx-studio"
            onClick={onOpenVfxStudio}
            title="Mở VFX & Custom Studio"
            aria-label="Mở VFX Studio"
          >
            <Sparkles size={13} />
          </button>
        )}

        {finishHandler && (
          <>
            <span
              aria-hidden="true"
              style={{
                width: '1px',
                height: '18px',
                background: 'var(--ide-border, var(--border-subtle))',
                margin: '0 4px',
                flexShrink: 0,
              }}
            />
            <button
              type="button"
              className="ide-unified-icon-btn"
              data-testid="btn-ide-finish-exam"
              onClick={finishHandler}
              title={isOfficialContest ? 'Nộp toàn bộ bài & kết thúc kỳ thi' : 'Kết thúc phiên thi thử'}
              style={{
                color: isLight ? '#b91c1c' : '#fca5a5',
                borderColor: isLight ? '#fca5a5' : 'rgba(239, 68, 68, 0.45)',
                background: isLight ? '#fef2f2' : 'rgba(239, 68, 68, 0.16)',
                padding: '0 8px',
                gap: '5px',
                fontWeight: 700,
              }}
            >
              <LogOut size={12} />
              <span className="ide-compact-hide-label">Nộp &amp; Thoát</span>
            </button>
          </>
        )}
      </div>
    </header>
  );
};

export default IdeUnifiedTopBar;
