import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileCode2, Folder, Search, X } from 'lucide-react';
import '../../styles/ide-studio.css';

export interface QuickOpenFileItem {
  id: string;
  name: string;
  content: string;
  projectId?: string;
  projectName?: string;
}

export interface QuickOpenModalProps {
  isOpen: boolean;
  initialMode?: 'files' | 'search';
  files: QuickOpenFileItem[];
  activeFileId?: string;
  onClose: () => void;
  onSelectFile: (fileId: string, line?: number, projectId?: string) => void;
}

interface ContentMatchItem {
  key: string;
  fileId: string;
  fileName: string;
  projectId?: string;
  projectName?: string;
  line: number;
  snippet: string;
  matchStart: number;
  matchLength: number;
}

const MAX_SEARCH_MATCHES = 80;

function getFileDotColor(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.cpp')) return '#38bdf8';
  if (lower.endsWith('.h') || lower.endsWith('.hpp')) return '#a78bfa';
  if (lower.endsWith('.md')) return '#f472b6';
  if (lower.endsWith('.inp')) return '#34d399';
  if (lower.endsWith('.out') || lower.endsWith('.ans')) return '#fbbf24';
  return '#94a3b8';
}

function scoreFileMatch(item: QuickOpenFileItem, query: string): number {
  if (!query) return 1;
  const q = query.toLowerCase();
  const name = item.name.toLowerCase();
  const full = item.projectName ? `${item.projectName.toLowerCase()}/${name}` : name;

  if (name === q) return 1000;
  if (name.startsWith(q)) return 800 - (name.length - q.length);
  const subIdx = name.indexOf(q);
  if (subIdx >= 0) return 600 - subIdx * 4 - (name.length - q.length);
  const fullIdx = full.indexOf(q);
  if (fullIdx >= 0) return 450 - fullIdx * 2;

  // Lightweight fuzzy subsequence match on full path
  let qi = 0;
  let score = 200;
  let prev = -1;
  for (let i = 0; i < full.length && qi < q.length; i++) {
    if (full[i] === q[qi]) {
      if (prev >= 0 && i === prev + 1) score += 12;
      prev = i;
      qi++;
    }
  }
  return qi === q.length ? score : -1;
}

