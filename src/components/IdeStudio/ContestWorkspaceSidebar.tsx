import React, { useMemo, useState } from 'react';
import {
  Braces,
  Check,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  Lock,
  PanelLeftClose,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { CppWorkspaceSymbolIndex } from '../../lib/cppWorkspaceSymbols';
import type { ProblemWorkspaceState, WorkspaceFile } from './workspaceFiles';

export interface ContestProblemNode {
  id: string;
  code: string;
  title: string;
  points?: number;
  bestScore?: number | null;
  isSolved?: boolean;
}

export interface ContestWorkspaceSidebarProps {
  isOpen: boolean;
  activePanel: 'projects' | 'symbols';
  onTogglePanel: (panel: 'projects' | 'symbols') => void;
  onOpenPeekStatement?: () => void;
  onOpenQuickOpen?: (mode: 'files' | 'search') => void;
  isContestMode: boolean;
  isOfficialContest: boolean;
  contestFolderName: string;
  hasOriginalContestDoc: boolean;
  contestProblems: ContestProblemNode[];
  activeProblemId: string;
  onSelectProblem?: (problemId: string) => void;
  workspace: ProblemWorkspaceState;
  isExamLocked: boolean;
  onSelectFile: (fileId: string) => void;
  onAddBlankFile?: (name: string) => { error?: string } | void;
  onOpenQuickCreateFile?: (defaultExt?: string) => void;
  onRenameFile: (fileId: string, newName: string) => { error?: string } | void;
  onDeleteFile: (fileId: string) => void;
  onSetMainFile: (fileId: string) => void;
  // Symbols tab props
  symbolViewScope: 'current' | 'workspace';
  onChangeSymbolViewScope: (scope: 'current' | 'workspace') => void;
  symbolSearch: string;
  onChangeSymbolSearch: (q: string) => void;
  symbolIndex: CppWorkspaceSymbolIndex;
  onJumpToSymbol: (line: number, fileName?: string) => void;
}

function getFileDotColor(file: WorkspaceFile): string {
  if (file.kind === 'source') return '#38bdf8';
  if (file.kind === 'header') return '#a78bfa';
  if (file.kind === 'input') return '#34d399';
  if (file.kind === 'output') return '#fbbf24';
  return '#94a3b8';
}

export const ContestWorkspaceSidebar: React.FC<ContestWorkspaceSidebarProps> = ({
  isOpen,
  activePanel,
  onTogglePanel,
  onOpenPeekStatement,
  onOpenQuickOpen,
  isContestMode,
  isOfficialContest,
  contestFolderName,
  hasOriginalContestDoc,
  contestProblems,
  activeProblemId,
  onSelectProblem,
  workspace,
  isExamLocked,
  onSelectFile,
  onOpenQuickCreateFile,
  onRenameFile,
  onDeleteFile,
  onSetMainFile,
  symbolViewScope,
  onChangeSymbolViewScope,
  symbolSearch,
  onChangeSymbolSearch,
  symbolIndex,
  onJumpToSymbol,
}) => {
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);

  const [sourcesExpanded, setSourcesExpanded] = useState(true);
  const [dataExpanded, setDataExpanded] = useState(true);

  const { sourceFiles, dataFiles } = useMemo(() => {
    const sources: WorkspaceFile[] = [];
    const data: WorkspaceFile[] = [];
    for (const f of workspace.files || []) {
      if (f.kind === 'source' || f.kind === 'header') {
        sources.push(f);
      } else {
        data.push(f);
      }
    }
    return { sourceFiles: sources, dataFiles: data };
  }, [workspace.files]);

  const filteredSymbols = useMemo(() => {
    const q = (symbolSearch || '').trim().toLowerCase();
    const match = (text?: string) => !q || (text || '').toLowerCase().includes(q);
    return {
      functions: (symbolIndex.functions || []).filter(
        fn => match(fn.name) || match(fn.signature) || match(fn.fileName)
      ),
      structs: (symbolIndex.structs || []).filter(
        st =>
          match(st.name) ||
          st.fields.some(m => match(m.name) || match(m.type)) ||
          st.methods.some(m => match(m.name) || match(m.signature))
      ),
      globals: (symbolIndex.globals || []).filter(
        g => match(g.name) || match(g.type) || match(g.fileName)
      ),
      macros: (symbolIndex.macros || []).filter(
        m => match(m.name) || match(m.value) || match(m.fileName)
      ),
    };
  }, [symbolIndex, symbolSearch]);

  const handleStartRename = (file: WorkspaceFile) => {
    setRenamingFileId(file.id);
    setRenameValue(file.name);
    setRenameError(null);
  };

  const handleConfirmRename = (fileId: string) => {
    const trimmed = renameValue.trim();
    if (!trimmed) {
      setRenameError('Tên tệp không được trống');
      return;
    }
    const res = onRenameFile(fileId, trimmed);
    if (res && res.error) {
      setRenameError(res.error);
      return;
    }
    setRenamingFileId(null);
    setRenameValue('');
    setRenameError(null);
  };

  const renderFileRow = (file: WorkspaceFile) => {
    const isActive = workspace.activeFileId === file.id;
    const isMain = workspace.mainSubmissionFileId === file.id;
    const isCpp = file.name.toLowerCase().endsWith('.cpp');
    const canDelete = !isExamLocked && !isMain && workspace.files.length > 1;
    const isRenaming = renamingFileId === file.id;

    if (isRenaming) {
      return (
        <div key={file.id} className="ide-newfile-box" style={{ margin: '2px 0' }}>
          <input
            type="text"
            className="ide-sidebar-input"
            value={renameValue}
            autoFocus
            onChange={e => {
              setRenameValue(e.target.value);
              if (renameError) setRenameError(null);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter') handleConfirmRename(file.id);
              if (e.key === 'Escape') {
                setRenamingFileId(null);
                setRenameError(null);
              }
            }}
          />
          {renameError && (
            <div style={{ fontSize: '0.65rem', color: '#f87171', lineHeight: 1.3 }}>{renameError}</div>
          )}
          <div style={{ display: 'flex', gap: '4px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="ide-sidebar-icon-btn"
              title="Lưu tên mới"
              onClick={() => handleConfirmRename(file.id)}
            >
              <Check size={12} />
            </button>
            <button
              type="button"
              className="ide-sidebar-icon-btn"
              title="Hủy đổi tên"
              onClick={() => {
                setRenamingFileId(null);
                setRenameError(null);
              }}
            >
              <X size={12} />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        key={file.id}
        className={`ide-sidebar-file-row ${isActive ? 'active' : ''}`}
        data-testid={`workspace-file-row-${file.name}`}
      >
        <button
          type="button"
          className={`ide-sidebar-item ${isActive ? 'active' : ''}`}
          onClick={() => onSelectFile(file.id)}
          title={isMain ? `${file.name} (Tệp chính để nộp bài ★)` : file.name}
          style={{ flex: 1, minWidth: 0, padding: '4px 6px' }}
        >
          <span
            className="ide-file-dot"
            style={{ backgroundColor: getFileDotColor(file) }}
            aria-hidden="true"
          />
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              flex: 1,
            }}
          >
            {file.name}
          </span>
          {isMain && (
            <span
              title="Tệp nộp bài chính"
              style={{ color: '#f59e0b', fontSize: '0.7rem', flexShrink: 0 }}
            >
              ★
            </span>
          )}
        </button>

        {!isExamLocked && (
          <div className="ide-sidebar-file-actions">
            {isCpp && !isMain && (
              <button
                type="button"
                className="ide-sidebar-icon-btn"
                title="Đặt làm tệp nộp bài chính (★)"
                aria-label={`Đặt ${file.name} làm tệp nộp chính`}
                onClick={e => {
                  e.stopPropagation();
                  onSetMainFile(file.id);
                }}
              >
                <Star size={11} />
              </button>
            )}
            <button
              type="button"
              className="ide-sidebar-icon-btn"
              title="Đổi tên tệp"
              aria-label={`Đổi tên ${file.name}`}
              onClick={e => {
                e.stopPropagation();
                handleStartRename(file);
              }}
            >
              <Edit3 size={11} />
            </button>
            {canDelete && (
              <button
                type="button"
                className="ide-sidebar-icon-btn danger"
                title="Xóa tệp"
                aria-label={`Xóa ${file.name}`}
                onClick={e => {
                  e.stopPropagation();
                  onDeleteFile(file.id);
                }}
              >
                <Trash2 size={11} />
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderActiveWorkspaceTree = (nested: boolean) => (
    <div className={nested ? 'ide-contest-problem-files' : 'ide-contest-folder-tree'}>
      {/* Quick Create Blank File trigger (QuickCreateFileModal) */}
      {!isExamLocked && (
        <div>
          <button
            type="button"
            data-testid="btn-add-workspace-file"
            title="Tạo tệp trống mới (Alt+N)"
            onClick={() => onOpenQuickCreateFile?.('.cpp')}
            className="ide-sidebar-item is-ui-label"
            style={{
              padding: '4px 7px',
              border: '1px dashed var(--ide-border, var(--border-medium))',
              opacity: 0.9,
              fontSize: '0.7rem',
            }}
          >
            <FilePlus2 size={12} />
            <span>+ File mới (.cpp/.h/.inp)</span>
          </button>
        </div>
      )}

      {/* Sources Group (.cpp / .h) */}
      <div>
        <button
          type="button"
          className="ide-sidebar-section-title"
          onClick={() => setSourcesExpanded(v => !v)}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            color: 'inherit',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          {sourcesExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          <FileCode2 size={11} />
          <span>Sources ({sourceFiles.length})</span>
        </button>
        {sourcesExpanded && (
          <div className="ide-sidebar-list">{sourceFiles.map(renderFileRow)}</div>
        )}
      </div>

      {/* Data Group (.inp / .out / .txt) */}
      <div>
        <button
          type="button"
          className="ide-sidebar-section-title"
          onClick={() => setDataExpanded(v => !v)}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            color: 'inherit',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          {dataExpanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
          <FileText size={11} />
          <span>Data ({dataFiles.length})</span>
        </button>
        {dataExpanded && (
          <div className="ide-sidebar-list">
            {dataFiles.length > 0 ? (
              dataFiles.map(renderFileRow)
            ) : (
              <div style={{ fontSize: '0.66rem', opacity: 0.55, padding: '2px 8px' }}>
                Chưa có tệp .inp / .out
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  const railButtons: Array<{
    id: string;
    testId: string;
    title: string;
    active: boolean;
    onClick: () => void;
    icon: React.ReactNode;
  }> = [
    {
      id: 'projects',
      testId: 'sidebar-tab-projects',
      title: 'Projects & Thư mục Bài Thi (Ẩn/Hiện Sidebar)',
      active: isOpen && activePanel === 'projects',
      onClick: () => onTogglePanel('projects'),
      icon: <Folder size={16} />,
    },
    {
      id: 'symbols',
      testId: 'sidebar-tab-symbols',
      title: 'Symbols Browser — Hàm, Struct, Biến C++',
      active: isOpen && activePanel === 'symbols',
      onClick: () => onTogglePanel('symbols'),
      icon: <Braces size={16} />,
    },
    ...(onOpenQuickOpen
      ? [
          {
            id: 'quick-open',
            testId: 'rail-btn-quick-open',
            title: 'Tìm nhanh tệp / nội dung (Ctrl+P · Ctrl+Shift+F)',
            active: false,
            onClick: () => onOpenQuickOpen('files'),
            icon: <Search size={16} />,
          },
        ]
      : []),
  ];

  const totalSymbols =
    filteredSymbols.functions.length +
    filteredSymbols.structs.length +
    filteredSymbols.globals.length +
    filteredSymbols.macros.length;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        height: '100%',
        flexShrink: 0,
        minHeight: 0,
      }}
    >
      {/* 1. Authentic 38px Left Activity Rail — strictly unique controls */}
      <nav
        className="ide-activity-rail"
        data-testid="ide-activity-rail"
        aria-label="Thanh công cụ bên trái IDE"
      >
        <div className="ide-activity-rail-top">
          {railButtons.map(btn => (
            <button
              key={btn.id}
              type="button"
              data-testid={btn.testId}
              title={btn.title}
              aria-label={btn.title}
              aria-pressed={btn.active}
              onClick={btn.onClick}
              className={`ide-activity-rail-btn ${btn.active ? 'active' : ''}`}
            >
              {btn.icon}
            </button>
          ))}
        </div>
      </nav>

      {/* 2. Collapsible Explorer Panel (Projects | Symbols) */}
      {isOpen && (
        <aside
          className="ide-studio-sidebar"
          data-testid="ide-file-sidebar"
          aria-label="Trình quản lý tệp và ký hiệu C++"
          style={{ width: '212px', minWidth: '198px', maxWidth: '226px' }}
        >
          <div
            className="ide-sidebar-header-strip"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '5px 8px 5px 10px',
              borderBottom: '1px solid var(--ide-border, var(--border-subtle))',
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: '0.67rem',
                fontWeight: 800,
                letterSpacing: '0.07em',
                textTransform: 'uppercase',
                opacity: 0.82,
              }}
            >
              {activePanel === 'projects' ? 'EXPLORER' : `SYMBOLS (${totalSymbols})`}
            </span>
            <button
              type="button"
              className="ide-sidebar-icon-btn"
              title="Thu gọn thanh bên"
              aria-label="Thu gọn thanh bên"
              onClick={() => onTogglePanel(activePanel)}
            >
              <PanelLeftClose size={13} />
            </button>
          </div>

          {activePanel === 'projects' ? (
            <div className="ide-sidebar-scroll ide-contest-folder-tree" data-testid="ide-contest-folder-tree">
              {/* Root Contest / Workspace Folder Header */}
              <div
                className="ide-contest-folder-header"
                data-testid="ide-contest-folder-header"
                title={
                  isOfficialContest
                    ? `${contestFolderName}/ — Thư mục thi đấu cô lập (tách biệt với thư mục luyện tập cá nhân)`
                    : `${contestFolderName}/`
                }
              >
                <span className="ide-contest-folder-title">
                  <FolderOpen size={13} style={{ color: '#f59e0b', flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {contestFolderName}/
                  </span>
                </span>

                {isOfficialContest && (
                  <span
                    className="ide-contest-lock-badge"
                    title="Thư mục thi đấu cô lập — tách biệt hoàn toàn với thư mục luyện tập cá nhân"
                  >
                    <Lock size={9} style={{ verticalAlign: '-1px', marginRight: '2px' }} />
                    THI ĐẤU
                  </span>
                )}
              </div>

              {/* Optional Original Contest Document Entry */}
              {hasOriginalContestDoc && (
                <button
                  type="button"
                  data-testid="btn-sidebar-contest-doc"
                  className="ide-contest-doc-item"
                  onClick={onOpenPeekStatement}
                  title="Mở nhanh Đề thi gốc (Alt+Q)"
                >
                  <span>📑 Đề thi gốc</span>
                </button>
              )}

              {/* Contest Mode: Nested Problem Folders vs Single-Problem Workspace */}
              {isContestMode && contestProblems.length > 0 ? (
                <div className="ide-contest-folder-tree">
                  {contestProblems.map((cp, idx) => {
                    const isCurrent = cp.id === activeProblemId;
                    const folderLabel = `BAI${idx + 1} · ${cp.code}`;
                    return (
                      <div
                        key={cp.id}
                        className={`ide-contest-problem-folder ${isCurrent ? 'is-active' : ''}`}
                        data-testid={`contest-problem-folder-${cp.code}`}
                      >
                        <button
                          type="button"
                          className="ide-contest-problem-header"
                          onClick={() => {
                            if (!isCurrent && onSelectProblem) {
                              onSelectProblem(cp.id);
                            }
                          }}
                          title={`${cp.code} — ${cp.title}`}
                        >
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              minWidth: 0,
                              overflow: 'hidden',
                            }}
                          >
                            {isCurrent ? (
                              <FolderOpen size={13} style={{ flexShrink: 0 }} />
                            ) : (
                              <Folder size={13} style={{ flexShrink: 0, opacity: 0.78 }} />
                            )}
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {folderLabel}
                            </span>
                          </span>

                          {cp.isSolved ? (
                            <span
                              className="ide-contest-problem-score is-solved"
                              title="Đã đạt AC"
                            >
                              ✓
                            </span>
                          ) : cp.bestScore != null ? (
                            <span className="ide-contest-problem-score">
                              {cp.bestScore}
                              {cp.points ? `/${cp.points}` : ''}
                            </span>
                          ) : null}
                        </button>

                        {isCurrent && renderActiveWorkspaceTree(true)}
                      </div>
                    );
                  })}
                </div>
              ) : (
                renderActiveWorkspaceTree(false)
              )}
            </div>
          ) : (
            /* Symbols Browser Tab (Authentic Code::Blocks View + Search) */
            <div className="ide-sidebar-scroll" data-testid="ide-symbols-panel">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ opacity: 0.78, width: '38px', flexShrink: 0 }}>View:</span>
                  <select
                    data-testid="symbols-view-select"
                    className="ide-sidebar-input"
                    value={symbolViewScope}
                    onChange={e =>
                      onChangeSymbolViewScope(e.target.value as 'current' | 'workspace')
                    }
                  >
                    <option value="current">Tệp hiện tại</option>
                    <option value="workspace">Toàn bộ Workspace</option>
                  </select>
                </label>

                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                  }}
                >
                  <span style={{ opacity: 0.78, width: '38px', flexShrink: 0 }}>Search:</span>
                  <input
                    type="text"
                    data-testid="symbols-search-input"
                    className="ide-sidebar-input"
                    placeholder="Tìm hàm, struct, biến..."
                    value={symbolSearch}
                    onChange={e => onChangeSymbolSearch(e.target.value)}
                  />
                </label>
              </div>

              {totalSymbols === 0 ? (
                <div style={{ fontSize: '0.7rem', opacity: 0.65, padding: '8px 6px', lineHeight: 1.45 }}>
                  Chưa phát hiện ký hiệu C++ phù hợp trong phạm vi đang chọn.
                </div>
              ) : (
                <>
                  {/* Functions */}
                  {filteredSymbols.functions.length > 0 && (
                    <div>
                      <div className="ide-sidebar-section-title">
                        Functions ({filteredSymbols.functions.length})
                      </div>
                      <div className="ide-sidebar-list">
                        {filteredSymbols.functions.map((fn, idx) => (
                          <button
                            key={`${fn.fileName || 'cur'}:${fn.name}:${fn.line}:${idx}`}
                            type="button"
                            className="ide-symbol-item"
                            title={`${fn.signature} (dòng ${fn.line})`}
                            onClick={() => onJumpToSymbol(fn.line, fn.fileName)}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              ƒ {fn.name}({fn.params})
                            </span>
                            <span style={{ opacity: 0.55, fontSize: '0.62rem', flexShrink: 0 }}>
                              :{fn.line}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Structs / Classes */}
                  {filteredSymbols.structs.length > 0 && (
                    <div>
                      <div className="ide-sidebar-section-title">
                        Structs / Classes ({filteredSymbols.structs.length})
                      </div>
                      <div className="ide-sidebar-list">
                        {filteredSymbols.structs.map((st, idx) => (
                          <div key={`${st.fileName || 'cur'}:${st.name}:${st.line}:${idx}`}>
                            <button
                              type="button"
                              className="ide-symbol-item"
                              title={`${st.keyword} ${st.name} (dòng ${st.line})`}
                              onClick={() => onJumpToSymbol(st.line, st.fileName)}
                              style={{ fontWeight: 800 }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                ◆ {st.name}
                              </span>
                              <span style={{ opacity: 0.55, fontSize: '0.62rem', flexShrink: 0 }}>
                                :{st.line}
                              </span>
                            </button>
                            {st.fields.map((field, fIdx) => (
                              <button
                                key={`${st.name}:f:${field.name}:${fIdx}`}
                                type="button"
                                className="ide-symbol-item ide-symbol-member"
                                title={`${field.type} ${field.name} (dòng ${field.line})`}
                                onClick={() => onJumpToSymbol(field.line, field.fileName || st.fileName)}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  • {field.name}: {field.type}
                                </span>
                                <span style={{ opacity: 0.5, fontSize: '0.6rem', flexShrink: 0 }}>
                                  :{field.line}
                                </span>
                              </button>
                            ))}
                            {st.methods.map((m, mIdx) => (
                              <button
                                key={`${st.name}:m:${m.name}:${mIdx}`}
                                type="button"
                                className="ide-symbol-item ide-symbol-member"
                                title={`${m.signature || m.name} (dòng ${m.line})`}
                                onClick={() => onJumpToSymbol(m.line, m.fileName || st.fileName)}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  ƒ {m.name}({m.params || ''})
                                </span>
                                <span style={{ opacity: 0.5, fontSize: '0.6rem', flexShrink: 0 }}>
                                  :{m.line}
                                </span>
                              </button>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Global Variables */}
                  {filteredSymbols.globals.length > 0 && (
                    <div>
                      <div className="ide-sidebar-section-title">
                        Global variables ({filteredSymbols.globals.length})
                      </div>
                      <div className="ide-sidebar-list">
                        {filteredSymbols.globals.map((g, idx) => (
                          <button
                            key={`${g.fileName || 'cur'}:${g.name}:${g.line}:${idx}`}
                            type="button"
                            className="ide-symbol-item"
                            title={`${g.type} ${g.name} (dòng ${g.line})`}
                            onClick={() => onJumpToSymbol(g.line, g.fileName)}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              ○ {g.name}: {g.type}
                            </span>
                            <span style={{ opacity: 0.55, fontSize: '0.62rem', flexShrink: 0 }}>
                              :{g.line}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Macros / Typedefs */}
                  {filteredSymbols.macros.length > 0 && (
                    <div>
                      <div className="ide-sidebar-section-title">
                        Macros / Typedefs ({filteredSymbols.macros.length})
                      </div>
                      <div className="ide-sidebar-list">
                        {filteredSymbols.macros.map((m, idx) => (
                          <button
                            key={`${m.fileName || 'cur'}:${m.name}:${m.line}:${idx}`}
                            type="button"
                            className="ide-symbol-item"
                            title={`${m.kind} ${m.name} = ${m.value} (dòng ${m.line})`}
                            onClick={() => onJumpToSymbol(m.line, m.fileName)}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              # {m.name}
                            </span>
                            <span style={{ opacity: 0.55, fontSize: '0.62rem', flexShrink: 0 }}>
                              :{m.line}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </aside>
      )}
    </div>
  );
};

export default ContestWorkspaceSidebar;
