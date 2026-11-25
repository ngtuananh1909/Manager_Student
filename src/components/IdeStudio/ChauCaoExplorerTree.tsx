/**
 * ChauCao IDE Signature Explorer Tree — Flat VS Code-Style Nested Folder Explorer
 * Pure semantic CSS (.cc-explorer-*, .cc-context-menu*), zero Tailwind, zero templates.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  PanelLeftClose,
  Pencil,
  Plus,
  Trash2,
  X
} from 'lucide-react';
import '../../styles/ide-studio.css';

export interface ExplorerFileItem {
  id: string;
  name: string;
  folder?: string;
  content: string;
}

export interface ChauCaoExplorerTreeProps {
  workspaceName: string;
  workspaces?: Array<{ id: string; name: string; fileCount: number }>;
  activeWorkspaceId?: string;
  onSelectWorkspace?: (id: string) => void;
  onCreateWorkspace?: (name: string) => { error?: string } | void;
  onRenameWorkspace?: (id: string, name: string) => { error?: string } | void;
  onDeleteWorkspace?: (id: string) => void;
  files: ExplorerFileItem[];
  folders: string[];
  activeFileId: string;
  onSelectFile: (fileId: string) => void;
  onOpenQuickCreateFile: (defaultExt?: string, targetFolder?: string) => void;
  onCreateFolder: (folderPath: string) => { error?: string } | void;
  onRenameFile: (fileId: string, newName: string) => { error?: string } | void;
  onDuplicateFile: (fileId: string) => { error?: string } | void;
  onDeleteFile: (fileId: string) => void;
  onRenameFolder: (oldFolderPath: string, newFolderPath: string) => { error?: string } | void;
  onDeleteFolder: (folderPath: string) => void;
  onMoveFileToFolder?: (fileId: string, targetFolder: string) => { error?: string } | void;
  onCollapseSidebar: () => void;
}

interface FolderTreeNode {
  name: string;
  fullPath: string;
  children: Map<string, FolderTreeNode>;
  files: ExplorerFileItem[];
}

type ContextMenuTargetInput =
  | { kind: 'folder'; folderPath: string }
  | { kind: 'file'; file: ExplorerFileItem }
  | { kind: 'empty' };

type ContextMenuTarget = ContextMenuTargetInput & { x: number; y: number };

function normalizeFolder(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/+/g, '/');
}

function getFileDotColor(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.cpp')) return '#38bdf8';
  if (lower.endsWith('.h') || lower.endsWith('.hpp')) return '#c084fc';
  if (lower.endsWith('.inp')) return '#34d399';
  if (lower.endsWith('.out') || lower.endsWith('.ans')) return '#fbbf24';
  if (lower.endsWith('.md')) return '#f472b6';
  return '#94a3b8';
}

function compareNatural(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

function buildFolderTree(folders: string[], files: ExplorerFileItem[]): FolderTreeNode {
  const root: FolderTreeNode = {
    name: '',
    fullPath: '',
    children: new Map(),
    files: []
  };

  const ensureFolderPath = (rawPath: string): FolderTreeNode => {
    const clean = normalizeFolder(rawPath);
    if (!clean) return root;
    const segments = clean.split('/').filter(Boolean);
    let current = root;
    let acc = '';
    for (const seg of segments) {
      acc = acc ? `${acc}/${seg}` : seg;
      let next = current.children.get(seg);
      if (!next) {
        next = {
          name: seg,
          fullPath: acc,
          children: new Map(),
          files: []
        };
        current.children.set(seg, next);
      }
      current = next;
    }
    return current;
  };

  for (const folder of folders || []) {
    ensureFolderPath(folder);
  }
  for (const file of files || []) {
    const targetNode = ensureFolderPath(file.folder || '');
    targetNode.files.push(file);
  }

  return root;
}

function countFilesInSubtree(node: FolderTreeNode): number {
  let total = node.files.length;
  for (const child of node.children.values()) {
    total += countFilesInSubtree(child);
  }
  return total;
}

export const ChauCaoExplorerTree: React.FC<ChauCaoExplorerTreeProps> = ({
  workspaceName,
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace,
  files,
  folders,
  activeFileId,
  onSelectFile,
  onOpenQuickCreateFile,
  onCreateFolder,
  onRenameFile,
  onDuplicateFile,
  onDeleteFile,
  onRenameFolder,
  onDeleteFolder,
  onMoveFileToFolder,
  onCollapseSidebar
}) => {
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [creatingFolderParent, setCreatingFolderParent] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFileId, setRenamingFileId] = useState<string | null>(null);
  const [renamingFolderPath, setRenamingFolderPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [draggingFileId, setDraggingFileId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Inline root workspace creation / rename
  const [workspaceActionMode, setWorkspaceActionMode] = useState<'create' | 'rename' | null>(null);
  const [workspaceDraft, setWorkspaceDraft] = useState('');

  const [inlineError, setInlineError] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null);

  const newFolderInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const workspaceInputRef = useRef<HTMLInputElement | null>(null);

  const treeRoot = useMemo(() => buildFolderTree(folders, files), [folders, files]);

  // Focus inline inputs automatically when toggled
  useEffect(() => {
    if (creatingFolderParent !== null) {
      window.setTimeout(() => newFolderInputRef.current?.focus(), 20);
    }
  }, [creatingFolderParent]);

  useEffect(() => {
    if (renamingFileId || renamingFolderPath) {
      window.setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 20);
    }
  }, [renamingFileId, renamingFolderPath]);

  useEffect(() => {
    if (workspaceActionMode) {
      window.setTimeout(() => {
        workspaceInputRef.current?.focus();
        workspaceInputRef.current?.select();
      }, 20);
    }
  }, [workspaceActionMode]);

  // Close context menu on Escape / outside click / scroll / resize
  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  const toggleFolderExpand = useCallback((folderPath: string) => {
    setCollapsedFolders((prev) => ({ ...prev, [folderPath]: !prev[folderPath] }));
  }, []);

  const openInlineFolderCreate = useCallback((parentPath: string) => {
    setInlineError(null);
    setRenamingFileId(null);
    setRenamingFolderPath(null);
    setNewFolderName('');
    setCreatingFolderParent(parentPath);
    if (parentPath) {
      setCollapsedFolders((prev) => ({ ...prev, [parentPath]: false }));
    }
  }, []);

  const commitNewFolder = useCallback(() => {
    if (creatingFolderParent === null) return;
    const raw = newFolderName.trim().replace(/^\/+|\/+$/g, '');
    if (!raw) {
      setCreatingFolderParent(null);
      setInlineError(null);
      return;
    }
    const fullPath = creatingFolderParent ? `${creatingFolderParent}/${raw}` : raw;
    const res = onCreateFolder(fullPath);
    if (res && typeof res === 'object' && res.error) {
      setInlineError(res.error);
      return;
    }
    setCreatingFolderParent(null);
    setNewFolderName('');
    setSelectedFolder(fullPath);
    setInlineError(null);
  }, [creatingFolderParent, newFolderName, onCreateFolder]);

  const startRenameFile = useCallback((file: ExplorerFileItem) => {
    setInlineError(null);
    setCreatingFolderParent(null);
    setRenamingFolderPath(null);
    setRenamingFileId(file.id);
    setRenameDraft(file.name);
  }, []);

  const commitRenameFile = useCallback(() => {
    if (!renamingFileId) return;
    const next = renameDraft.trim();
    const existing = files.find((f) => f.id === renamingFileId);
    if (!next || (existing && next === existing.name)) {
      setRenamingFileId(null);
      setInlineError(null);
      return;
    }
    const res = onRenameFile(renamingFileId, next);
    if (res && typeof res === 'object' && res.error) {
      setInlineError(res.error);
      return;
    }
    setRenamingFileId(null);
    setInlineError(null);
  }, [renamingFileId, renameDraft, files, onRenameFile]);

  const startRenameFolder = useCallback((folderPath: string) => {
    setInlineError(null);
    setCreatingFolderParent(null);
    setRenamingFileId(null);
    setRenamingFolderPath(folderPath);
    const segments = folderPath.split('/');
    setRenameDraft(segments[segments.length - 1] || folderPath);
  }, []);

  const commitRenameFolder = useCallback(() => {
    if (!renamingFolderPath) return;
    const nextSeg = renameDraft.trim().replace(/^\/+|\/+$/g, '');
    const segments = renamingFolderPath.split('/');
    const oldSeg = segments[segments.length - 1];
    if (!nextSeg || nextSeg === oldSeg) {
      setRenamingFolderPath(null);
      setInlineError(null);
      return;
    }
    const parent = segments.slice(0, -1).join('/');
    const newFullPath = parent ? `${parent}/${nextSeg}` : nextSeg;
    const res = onRenameFolder(renamingFolderPath, newFullPath);
    if (res && typeof res === 'object' && res.error) {
      setInlineError(res.error);
      return;
    }
    if (selectedFolder === renamingFolderPath) {
      setSelectedFolder(newFullPath);
    }
    setRenamingFolderPath(null);
    setInlineError(null);
  }, [renamingFolderPath, renameDraft, onRenameFolder, selectedFolder]);

  const commitWorkspaceAction = useCallback(() => {
    const trimmed = workspaceDraft.trim();
    if (!trimmed) {
      setWorkspaceActionMode(null);
      setInlineError(null);
      return;
    }
    if (workspaceActionMode === 'create' && onCreateWorkspace) {
      const res = onCreateWorkspace(trimmed);
      if (res && typeof res === 'object' && res.error) {
        setInlineError(res.error);
        return;
      }
    } else if (workspaceActionMode === 'rename' && onRenameWorkspace && activeWorkspaceId) {
      const res = onRenameWorkspace(activeWorkspaceId, trimmed);
      if (res && typeof res === 'object' && res.error) {
        setInlineError(res.error);
        return;
      }
    }
    setWorkspaceActionMode(null);
    setWorkspaceDraft('');
    setInlineError(null);
  }, [workspaceActionMode, workspaceDraft, onCreateWorkspace, onRenameWorkspace, activeWorkspaceId]);

  const openContextMenuAt = useCallback((e: React.MouseEvent, target: ContextMenuTargetInput) => {
    e.preventDefault();
    e.stopPropagation();
    const menuW = 212;
    const menuH = target.kind === 'folder' ? 156 : target.kind === 'file' ? 120 : 88;
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - menuW - 8));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - menuH - 8));
    setContextMenu({ ...target, x, y });
  }, []);

  const extractDraggedFileId = useCallback(
    (dt: DataTransfer): string | null => {
      const custom = dt.getData('application/x-chaucao-file');
      if (custom) {
        try {
          const parsed = JSON.parse(custom);
          if (parsed && typeof parsed.fileId === 'string' && parsed.fileId) {
            return parsed.fileId;
          }
        } catch {
          // fall through to text/plain
        }
      }
      const plain = dt.getData('text/plain')?.trim();
      if (plain && files.some((f) => f.id === plain)) {
        return plain;
      }
      return draggingFileId;
    },
    [files, draggingFileId]
  );

  const handleDropToFolder = useCallback(
    (e: React.DragEvent, targetFolder: string) => {
      if (!onMoveFileToFolder) return;
      e.preventDefault();
      e.stopPropagation();
      const fileId = extractDraggedFileId(e.dataTransfer);
      setDragOverTarget(null);
      setDraggingFileId(null);
      if (!fileId) return;

      const sourceFile = files.find((f) => f.id === fileId);
      if (!sourceFile) return;
      const currentFolder = normalizeFolder(sourceFile.folder);
      const normalizedTarget = normalizeFolder(targetFolder);
      if (currentFolder === normalizedTarget) return;

      const res = onMoveFileToFolder(fileId, normalizedTarget);
      if (res && typeof res === 'object' && res.error) {
        setInlineError(res.error);
        return;
      }
      if (normalizedTarget) {
        setCollapsedFolders((prev) => ({ ...prev, [normalizedTarget]: false }));
      }
      setInlineError(null);
    },
    [onMoveFileToFolder, extractDraggedFileId, files]
  );

  const renderInlineFolderCreator = (parentPath: string, depth: number) => {
    if (creatingFolderParent !== parentPath) return null;
    return (
      <div
        className="cc-explorer-inline-row"
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        onClick={(e) => e.stopPropagation()}
      >
        <Folder size={13} className="cc-explorer-folder-icon" />
        <input
          ref={newFolderInputRef}
          type="text"
          className="cc-explorer-inline-input"
          data-testid="input-explorer-new-folder"
          placeholder="Tên thư mục (vd: DP)..."
          value={newFolderName}
          onChange={(e) => {
            setNewFolderName(e.target.value);
            if (inlineError) setInlineError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitNewFolder();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setCreatingFolderParent(null);
              setInlineError(null);
            }
          }}
        />
        <button
          type="button"
          className="cc-explorer-icon-btn"
          title="Tạo thư mục"
          aria-label="Xác nhận tạo thư mục"
          onClick={commitNewFolder}
        >
          <Check size={12} />
        </button>
        <button
          type="button"
          className="cc-explorer-icon-btn"
          title="Hủy"
          aria-label="Hủy tạo thư mục"
          onClick={() => {
            setCreatingFolderParent(null);
            setInlineError(null);
          }}
        >
          <X size={12} />
        </button>
      </div>
    );
  };

  const renderNodeChildren = (node: FolderTreeNode, depth: number): React.ReactNode => {
    const sortedFolders = Array.from(node.children.values()).sort((a, b) => compareNatural(a.name, b.name));
    const sortedFiles = [...node.files].sort((a, b) => compareNatural(a.name, b.name));

    return (
      <>
        {renderInlineFolderCreator(node.fullPath, depth)}

        {sortedFolders.map((folderNode) => {
          const isCollapsed = Boolean(collapsedFolders[folderNode.fullPath]);
          const isSelected = selectedFolder === folderNode.fullPath;
          const isRenaming = renamingFolderPath === folderNode.fullPath;
          const childCount = countFilesInSubtree(folderNode);

          return (
            <div key={`dir:${folderNode.fullPath}`} className="cc-explorer-branch">
              {isRenaming ? (
                <div
                  className="cc-explorer-inline-row"
                  style={{ paddingLeft: `${8 + depth * 12}px` }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <Folder size={13} className="cc-explorer-folder-icon" />
                  <input
                    ref={renameInputRef}
                    type="text"
                    className="cc-explorer-inline-input"
                    data-testid="input-explorer-rename"
                    value={renameDraft}
                    onChange={(e) => {
                      setRenameDraft(e.target.value);
                      if (inlineError) setInlineError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitRenameFolder();
                      } else if (e.key === 'Escape') {
                        e.preventDefault();
                        setRenamingFolderPath(null);
                        setInlineError(null);
                      }
                    }}
                  />
                  <button type="button" className="cc-explorer-icon-btn" onClick={commitRenameFolder} title="Lưu">
                    <Check size={12} />
                  </button>
                  <button
                    type="button"
                    className="cc-explorer-icon-btn"
                    onClick={() => {
                      setRenamingFolderPath(null);
                      setInlineError(null);
                    }}
                    title="Hủy"
                  >
                    <X size={12} />
                  </button>
                </div>
              ) : (
                <div
                  role="treeitem"
                  aria-expanded={!isCollapsed}
                  data-testid={`explorer-folder-${folderNode.fullPath}`}
                  className={`cc-explorer-row cc-explorer-folder-row ${isSelected ? 'is-selected' : ''} ${
                    dragOverTarget === folderNode.fullPath ? 'cc-explorer-drop-target' : ''
                  }`}
                  style={{ paddingLeft: `${8 + depth * 12}px` }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFolder(folderNode.fullPath);
                    toggleFolderExpand(folderNode.fullPath);
                  }}
                  onDragOver={(e) => {
                    if (!onMoveFileToFolder) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverTarget !== folderNode.fullPath) {
                      setDragOverTarget(folderNode.fullPath);
                    }
                  }}
                  onDragLeave={(e) => {
                    e.stopPropagation();
                    if (dragOverTarget === folderNode.fullPath) {
                      setDragOverTarget(null);
                    }
                  }}
                  onDrop={(e) => handleDropToFolder(e, folderNode.fullPath)}
                  onContextMenu={(e) => openContextMenuAt(e, { kind: 'folder', folderPath: folderNode.fullPath })}
                  title={folderNode.fullPath}
                >
                  <span className="cc-explorer-chevron">
                    {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                  </span>
                  {isCollapsed ? (
                    <Folder size={13} className="cc-explorer-folder-icon" />
                  ) : (
                    <FolderOpen size={13} className="cc-explorer-folder-icon" />
                  )}
                  <span className="cc-explorer-name">{folderNode.name}</span>
                  {childCount > 0 && <span className="cc-explorer-count">{childCount}</span>}
                  <span className="cc-explorer-row-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="cc-explorer-icon-btn"
                      title={`Tạo tệp trong ${folderNode.name}`}
                      aria-label={`Tạo tệp trong ${folderNode.name}`}
                      onClick={() => {
                        setSelectedFolder(folderNode.fullPath);
                        setCollapsedFolders((prev) => ({ ...prev, [folderNode.fullPath]: false }));
                        onOpenQuickCreateFile('.cpp', folderNode.fullPath);
                      }}
                    >
                      <FilePlus2 size={11} />
                    </button>
                    <button
                      type="button"
                      className="cc-explorer-icon-btn"
                      title="Đổi tên thư mục"
                      aria-label="Đổi tên thư mục"
                      onClick={() => startRenameFolder(folderNode.fullPath)}
                    >
                      <Pencil size={11} />
                    </button>
                    <button
                      type="button"
                      className="cc-explorer-icon-btn is-danger"
                      title="Xóa thư mục"
                      aria-label="Xóa thư mục"
                      onClick={() => onDeleteFolder(folderNode.fullPath)}
                    >
                      <Trash2 size={11} />
                    </button>
                  </span>
                </div>
              )}

              {!isCollapsed && renderNodeChildren(folderNode, depth + 1)}
            </div>
          );
        })}

        {sortedFiles.map((file) => {
          const isActive = file.id === activeFileId;
          const isRenaming = renamingFileId === file.id;

          if (isRenaming) {
            return (
              <div
                key={file.id}
                className="cc-explorer-inline-row"
                style={{ paddingLeft: `${20 + depth * 12}px` }}
                onClick={(e) => e.stopPropagation()}
              >
                <span className="cc-explorer-file-dot" style={{ background: getFileDotColor(renameDraft || file.name) }} />
                <input
                  ref={renameInputRef}
                  type="text"
                  className="cc-explorer-inline-input"
                  data-testid="input-explorer-rename"
                  value={renameDraft}
                  onChange={(e) => {
                    setRenameDraft(e.target.value);
                    if (inlineError) setInlineError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitRenameFile();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      setRenamingFileId(null);
                      setInlineError(null);
                    }
                  }}
                />
                <button type="button" className="cc-explorer-icon-btn" onClick={commitRenameFile} title="Lưu">
                  <Check size={12} />
                </button>
                <button
                  type="button"
                  className="cc-explorer-icon-btn"
                  onClick={() => {
                    setRenamingFileId(null);
                    setInlineError(null);
                  }}
                  title="Hủy"
                >
                  <X size={12} />
                </button>
              </div>
            );
          }

          return (
            <div
              key={file.id}
              role="treeitem"
              aria-selected={isActive}
              data-testid={`explorer-file-${file.id}`}
              draggable={true}
              className={`cc-explorer-row cc-explorer-file-row ${isActive ? 'is-active' : ''} ${
                draggingFileId === file.id ? 'cc-tab-dragging' : ''
              }`}
              style={{ paddingLeft: `${20 + depth * 12}px` }}
              onDragStart={(e) => {
                e.stopPropagation();
                setDraggingFileId(file.id);
                e.dataTransfer.effectAllowed = 'copyMove';
                e.dataTransfer.setData(
                  'application/x-chaucao-file',
                  JSON.stringify({ fileId: file.id, source: 'explorer' })
                );
                e.dataTransfer.setData('text/plain', file.id);
              }}
              onDragEnd={() => {
                setDraggingFileId(null);
                setDragOverTarget(null);
              }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedFolder(normalizeFolder(file.folder));
                onSelectFile(file.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onSelectFile(file.id);
              }}
              onContextMenu={(e) => openContextMenuAt(e, { kind: 'file', file })}
              title={file.folder ? `${file.folder}/${file.name}` : file.name}
            >
              <span className="cc-explorer-file-dot" style={{ background: getFileDotColor(file.name) }} />
              <span className="cc-explorer-name is-mono">{file.name}</span>
              <span className="cc-explorer-row-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="cc-explorer-icon-btn"
                  title="Đổi tên tệp"
                  aria-label={`Đổi tên ${file.name}`}
                  onClick={() => startRenameFile(file)}
                >
                  <Pencil size={11} />
                </button>
                {files.length > 1 && (
                  <button
                    type="button"
                    className="cc-explorer-icon-btn is-danger"
                    title="Xóa tệp"
                    aria-label={`Xóa ${file.name}`}
                    onClick={() => onDeleteFile(file.id)}
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </span>
            </div>
          );
        })}
      </>
    );
  };

  return (
    <div className="cc-explorer-root" data-testid="chaucao-explorer-tree">
      {/* 1. Single-Line EXPLORER Header */}
      <div className="cc-explorer-header">
        <span className="cc-explorer-title">EXPLORER</span>
        <div className="cc-explorer-header-actions">
          <button
            type="button"
            className="cc-explorer-icon-btn"
            data-testid="btn-explorer-new-file"
            title={selectedFolder ? `Tạo tệp mới trong ${selectedFolder} (Alt+N)` : 'Tạo tệp mới (Alt+N)'}
            aria-label="Tạo tệp mới"
            onClick={() => onOpenQuickCreateFile('.cpp', selectedFolder || '')}
          >
            <FilePlus2 size={13} />
          </button>
          <button
            type="button"
            className="cc-explorer-icon-btn"
            data-testid="btn-explorer-new-folder"
            title={selectedFolder ? `Tạo thư mục con trong ${selectedFolder}` : 'Tạo thư mục mới'}
            aria-label="Tạo thư mục mới"
            onClick={() => openInlineFolderCreate(selectedFolder || '')}
          >
            <FolderPlus size={13} />
          </button>
          <button
            type="button"
            className="cc-explorer-icon-btn"
            data-testid="btn-explorer-collapse"
            title="Thu gọn Explorer (Ctrl+Shift+E)"
            aria-label="Thu gọn Explorer"
            onClick={onCollapseSidebar}
          >
            <PanelLeftClose size={13} />
          </button>
        </div>
      </div>

      {/* 2. Compact Root Workspace Bar */}
      <div
        className={`cc-explorer-root-bar ${dragOverTarget === '' ? 'cc-explorer-drop-target' : ''}`}
        data-testid="explorer-root-bar"
        onClick={() => setSelectedFolder('')}
        onDragOver={(e) => {
          if (!onMoveFileToFolder) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverTarget !== '') {
            setDragOverTarget('');
          }
        }}
        onDragLeave={(e) => {
          e.stopPropagation();
          if (dragOverTarget === '') {
            setDragOverTarget(null);
          }
        }}
        onDrop={(e) => handleDropToFolder(e, '')}
        title={`Thư mục gốc: ${workspaceName}`}
      >
        <FolderOpen size={13} className="cc-explorer-root-icon" />
        {workspaces && workspaces.length > 1 && onSelectWorkspace ? (
          <select
            className="cc-explorer-workspace-select"
            data-testid="explorer-workspace-select"
            aria-label="Chọn workspace"
            value={activeWorkspaceId || workspaces[0]?.id || ''}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => {
              setSelectedFolder('');
              onSelectWorkspace(e.target.value);
            }}
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.fileCount})
              </option>
            ))}
          </select>
        ) : (
          <span className="cc-explorer-root-name">{workspaceName}</span>
        )}

        <span className="cc-explorer-root-actions" onClick={(e) => e.stopPropagation()}>
          {onCreateWorkspace && (
            <button
              type="button"
              className="cc-explorer-icon-btn"
              data-testid="btn-explorer-new-workspace"
              title="Tạo thư mục Workspace mới"
              aria-label="Tạo thư mục Workspace mới"
              onClick={() => {
                setInlineError(null);
                setWorkspaceDraft('');
                setWorkspaceActionMode('create');
              }}
            >
              <Plus size={12} />
            </button>
          )}
          {onRenameWorkspace && activeWorkspaceId && (
            <button
              type="button"
              className="cc-explorer-icon-btn"
              title="Đổi tên Workspace"
              aria-label="Đổi tên Workspace"
              onClick={() => {
                setInlineError(null);
                setWorkspaceDraft(workspaceName);
                setWorkspaceActionMode('rename');
              }}
            >
              <Pencil size={11} />
            </button>
          )}
          {onDeleteWorkspace && activeWorkspaceId && workspaces && workspaces.length > 1 && (
            <button
              type="button"
              className="cc-explorer-icon-btn is-danger"
              title="Xóa Workspace hiện tại"
              aria-label="Xóa Workspace hiện tại"
              onClick={() => onDeleteWorkspace(activeWorkspaceId)}
            >
              <Trash2 size={11} />
            </button>
          )}
        </span>
      </div>

      {/* Inline Workspace Create / Rename Bar */}
      {workspaceActionMode && (
        <div className="cc-explorer-inline-row cc-explorer-workspace-edit">
          <input
            ref={workspaceInputRef}
            type="text"
            className="cc-explorer-inline-input"
            data-testid="input-explorer-workspace-name"
            placeholder={workspaceActionMode === 'create' ? 'Tên workspace mới...' : 'Tên mới...'}
            value={workspaceDraft}
            onChange={(e) => {
              setWorkspaceDraft(e.target.value);
              if (inlineError) setInlineError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                commitWorkspaceAction();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setWorkspaceActionMode(null);
                setInlineError(null);
              }
            }}
          />
          <button type="button" className="cc-explorer-icon-btn" onClick={commitWorkspaceAction} title="Xác nhận">
            <Check size={12} />
          </button>
          <button
            type="button"
            className="cc-explorer-icon-btn"
            onClick={() => {
              setWorkspaceActionMode(null);
              setInlineError(null);
            }}
            title="Hủy"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {inlineError && (
        <div className="cc-explorer-error" role="alert">
          <span>{inlineError}</span>
          <button type="button" className="cc-explorer-icon-btn" onClick={() => setInlineError(null)} aria-label="Đóng lỗi">
            <X size={11} />
          </button>
        </div>
      )}

      {/* 3. Hierarchical Real Folder Tree */}
      <div
        role="tree"
        aria-label="Cây thư mục mã nguồn"
        className="cc-explorer-tree-scroll"
        onClick={() => setSelectedFolder('')}
        onContextMenu={(e) => openContextMenuAt(e, { kind: 'empty' })}
      >
        {renderNodeChildren(treeRoot, 0)}

        {files.length === 0 && folders.length === 0 && creatingFolderParent === null && (
          <div className="cc-explorer-empty">
            Chưa có tệp nào. Nhấp chuột phải hoặc bấm biểu tượng + để tạo tệp trắng.
          </div>
        )}
      </div>

      {/* 4. Right-Click Context Menu Portal */}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="cc-context-menu"
            data-testid="explorer-context-menu"
            role="menu"
            style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
            onClick={(e) => e.stopPropagation()}
          >
            {contextMenu.kind === 'folder' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    const target = contextMenu.folderPath;
                    setContextMenu(null);
                    setSelectedFolder(target);
                    setCollapsedFolders((prev) => ({ ...prev, [target]: false }));
                    onOpenQuickCreateFile('.cpp', target);
                  }}
                >
                  <FilePlus2 size={13} />
                  <span>Tạo tệp trong thư mục này</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    const target = contextMenu.folderPath;
                    setContextMenu(null);
                    openInlineFolderCreate(target);
                  }}
                >
                  <FolderPlus size={13} />
                  <span>Tạo thư mục con</span>
                </button>
                <div className="cc-context-menu-divider" />
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    const target = contextMenu.folderPath;
                    setContextMenu(null);
                    startRenameFolder(target);
                  }}
                >
                  <Pencil size={13} />
                  <span>Đổi tên thư mục</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item is-danger"
                  onClick={() => {
                    const target = contextMenu.folderPath;
                    setContextMenu(null);
                    onDeleteFolder(target);
                  }}
                >
                  <Trash2 size={13} />
                  <span>Xóa thư mục</span>
                </button>
              </>
            )}

            {contextMenu.kind === 'file' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    const f = contextMenu.file;
                    setContextMenu(null);
                    startRenameFile(f);
                  }}
                >
                  <Pencil size={13} />
                  <span>Đổi tên tệp</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    const f = contextMenu.file;
                    setContextMenu(null);
                    const res = onDuplicateFile(f.id);
                    if (res && typeof res === 'object' && res.error) {
                      setInlineError(res.error);
                    }
                  }}
                >
                  <Copy size={13} />
                  <span>Nhân bản tệp</span>
                </button>
                {files.length > 1 && (
                  <>
                    <div className="cc-context-menu-divider" />
                    <button
                      type="button"
                      role="menuitem"
                      className="cc-context-menu-item is-danger"
                      onClick={() => {
                        const f = contextMenu.file;
                        setContextMenu(null);
                        onDeleteFile(f.id);
                      }}
                    >
                      <Trash2 size={13} />
                      <span>Xóa tệp</span>
                    </button>
                  </>
                )}
              </>
            )}

            {contextMenu.kind === 'empty' && (
              <>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    setContextMenu(null);
                    onOpenQuickCreateFile('.cpp', '');
                  }}
                >
                  <FilePlus2 size={13} />
                  <span>Tạo tệp mới (Alt+N)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cc-context-menu-item"
                  onClick={() => {
                    setContextMenu(null);
                    openInlineFolderCreate('');
                  }}
                >
                  <FolderPlus size={13} />
                  <span>Tạo thư mục mới</span>
                </button>
              </>
            )}
          </div>,
          document.body
        )}
    </div>
  );
};

export default ChauCaoExplorerTree;