export const QuickOpenModal: React.FC<QuickOpenModalProps> = ({
  isOpen,
  initialMode = 'files',
  files,
  activeFileId,
  onClose,
  onSelectFile,
}) => {
  const [mode, setMode] = useState<'files' | 'search'>(initialMode);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setQuery('');
    setSelectedIndex(0);
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose]);

  const matchedFiles = useMemo(() => {
    const trimmed = query.trim();
    const scored: Array<{ item: QuickOpenFileItem; score: number }> = [];
    for (const item of files) {
      const score = scoreFileMatch(item, trimmed);
      if (score >= 0) {
        scored.push({
          item,
          score: score + (item.id === activeFileId && !trimmed ? 50 : 0),
        });
      }
    }
    scored.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
    return scored.map((s) => s.item);
  }, [files, query, activeFileId]);

  const contentMatches = useMemo<ContentMatchItem[]>(() => {
    if (mode !== 'search') return [];
    const q = query.trim();
    if (!q) return [];
    const qLower = q.toLowerCase();
    const out: ContentMatchItem[] = [];

    for (const file of files) {
      if (out.length >= MAX_SEARCH_MATCHES) break;
      const content = file.content || '';
      if (!content) continue;
      const lines = content.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const lineText = lines[i];
        const idx = lineText.toLowerCase().indexOf(qLower);
        if (idx < 0) continue;

        const leadingSpaces = lineText.length - lineText.trimStart().length;
        const trimmedLine = lineText.trim();
        let adjStart = Math.max(0, idx - leadingSpaces);
        let snippet = trimmedLine;

        if (snippet.length > 140) {
          const sliceStart = Math.max(0, adjStart - 40);
          const sliceEnd = Math.min(snippet.length, sliceStart + 140);
          const prefix = sliceStart > 0 ? '…' : '';
          const suffix = sliceEnd < snippet.length ? '…' : '';
          snippet = `${prefix}${snippet.slice(sliceStart, sliceEnd)}${suffix}`;
          adjStart = adjStart - sliceStart + prefix.length;
        }

        out.push({
          key: `${file.id}:${i + 1}:${out.length}`,
          fileId: file.id,
          fileName: file.name,
          projectId: file.projectId,
          projectName: file.projectName,
          line: i + 1,
          snippet,
          matchStart: Math.max(0, adjStart),
          matchLength: q.length,
        });
        if (out.length >= MAX_SEARCH_MATCHES) break;
      }
    }
    return out;
  }, [mode, query, files]);

  const activeListLength = mode === 'files' ? matchedFiles.length : contentMatches.length;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, mode]);

  useEffect(() => {
    if (!listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-quickopen-idx="${selectedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!isOpen || typeof document === 'undefined') return null;

  const commitSelection = (index: number) => {
    if (mode === 'files') {
      const target = matchedFiles[index];
      if (!target) return;
      onSelectFile(target.id, undefined, target.projectId);
      onClose();
    } else {
      const target = contentMatches[index];
      if (!target) return;
      onSelectFile(target.fileId, target.line, target.projectId);
      onClose();
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (activeListLength > 0) {
        setSelectedIndex((prev) => (prev + 1) % activeListLength);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (activeListLength > 0) {
        setSelectedIndex((prev) => (prev - 1 + activeListLength) % activeListLength);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commitSelection(selectedIndex);
    }
  };

  return createPortal(
    <div
      className="ide-quickopen-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="ide-quickopen-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Mở nhanh tệp và tìm kiếm nội dung"
        data-testid="quick-open-modal"
      >
        {/* Header Mode Switcher */}
        <div className="ide-quickopen-header">
          <div className="ide-quickopen-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'files'}
              data-testid="quickopen-tab-files"
              className={`ide-quickopen-tab ${mode === 'files' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('files');
                inputRef.current?.focus();
              }}
            >
              <FileCode2 size={13} />
              <span>Mở tệp (Ctrl+P)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'search'}
              data-testid="quickopen-tab-search"
              className={`ide-quickopen-tab ${mode === 'search' ? 'is-active' : ''}`}
              onClick={() => {
                setMode('search');
                inputRef.current?.focus();
              }}
            >
              <Search size={13} />
              <span>Tìm nội dung (Ctrl+Shift+F)</span>
            </button>
          </div>

          <button
            type="button"
            className="ide-quickfile-close"
            aria-label="Đóng hộp thoại tìm kiếm"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        {/* Search Input */}
        <div className="ide-quickopen-search-bar">
          <Search size={15} className="ide-quickopen-search-icon" />
          <input
            ref={inputRef}
            type="text"
            data-testid="quickopen-input"
            className="ide-quickopen-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={
              mode === 'files'
                ? 'Gõ tên tệp để mở nhanh (vd: main.cpp, helper.h, test1.inp)...'
                : 'Nhập từ khóa, tên hàm hoặc biến cần tìm trong mọi tệp...'
            }
            autoComplete="off"
            spellCheck={false}
          />
          {query && (
            <button
              type="button"
              className="ide-quickopen-clear"
              aria-label="Xóa từ khóa"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Results List */}
        <div ref={listRef} className="ide-quickopen-list" data-testid="quickopen-results">
          {mode === 'files' ? (
            matchedFiles.length === 0 ? (
              <div className="ide-quickopen-empty">
                Không tìm thấy tệp nào khớp với &ldquo;{query}&rdquo;.
              </div>
            ) : (
              matchedFiles.map((file, idx) => {
                const isSelected = idx === selectedIndex;
                const isCurrent = file.id === activeFileId;
                return (
                  <button
                    key={`${file.projectId || 'cur'}:${file.id}`}
                    type="button"
                    data-quickopen-idx={idx}
                    data-testid={`quickopen-file-item-${file.name}`}
                    className={`ide-quickopen-row ${isSelected ? 'is-selected' : ''}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => commitSelection(idx)}
                  >
                    <span className="ide-quickopen-row-main">
                      <span
                        className="ide-file-dot"
                        style={{ backgroundColor: getFileDotColor(file.name) }}
                      />
                      <span className="ide-quickopen-filename">{file.name}</span>
                      {file.projectName && (
                        <span className="ide-quickopen-project-pill">
                          <Folder size={10} />
                          <span>{file.projectName}</span>
                        </span>
                      )}
                    </span>
                    {isCurrent && <span className="ide-quickopen-active-pill">Đang mở</span>}
                  </button>
                );
              })
            )
          ) : !query.trim() ? (
            <div className="ide-quickopen-empty">
              Nhập từ khóa để tìm kiếm tức thì trên toàn bộ {files.length} tệp (tối đa {MAX_SEARCH_MATCHES} kết quả).
            </div>
          ) : contentMatches.length === 0 ? (
            <div className="ide-quickopen-empty">
              Không tìm thấy nội dung nào chứa &ldquo;{query}&rdquo;.
            </div>
          ) : (
            contentMatches.map((m, idx) => {
              const isSelected = idx === selectedIndex;
              const before = m.snippet.slice(0, m.matchStart);
              const hit = m.snippet.slice(m.matchStart, m.matchStart + m.matchLength);
              const after = m.snippet.slice(m.matchStart + m.matchLength);
              return (
                <button
                  key={m.key}
                  type="button"
                  data-quickopen-idx={idx}
                  data-testid={`quickopen-match-item-${idx}`}
                  className={`ide-quickopen-row ide-quickopen-search-row ${isSelected ? 'is-selected' : ''}`}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => commitSelection(idx)}
                >
                  <div className="ide-quickopen-match-head">
                    <span className="ide-quickopen-row-main">
                      <span
                        className="ide-file-dot"
                        style={{ backgroundColor: getFileDotColor(m.fileName) }}
                      />
                      <span className="ide-quickopen-filename">
                        {m.fileName}:{m.line}
                      </span>
                      {m.projectName && (
                        <span className="ide-quickopen-project-pill">
                          <Folder size={10} />
                          <span>{m.projectName}</span>
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="ide-quickopen-snippet">
                    {before}
                    <mark className="ide-quickopen-mark">{hit}</mark>
                    {after}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="ide-quickopen-footer">
          <span>↑↓ Di chuyển · Enter Mở · Esc Đóng</span>
          <span>
            {mode === 'files'
              ? `${matchedFiles.length} tệp`
              : query.trim()
                ? `${contentMatches.length}${contentMatches.length >= MAX_SEARCH_MATCHES ? '+' : ''} kết quả`
                : `${files.length} tệp sẵn sàng`}
          </span>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default QuickOpenModal;
