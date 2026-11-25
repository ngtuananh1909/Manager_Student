/**
 * ChauCao IDE Unified CP Test Runner Panel (CP Editor Multi-Test Cards + cerr Debug + freopen Badge)
 * Compiles ONCE via POST /api/workspace/batch-run, supports live-editable .inp/.out file pairs,
 * inline quick cards, side-by-side WA line diff, and isolated Debug (cerr) box.
 * Zero Tailwind, pure semantic CSS (.cc-runner-*), zero pre-filled solution templates.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileCode2,
  FilePlus2,
  FileText,
  Loader2,
  Paperclip,
  Play,
  Plus,
  Save,
  Terminal,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import '../../styles/ide-studio.css';

export interface ChauCaoTestRunnerPanelProps {
  serverUrl: string;
  projectId?: string;
  projectFiles: Array<{ id: string; name: string; folder?: string; content: string }>;
  cppFiles: Array<{ id: string; name: string; folder?: string; content: string }>;
  activeFile: { id: string; name: string; folder?: string; content: string } | null;
  runTargetCppId: string;
  onChangeRunTargetCppId: (id: string) => void;
  extraHeaders: Array<{ name: string; content: string }>;
  detectedFreopen?: { inputFile: string; outputFile: string } | null;
  runAllTriggerRef?: React.MutableRefObject<(() => void) | null>;
  onEditWorkspaceFile: (fileId: string, nextContent: string) => void;
  onCreateTestFilePair: (
    baseName: string,
    inputContent: string,
    expectedContent: string,
    folder?: string
  ) => void;
  onOpenFileById: (fileId: string) => void;
  onSaveOutputToFile?: (content: string) => void;
  onWriteFreopenOutput?: (outputFileName: string, content: string, folder?: string) => void;
  onDiagnostics?: (diagnostics: any[], rawOutput: string) => void;
  onRunStatusChange?: (running: boolean) => void;
  externalStdinInject?: { seq: number; input: string } | null;
  externalAttachFileIds?: { seq: number; fileIds: string[] } | null;
  getLatestFileContent?: (fileId: string) => string | undefined;
  onBeforeRun?: () => void;
}

interface InlineRunnerCard {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
}

interface RunnerCardItem {
  id: string;
  name: string;
  source: 'file' | 'inline';
  inpFileId?: string;
  inpDisplayName?: string;
  inpBaseName?: string;
  inpFolder?: string;
  expectedFileId?: string;
  expectedDisplayName?: string;
  isFreopenMatch?: boolean;
  input: string;
  expectedOutput: string;
}

interface BatchResultItem {
  id: string;
  name: string;
  status: 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'RAN' | string;
  timeMs: number | null;
  memoryMb?: number | null;
  memoryKb?: number | null;
  actualOutput: string;
  expectedOutput?: string;
  diffLine?: number | null;
  actualLine?: string;
  expectedLine?: string;
  stderr?: string;
  error?: string;
}

const MAX_RUNNER_TESTS = 25;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const LARGE_TEXTAREA_THRESHOLD = 200 * 1024;
const DISPLAY_STDOUT_CAP = 64 * 1024;

function getStem(fileName: string): { stem: string; ext: string } {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return { stem: fileName, ext: '' };
  return { stem: fileName.slice(0, dot), ext: fileName.slice(dot).toLowerCase() };
}

function normalizeFolder(raw?: string): string {
  return (raw || '').trim().replace(/^\/+|\/+$/g, '');
}

function formatRelPath(file: { name: string; folder?: string }): string {
  const folder = normalizeFolder(file.folder);
  return folder ? `${folder}/${file.name}` : file.name;
}

function getNextPairBaseName(files: Array<{ name: string; folder?: string }>, targetFolder: string): string {
  const folderNorm = normalizeFolder(targetFolder).toLowerCase();
  const existingInFolder = new Set(
    files
      .filter((f) => normalizeFolder(f.folder).toLowerCase() === folderNorm)
      .map((f) => f.name.toLowerCase())
  );
  for (let i = 1; i <= 99; i++) {
    const base = `test${i}`;
    if (
      !existingInFolder.has(`${base}.inp`) &&
      !existingInFolder.has(`${base}.out`) &&
      !existingInFolder.has(`${base}.ans`)
    ) {
      return base;
    }
  }
  return `test_${Date.now().toString(36).slice(-3)}`;
}

function formatMemory(res: BatchResultItem): string | null {
  if (typeof res.memoryMb === 'number' && Number.isFinite(res.memoryMb) && res.memoryMb > 0) {
    return `${res.memoryMb.toFixed(1)} MB`;
  }
  if (typeof res.memoryKb === 'number' && Number.isFinite(res.memoryKb) && res.memoryKb > 0) {
    return `${(res.memoryKb / 1024).toFixed(1)} MB`;
  }
  return null;
}

function getVerdictClass(status: string): string {
  switch (status) {
    case 'AC':
      return 'is-ac';
    case 'WA':
      return 'is-wa';
    case 'TLE':
      return 'is-tle';
    case 'MLE':
      return 'is-mle';
    case 'RE':
      return 'is-re';
    default:
      return 'is-ran';
  }
}

export const ChauCaoTestRunnerPanel: React.FC<ChauCaoTestRunnerPanelProps> = ({
  serverUrl,
  projectId,
  projectFiles,
  cppFiles,
  activeFile,
  runTargetCppId,
  onChangeRunTargetCppId,
  extraHeaders,
  detectedFreopen,
  runAllTriggerRef,
  onEditWorkspaceFile,
  onCreateTestFilePair,
  onOpenFileById,
  onSaveOutputToFile,
  onWriteFreopenOutput,
  onDiagnostics,
  onRunStatusChange,
  externalStdinInject,
  externalAttachFileIds,
  getLatestFileContent,
  onBeforeRun
}) => {
  const [inlineCards, setInlineCards] = useState<InlineRunnerCard[]>([
    { id: 'inline_1', name: 'Test #1', input: '', expectedOutput: '' }
  ]);
  // Opt-in file attachment ONLY — never auto-pin workspace main.inp/main.out!
  const [attachedInpFileIds, setAttachedInpFileIds] = useState<string[]>([]);
  const [fileExpectedOverrides, setFileExpectedOverrides] = useState<Record<string, string>>({});
  const [expectedVisibleByCard, setExpectedVisibleByCard] = useState<Record<string, boolean>>({});
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);

  const [collapsedCards, setCollapsedCards] = useState<Record<string, boolean>>({});
  const [forceEditLargeIds, setForceEditLargeIds] = useState<Record<string, boolean>>({});

  const [isRunning, setIsRunning] = useState(false);
  const [runningCardId, setRunningCardId] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [compileErrorText, setCompileErrorText] = useState<string | null>(null);
  const [compileTimeMs, setCompileTimeMs] = useState<number | null>(null);
  const [serverDetectedFreopen, setServerDetectedFreopen] = useState<{
    inputFile: string;
    outputFile: string;
  } | null>(null);
  const [resultsById, setResultsById] = useState<Record<string, BatchResultItem>>({});
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);

  const fileUploadInputRef = useRef<HTMLInputElement | null>(null);
  const attachMenuRef = useRef<HTMLDivElement | null>(null);
  const lastInjectSeqRef = useRef<number>(0);
  const lastAttachSeqRef = useRef<number>(0);

  // Reset attached .inp file IDs cleanly when switching workspace projects
  useEffect(() => {
    setAttachedInpFileIds([]);
    setFileExpectedOverrides({});
    setAttachMenuOpen(false);
  }, [projectId]);

  // Close `+ Gắn .inp` dropdown on outside click or Escape
  useEffect(() => {
    if (!attachMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAttachMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [attachMenuOpen]);

  // Attach explicitly requested workspace .inp file IDs (e.g., from `+ .inp/.out` or Problem Side Pane)
  useEffect(() => {
    if (!externalAttachFileIds || !externalAttachFileIds.seq) return;
    if (externalAttachFileIds.seq === lastAttachSeqRef.current) return;
    lastAttachSeqRef.current = externalAttachFileIds.seq;
    const incomingIds = Array.isArray(externalAttachFileIds.fileIds)
      ? externalAttachFileIds.fileIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    if (incomingIds.length === 0) return;

    setAttachedInpFileIds((prev) => {
      const next = [...prev];
      for (const id of incomingIds) {
        if (!next.includes(id)) next.push(id);
      }
      return next;
    });
    setCollapsedCards((prev) => {
      const next = { ...prev };
      for (const id of incomingIds) {
        next[`file_${id}`] = false;
      }
      return next;
    });
  }, [externalAttachFileIds]);

  const activeFreopen = detectedFreopen || serverDetectedFreopen;
  const freopenInLower = (activeFreopen?.inputFile || '').trim().toLowerCase();
  const freopenOutLower = (activeFreopen?.outputFile || '').trim().toLowerCase();
  const activeFolderLower = normalizeFolder(activeFile?.folder).toLowerCase();

  // Discover all available workspace .inp files & their paired expected .ans/.out files
  // (NEVER bind the active freopen output sink file as expectedOutput, and NEVER auto-pin!)
  const workspaceInpCatalog = useMemo(() => {
    const inpFiles: Array<{
      id: string;
      name: string;
      folder: string;
      stem: string;
      content: string;
      isFreopenMatch: boolean;
      inActiveFolder: boolean;
      matchedExpected?: { id: string; name: string; folder: string; ext: string; content: string };
    }> = [];
    const expectedByFolderStem = new Map<
      string,
      { id: string; name: string; folder: string; ext: string; content: string }
    >();
    const expectedByGlobalStem = new Map<
      string,
      { id: string; name: string; folder: string; ext: string; content: string }
    >();

    for (const f of projectFiles) {
      const { stem, ext } = getStem(f.name);
      const folder = normalizeFolder(f.folder);
      const stemKey = stem.toLowerCase();
      const scopedKey = `${folder.toLowerCase()}::${stemKey}`;
      const lowerName = f.name.toLowerCase();

      if (ext === '.inp' || (freopenInLower && lowerName === freopenInLower)) {
        const isFreopenMatch = Boolean(freopenInLower && lowerName === freopenInLower);
        inpFiles.push({
          id: f.id,
          name: f.name,
          folder,
          stem,
          content: f.content,
          isFreopenMatch,
          inActiveFolder: folder.toLowerCase() === activeFolderLower
        });
      } else if (ext === '.ans' || ext === '.out') {
        // Never treat the freopen output sink file (e.g. BAI1.OUT) as an expected answer key!
        if (ext === '.out' && freopenOutLower && lowerName === freopenOutLower) {
          continue;
        }
        const prevScoped = expectedByFolderStem.get(scopedKey);
        if (!prevScoped || ext === '.ans') {
          expectedByFolderStem.set(scopedKey, {
            id: f.id,
            name: f.name,
            folder,
            ext,
            content: f.content
          });
        }
        const prevGlobal = expectedByGlobalStem.get(stemKey);
        if (!prevGlobal || ext === '.ans') {
          expectedByGlobalStem.set(stemKey, {
            id: f.id,
            name: f.name,
            folder,
            ext,
            content: f.content
          });
        }
      }
    }

    inpFiles.sort((a, b) => {
      if (a.isFreopenMatch !== b.isFreopenMatch) return a.isFreopenMatch ? -1 : 1;
      if (a.isFreopenMatch && b.isFreopenMatch && a.inActiveFolder !== b.inActiveFolder) {
        return a.inActiveFolder ? -1 : 1;
      }
      return formatRelPath(a).localeCompare(formatRelPath(b), undefined, { numeric: true });
    });

    return inpFiles.map((inp) => {
      const scopedKey = `${inp.folder.toLowerCase()}::${inp.stem.toLowerCase()}`;
      const matched = expectedByFolderStem.get(scopedKey) || expectedByGlobalStem.get(inp.stem.toLowerCase());
      return { ...inp, matchedExpected: matched };
    });
  }, [projectFiles, freopenInLower, freopenOutLower, activeFolderLower]);

  // Smart freopen fallback file (used only when an executed card has empty input and workspace has matching freopen input file)
  const freopenFallbackFile = useMemo(() => {
    if (!freopenInLower) return null;
    const matches = projectFiles.filter((f) => f.name.toLowerCase() === freopenInLower);
    if (matches.length === 0) return null;
    const sameFolder = matches.find(
      (f) => normalizeFolder(f.folder).toLowerCase() === activeFolderLower
    );
    return sameFolder || matches[0];
  }, [projectFiles, freopenInLower, activeFolderLower]);

  const attachedSet = useMemo(() => new Set(attachedInpFileIds), [attachedInpFileIds]);

  const unattachedWorkspaceInpFiles = useMemo(
    () => workspaceInpCatalog.filter((f) => !attachedSet.has(f.id)),
    [workspaceInpCatalog, attachedSet]
  );

  // Only render file-backed cards that the user explicitly attached!
  const fileBackedCards = useMemo<RunnerCardItem[]>(() => {
    return workspaceInpCatalog
      .filter((inp) => attachedSet.has(inp.id))
      .map((inp) => {
        const cardId = `file_${inp.id}`;
        const matched = inp.matchedExpected;
        return {
          id: cardId,
          name: inp.folder ? `${inp.folder}/${inp.stem}` : inp.stem,
          source: 'file',
          inpFileId: inp.id,
          inpDisplayName: formatRelPath(inp),
          inpBaseName: inp.name,
          inpFolder: inp.folder,
          expectedFileId: matched?.id,
          expectedDisplayName: matched ? formatRelPath(matched) : undefined,
          isFreopenMatch: inp.isFreopenMatch,
          input: inp.content,
          expectedOutput: matched ? matched.content : (fileExpectedOverrides[cardId] ?? '')
        };
      });
  }, [workspaceInpCatalog, attachedSet, fileExpectedOverrides]);

  // Combine explicitly attached file cards & inline cards cleanly:
  // Keep Test #1 (inline_1) available by default; hide untouched empty inline_1 only when user explicitly attached file cards.
  const allCards = useMemo<RunnerCardItem[]>(() => {
    const visibleInlines = inlineCards.filter((ic) => {
      if (
        fileBackedCards.length > 0 &&
        ic.id === 'inline_1' &&
        !ic.input &&
        !ic.expectedOutput &&
        !resultsById[ic.id]
      ) {
        return false;
      }
      return true;
    });

    const mappedInlines: RunnerCardItem[] = visibleInlines.map((ic) => ({
      id: ic.id,
      name: ic.name,
      source: 'inline',
      input: ic.input,
      expectedOutput: ic.expectedOutput
    }));

    const combined = [...fileBackedCards, ...mappedInlines];
    if (combined.length === 0) {
      return [
        {
          id: 'inline_1',
          name: 'Test #1',
          source: 'inline',
          input: '',
          expectedOutput: ''
        }
      ];
    }
    return combined;
  }, [fileBackedCards, inlineCards, resultsById]);

  // Handle external stdin injection (e.g. "Nạp vào Input" from Problem Link Drawer)
  useEffect(() => {
    if (!externalStdinInject || !externalStdinInject.seq) return;
    if (externalStdinInject.seq === lastInjectSeqRef.current) return;
    lastInjectSeqRef.current = externalStdinInject.seq;

    setInlineCards((prev) => {
      const existing = prev.find((c) => c.id === 'inline_1');
      if (existing) {
        return prev.map((c) => (c.id === 'inline_1' ? { ...c, input: externalStdinInject.input } : c));
      }
      return [
        {
          id: 'inline_1',
          name: 'Test #1',
          input: externalStdinInject.input,
          expectedOutput: ''
        },
        ...prev
      ];
    });
    setCollapsedCards((prev) => ({ ...prev, inline_1: false }));
    setRunError(null);
  }, [externalStdinInject]);

  const targetCpp = useMemo(() => {
    if (runTargetCppId) {
      const found = cppFiles.find((f) => f.id === runTargetCppId);
      if (found) return found;
    }
    if (activeFile && activeFile.name.toLowerCase().endsWith('.cpp')) {
      return activeFile;
    }
    return cppFiles[0] || null;
  }, [runTargetCppId, cppFiles, activeFile]);

  const summaryStats = useMemo(() => {
    let passed = 0;
    let failed = 0;
    let ran = 0;
    for (const card of allCards) {
      const r = resultsById[card.id];
      if (!r) continue;
      ran++;
      if (r.status === 'AC') passed++;
      else if (r.status === 'WA' || r.status === 'TLE' || r.status === 'MLE' || r.status === 'RE') {
        failed++;
      }
    }
    return { passed, failed, ran, total: allCards.length };
  }, [allCards, resultsById]);

  const executeCards = useCallback(
    async (cardsToRun: RunnerCardItem[], singleCardId: string | null = null) => {
      if (isRunning) return;
      onBeforeRun?.();

      const liveCode = targetCpp
        ? (getLatestFileContent?.(targetCpp.id) ?? targetCpp.content)
        : '';

      if (!targetCpp || !liveCode.trim()) {
        setRunError('Vui lòng chọn một tệp .cpp có mã nguồn trước khi chạy.');
        return;
      }
      if (cardsToRun.length === 0) {
        setRunError('Chưa có test case nào để chạy.');
        return;
      }

      const capped = cardsToRun.slice(0, MAX_RUNNER_TESTS);
      setIsRunning(true);
      setRunningCardId(singleCardId);
      setRunError(null);
      setCompileErrorText(null);
      onRunStatusChange?.(true);

      // Auto-expand every ran card so Output is immediately visible!
      setCollapsedCards((prev) => {
        const next = { ...prev };
        for (const c of capped) {
          next[c.id] = false;
        }
        return next;
      });

      // Clear stale results for the cards being executed so the live spinner renders cleanly
      setResultsById((prev) => {
        const next = singleCardId ? { ...prev } : {};
        if (singleCardId) {
          delete next[singleCardId];
        }
        return next;
      });

      // Resolve fresh freopen fallback input once (if workspace has matching non-empty input file)
      const fallbackFreopenInput = freopenFallbackFile
        ? (getLatestFileContent?.(freopenFallbackFile.id) ?? freopenFallbackFile.content)
        : '';

      const liveHeaders = extraHeaders.map((h) => h);

      try {
        const res = await apiFetch(`${serverUrl}/api/workspace/batch-run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: liveCode,
            fileName: targetCpp.name,
            extraHeaders: liveHeaders,
            tests: capped.map((c) => {
              let liveInput =
                c.source === 'file' && c.inpFileId
                  ? (getLatestFileContent?.(c.inpFileId) ?? c.input)
                  : c.input;
              if (!liveInput.trim() && fallbackFreopenInput.trim()) {
                liveInput = fallbackFreopenInput;
              }
              const liveExpected =
                c.source === 'file' && c.expectedFileId
                  ? (getLatestFileContent?.(c.expectedFileId) ?? c.expectedOutput)
                  : c.expectedOutput;

              return {
                id: c.id,
                name: c.name,
                input: liveInput,
                expectedOutput: liveExpected !== '' ? liveExpected : undefined
              };
            })
          })
        });

        const data = await res.json().catch(() => null);
        if (!res.ok || !data || typeof data !== 'object') {
          setRunError(data?.error || data?.message || `Lỗi máy chủ (${res.status}).`);
          return;
        }

        setCompileTimeMs(typeof data.compileTimeMs === 'number' ? data.compileTimeMs : null);
        if (data.detectedFreopen !== undefined) {
          setServerDetectedFreopen(data.detectedFreopen || null);
        }

        if (data.compileOk === false) {
          const errStr = data.compileError || 'Lỗi biên dịch C++ (CE).';
          setCompileErrorText(errStr);
          onDiagnostics?.(Array.isArray(data.diagnostics) ? data.diagnostics : [], errStr);
          return;
        }

        onDiagnostics?.([], '');
        const incoming = Array.isArray(data.results) ? (data.results as BatchResultItem[]) : [];
        setResultsById((prev) => {
          const next = singleCardId ? { ...prev } : {};
          for (const item of incoming) {
            next[item.id] = item;
          }
          return next;
        });

        // Automatically write freopen output file (e.g. BAI1.OUT) back to workspace so it opens & updates live!
        const effectiveFreopen = data.detectedFreopen || detectedFreopen || serverDetectedFreopen;
        const outName = (effectiveFreopen?.outputFile || '').trim();
        const inLower = (effectiveFreopen?.inputFile || '').trim().toLowerCase();
        if (outName && onWriteFreopenOutput && incoming.length > 0) {
          const runnableResults = incoming.filter(
            (r) => r.status === 'OK' || r.status === 'AC' || r.status === 'WA' || r.status === 'RAN'
          );
          if (runnableResults.length > 0) {
            const cardById = new Map(capped.map((c) => [c.id, c]));
            const matchedResult = runnableResults.find((r) => {
              const card = cardById.get(r.id);
              if (!card) return false;
              if (card.isFreopenMatch) return true;
              return Boolean(inLower && card.inpBaseName && card.inpBaseName.toLowerCase() === inLower);
            });
            const targetResult = matchedResult || runnableResults[0];
            onWriteFreopenOutput(outName, targetResult.actualOutput ?? '', activeFile?.folder);
          }
        }
      } catch (err: any) {
        setRunError(err?.message || 'Không thể kết nối máy chủ chấm bài LAN.');
      } finally {
        setIsRunning(false);
        setRunningCardId(null);
        onRunStatusChange?.(false);
      }
    },
    [
      isRunning,
      onBeforeRun,
      getLatestFileContent,
      targetCpp,
      freopenFallbackFile,
      serverUrl,
      extraHeaders,
      detectedFreopen,
      serverDetectedFreopen,
      onWriteFreopenOutput,
      activeFile?.folder,
      onDiagnostics,
      onRunStatusChange
    ]
  );

  // Wire F9 / Topbar Run trigger ref cleanly with zero stale closures
  const allCardsRef = useRef(allCards);
  allCardsRef.current = allCards;
  const executeCardsRef = useRef(executeCards);
  executeCardsRef.current = executeCards;

  useEffect(() => {
    if (!runAllTriggerRef) return;
    runAllTriggerRef.current = () => {
      void executeCardsRef.current(allCardsRef.current, null);
    };
    return () => {
      if (runAllTriggerRef) runAllTriggerRef.current = null;
    };
  }, [runAllTriggerRef]);

  const handleAddInlineCard = () => {
    const nextIdx = allCards.length + 1;
    const newId = `inline_${Date.now().toString(36)}_${nextIdx}`;
    setInlineCards((prev) => [
      ...prev,
      { id: newId, name: `Test #${nextIdx}`, input: '', expectedOutput: '' }
    ]);
    setCollapsedCards((prev) => ({ ...prev, [newId]: false }));
  };

  const handleAttachWorkspaceInp = (fileId: string) => {
    setAttachedInpFileIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
    setCollapsedCards((prev) => ({ ...prev, [`file_${fileId}`]: false }));
    setAttachMenuOpen(false);
  };

  const handleDetachFileCard = (cardId: string, inpFileId: string) => {
    setAttachedInpFileIds((prev) => prev.filter((id) => id !== inpFileId));
    setFileExpectedOverrides((prev) => {
      if (!(cardId in prev)) return prev;
      const copy = { ...prev };
      delete copy[cardId];
      return copy;
    });
    setResultsById((prev) => {
      if (!(cardId in prev)) return prev;
      const copy = { ...prev };
      delete copy[cardId];
      return copy;
    });
  };

  const handleAddFilePair = () => {
    const folder = activeFile?.folder || '';
    const base = getNextPairBaseName(projectFiles, folder);
    onCreateTestFilePair(base, '', '', folder);
  };

  const handleUploadInpFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      setRunError('Tệp .inp vượt quá giới hạn 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRunError(null);
      setInlineCards((prev) => {
        const firstEmptyInline = prev.find((c) => !c.input.trim());
        if (firstEmptyInline) {
          return prev.map((c) =>
            c.id === firstEmptyInline.id ? { ...c, name: file.name, input: content } : c
          );
        }
        const newId = `inline_up_${Date.now().toString(36)}`;
        return [...prev, { id: newId, name: file.name, input: content, expectedOutput: '' }];
      });
    };
    reader.readAsText(file);
  };

  const handleUpdateInlineField = (id: string, field: 'input' | 'expectedOutput', val: string) => {
    setInlineCards((prev) => {
      const exists = prev.some((c) => c.id === id);
      if (!exists) {
        return [
          ...prev,
          {
            id,
            name: 'Test #1',
            input: field === 'input' ? val : '',
            expectedOutput: field === 'expectedOutput' ? val : ''
          }
        ];
      }
      return prev.map((c) => (c.id === id ? { ...c, [field]: val } : c));
    });
  };

  const handleRemoveInlineCard = (id: string) => {
    setInlineCards((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0 && fileBackedCards.length === 0) {
        return [{ id: 'inline_1', name: 'Test #1', input: '', expectedOutput: '' }];
      }
      return next;
    });
    setResultsById((prev) => {
      if (!(id in prev)) return prev;
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };

  const handleCopyOutput = async (cardId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCardId(cardId);
      window.setTimeout(() => {
        setCopiedCardId((cur) => (cur === cardId ? null : cur));
      }, 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="cc-runner-root" data-testid="chaucao-test-runner">
      {/* 1. Compact Runner Toolbar */}
      <div className="cc-runner-toolbar">
        <div className="cc-runner-toolbar-left">
          <label className="cc-runner-target-wrap" title="Chọn tệp .cpp để biên dịch và chạy">
            <FileCode2 size={12} className="cc-runner-target-icon" />
            <select
              className="cc-runner-target-select"
              data-testid="workspace-run-target-select"
              aria-label="Tệp C++ mục tiêu"
              value={targetCpp?.id || ''}
              onChange={(e) => onChangeRunTargetCppId(e.target.value)}
            >
              {cppFiles.length === 0 && <option value="">Chưa có tệp .cpp</option>}
              {cppFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {formatRelPath(f)}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="cc-runner-btn-primary"
            data-testid="btn-runner-run-all"
            disabled={isRunning || !targetCpp}
            onClick={() => void executeCards(allCards, null)}
            title="Biên dịch 1 lần và chạy toàn bộ bộ test (F9)"
          >
            {isRunning && runningCardId === null ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Play size={12} />
            )}
            <span>Chạy tất cả ({allCards.length} test)</span>
          </button>

          <button
            type="button"
            className="cc-runner-btn"
            data-testid="btn-runner-add-test"
            onClick={handleAddInlineCard}
            title="Thêm thẻ test nhập trực tiếp"
          >
            <Plus size={12} />
            <span>Test</span>
          </button>

          {unattachedWorkspaceInpFiles.length > 0 && (
            <div className="cc-runner-attach-wrap" ref={attachMenuRef}>
              <button
                type="button"
                className={`cc-runner-btn ${attachMenuOpen ? 'is-active' : ''}`}
                data-testid="btn-runner-attach-inp"
                onClick={() => setAttachMenuOpen((v) => !v)}
                aria-expanded={attachMenuOpen}
                title="Gắn tệp .inp có sẵn từ Explorer vào danh sách chạy thử"
              >
                <Paperclip size={12} />
                <span>+ Gắn .inp</span>
              </button>

              {attachMenuOpen && (
                <div className="cc-runner-attach-menu" role="menu" data-testid="runner-attach-menu">
                  <div className="cc-runner-attach-head">Chọn tệp .inp trong Workspace</div>
                  {unattachedWorkspaceInpFiles.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      role="menuitem"
                      className="cc-runner-attach-item"
                      data-testid={`runner-attach-option-${f.id}`}
                      onClick={() => handleAttachWorkspaceInp(f.id)}
                    >
                      <span className="cc-runner-attach-name">
                        <FileText size={11} />
                        <span>{formatRelPath(f)}</span>
                      </span>
                      {f.matchedExpected ? (
                        <span className="cc-runner-attach-pair">
                          + {formatRelPath(f.matchedExpected)}
                        </span>
                      ) : f.isFreopenMatch ? (
                        <span className="cc-runner-attach-pair is-freopen">freopen</span>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="cc-runner-btn"
            data-testid="btn-runner-add-file-pair"
            onClick={handleAddFilePair}
            title="Tạo cặp tệp testN.inp + testN.out trắng trong workspace"
          >
            <FilePlus2 size={12} />
            <span>.inp/.out</span>
          </button>

          <button
            type="button"
            className="cc-runner-btn"
            data-testid="btn-runner-upload-inp"
            onClick={() => fileUploadInputRef.current?.click()}
            title="Nạp tệp .inp / .txt từ máy (tối đa 5 MB)"
          >
            <Upload size={12} />
            <span>Nạp .inp</span>
          </button>
          <input
            ref={fileUploadInputRef}
            type="file"
            accept=".inp,.in,.txt"
            style={{ display: 'none' }}
            onChange={handleUploadInpFile}
          />
        </div>

        <div className="cc-runner-toolbar-right">
          {activeFreopen && (
            <span
              className="cc-runner-freopen-badge"
              data-testid="runner-freopen-badge"
              title="Trình chạy tự động đồng bộ stdin/stdout cho freopen"
            >
              <FileText size={11} />
              <span>
                freopen: {activeFreopen.inputFile} → {activeFreopen.outputFile}
              </span>
            </span>
          )}

          {summaryStats.ran > 0 && (
            <span
              className={`cc-runner-summary-pill ${
                summaryStats.failed > 0 ? 'has-fail' : summaryStats.passed > 0 ? 'all-pass' : ''
              }`}
              data-testid="runner-summary-badge"
            >
              {summaryStats.passed > 0 || summaryStats.failed > 0 ? (
                <>
                  <CheckCircle2 size={11} />
                  <span>
                    AC: {summaryStats.passed}/{summaryStats.total}
                  </span>
                </>
              ) : (
                <span>Đã chạy: {summaryStats.ran}/{summaryStats.total}</span>
              )}
              {compileTimeMs !== null && <span className="cc-runner-compile-ms">· {compileTimeMs}ms</span>}
            </span>
          )}
        </div>
      </div>

      {/* Error / Compile Error Banners */}
      {runError && (
        <div className="cc-runner-alert is-error" role="alert">
          <AlertCircle size={13} />
          <span>{runError}</span>
        </div>
      )}

      {compileErrorText && (
        <div className="cc-runner-alert is-ce" data-testid="runner-ce-banner" role="alert">
          <div className="cc-runner-ce-head">
            <AlertCircle size={13} />
            <strong>Lỗi biên dịch (CE) — xem chi tiết ở tab Build messages</strong>
          </div>
          <pre className="cc-runner-ce-pre">{compileErrorText.slice(0, 1200)}</pre>
        </div>
      )}

      {/* 2. Multi-Test Cards List */}
      <div className="cc-runner-cards">
        {allCards.map((card) => {
          const res = resultsById[card.id];
          const isCollapsed = Boolean(collapsedCards[card.id]);
          const isCardRunning = isRunning && (!runningCardId || runningCardId === card.id);
          const memLabel = res ? formatMemory(res) : null;
          const isLargeInput = card.input.length > LARGE_TEXTAREA_THRESHOLD && !forceEditLargeIds[card.id];
          const truncatedOut =
            res && res.actualOutput.length > DISPLAY_STDOUT_CAP
              ? `${res.actualOutput.slice(0, DISPLAY_STDOUT_CAP)}\n... (đã rút gọn hiển thị ở 64 KB)`
              : res?.actualOutput ?? '';
          const hasExpectedData = Boolean(card.expectedFileId || card.expectedOutput.trim().length > 0);
          const showExpected = expectedVisibleByCard[card.id] ?? hasExpectedData;
          const usesFreopenInputFallback = Boolean(
            freopenFallbackFile &&
              !card.input.trim() &&
              (getLatestFileContent?.(freopenFallbackFile.id) ?? freopenFallbackFile.content).trim().length > 0
          );

          return (
            <section
              key={card.id}
              data-testid={`runner-test-card-${card.id}`}
              className={`cc-runner-card ${res ? getVerdictClass(res.status) : ''}`}
            >
              {/* Card Header */}
              <div className="cc-runner-card-head">
                <button
                  type="button"
                  className="cc-runner-card-toggle"
                  onClick={() => setCollapsedCards((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                  aria-expanded={!isCollapsed}
                >
                  {isCollapsed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
                  <span className="cc-runner-card-name">{card.name}</span>
                </button>

                {card.source === 'file' && card.inpFileId && (
                  <button
                    type="button"
                    className="cc-runner-file-chip"
                    onClick={() => onOpenFileById(card.inpFileId!)}
                    title={`Mở ${card.inpDisplayName} trong trình soạn thảo`}
                  >
                    <FileText size={11} />
                    <span>{card.inpDisplayName}</span>
                  </button>
                )}

                {card.isFreopenMatch && activeFreopen?.outputFile && (
                  <span
                    className="cc-runner-freopen-card-badge"
                    data-testid="runner-card-freopen-badge"
                    title={`Tự động ghi kết quả ra ${activeFreopen.outputFile} sau khi chạy`}
                  >
                    freopen → {activeFreopen.outputFile}
                  </span>
                )}

                {res && (
                  <span
                    className={`cc-runner-verdict ${getVerdictClass(res.status)}`}
                    data-testid={`runner-verdict-${card.id}`}
                  >
                    {res.status === 'WA' && res.diffLine
                      ? `WA (dòng ${res.diffLine})`
                      : res.status}
                  </span>
                )}

                {res && (
                  <span className="cc-runner-metrics">
                    {typeof res.timeMs === 'number' && (
                      <span className="cc-runner-metric-item">
                        <Clock size={10} />
                        {res.timeMs}ms
                      </span>
                    )}
                    {memLabel && <span className="cc-runner-metric-item">{memLabel}</span>}
                  </span>
                )}

                <div className="cc-runner-card-actions">
                  <button
                    type="button"
                    className={`cc-runner-btn-mini is-subtle ${showExpected ? 'is-active' : ''}`}
                    data-testid={`btn-runner-toggle-expected-${card.id}`}
                    onClick={() =>
                      setExpectedVisibleByCard((prev) => ({ ...prev, [card.id]: !showExpected }))
                    }
                    title={showExpected ? 'Ẩn ô đáp án mẫu' : 'Mở ô nhập đáp án mẫu để tự so sánh AC/WA'}
                  >
                    <span>{showExpected ? 'Ẩn đáp án' : '+ Đáp án mẫu'}</span>
                  </button>

                  <button
                    type="button"
                    className="cc-runner-btn-mini"
                    data-testid={`btn-runner-run-single-${card.id}`}
                    disabled={isRunning || !targetCpp}
                    onClick={() => void executeCards([card], card.id)}
                    title={`Chạy riêng ${card.name}`}
                  >
                    {isCardRunning ? <Loader2 size={11} className="animate-spin" /> : <Play size={11} />}
                    <span>Chạy</span>
                  </button>

                  <button
                    type="button"
                    className="cc-runner-icon-btn is-danger"
                    data-testid={`btn-runner-remove-${card.id}`}
                    onClick={() => {
                      if (card.source === 'file' && card.inpFileId) {
                        handleDetachFileCard(card.id, card.inpFileId);
                      } else {
                        handleRemoveInlineCard(card.id);
                      }
                    }}
                    title={
                      card.source === 'file'
                        ? `Gỡ ${card.inpDisplayName || card.name} khỏi danh sách chạy (không xóa tệp)`
                        : `Xóa ${card.name}`
                    }
                    aria-label={card.source === 'file' ? `Gỡ ${card.name}` : `Xóa ${card.name}`}
                  >
                    {card.source === 'file' ? <X size={11} /> : <Trash2 size={11} />}
                  </button>
                </div>
              </div>

              {/* Card Body — Always-Visible Side-by-Side Input | Kết quả chạy (stdout) (+ optional Đáp án mẫu) */}
              {!isCollapsed && (
                <div className="cc-runner-card-body">
                  <div className={`cc-runner-io-grid ${showExpected ? 'has-expected' : ''}`}>
                    {/* Column 1: Input (stdin) */}
                    <div className="cc-runner-io-col">
                      <div className="cc-runner-io-label-row">
                        <span className="cc-runner-io-label">Input (stdin)</span>
                        <div className="cc-runner-stdout-actions">
                          {usesFreopenInputFallback && freopenFallbackFile && (
                            <span
                              className="cc-runner-freopen-hint"
                              title={`Ô Input đang trống — khi chạy sẽ tự đọc từ ${formatRelPath(freopenFallbackFile)}`}
                            >
                              Đọc từ {freopenFallbackFile.name}
                            </span>
                          )}
                          {card.input.length > 0 && (
                            <button
                              type="button"
                              className="cc-runner-link-btn"
                              onClick={() => {
                                if (card.source === 'file' && card.inpFileId) {
                                  onEditWorkspaceFile(card.inpFileId, '');
                                } else {
                                  handleUpdateInlineField(card.id, 'input', '');
                                }
                              }}
                            >
                              Xóa trắng
                            </button>
                          )}
                        </div>
                      </div>

                      {isLargeInput ? (
                        <div className="cc-runner-large-guard">
                          <span>
                            Input lớn ({(card.input.length / 1024).toFixed(0)} KB) — tạm ẩn ô nhập để giữ 60fps.
                          </span>
                          <button
                            type="button"
                            className="cc-runner-btn-mini"
                            onClick={() => setForceEditLargeIds((p) => ({ ...p, [card.id]: true }))}
                          >
                            Mở sửa trực tiếp
                          </button>
                        </div>
                      ) : (
                        <textarea
                          className="cc-runner-textarea"
                          data-testid={`runner-input-${card.id}`}
                          rows={3}
                          spellCheck={false}
                          placeholder={
                            usesFreopenInputFallback && freopenFallbackFile
                              ? `Để trống để tự đọc từ ${freopenFallbackFile.name}, hoặc nhập đè tại đây...`
                              : 'Nhập dữ liệu đầu vào (stdin)...'
                          }
                          value={card.input}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (card.source === 'file' && card.inpFileId) {
                              onEditWorkspaceFile(card.inpFileId, val);
                            } else {
                              handleUpdateInlineField(card.id, 'input', val);
                            }
                          }}
                        />
                      )}
                    </div>

                    {/* Column 2: Kết quả chạy (stdout) — ALWAYS VISIBLE ABOVE THE FOLD */}
                    <div className="cc-runner-io-col cc-runner-stdout-col">
                      <div className="cc-runner-io-label-row">
                        <span className="cc-runner-io-label">Kết quả chạy (stdout)</span>
                        {res && !isCardRunning && (
                          <div className="cc-runner-stdout-actions">
                            <button
                              type="button"
                              className="cc-runner-link-btn"
                              onClick={() => void handleCopyOutput(card.id, res.actualOutput || '')}
                            >
                              {copiedCardId === card.id ? <Check size={11} /> : <Copy size={11} />}
                              <span>{copiedCardId === card.id ? 'Đã chép' : 'Chép'}</span>
                            </button>
                            {onSaveOutputToFile && (
                              <button
                                type="button"
                                className="cc-runner-link-btn"
                                onClick={() => onSaveOutputToFile(res.actualOutput || '')}
                              >
                                <Save size={11} />
                                <span>Lưu ra file</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {isCardRunning ? (
                        <div
                          className="cc-runner-pre is-running"
                          data-testid={`runner-stdout-${card.id}`}
                        >
                          <Loader2 size={12} className="animate-spin" />
                          <span>Đang biên dịch &amp; chạy...</span>
                        </div>
                      ) : !res ? (
                        <pre
                          className="cc-runner-pre is-placeholder"
                          data-testid={`runner-stdout-${card.id}`}
                        >
                          Bấm Chạy (F9) để xem kết quả...
                        </pre>
                      ) : (
                        <pre className="cc-runner-pre" data-testid={`runner-stdout-${card.id}`}>
                          {truncatedOut || '(Chương trình không in ra gì)'}
                        </pre>
                      )}
                    </div>

                    {/* Column 3: Optional Đáp án mẫu (Expected Output) */}
                    {showExpected && (
                      <div className="cc-runner-io-col cc-runner-expected-col">
                        <div className="cc-runner-io-label-row">
                          <span className="cc-runner-io-label">Đáp án mẫu</span>
                          {card.expectedFileId && card.expectedDisplayName && (
                            <button
                              type="button"
                              className="cc-runner-link-btn"
                              onClick={() => onOpenFileById(card.expectedFileId!)}
                            >
                              {card.expectedDisplayName}
                            </button>
                          )}
                        </div>
                        <textarea
                          className="cc-runner-textarea"
                          data-testid={`runner-expected-${card.id}`}
                          rows={3}
                          spellCheck={false}
                          placeholder="Nhập đáp án mẫu để tự chấm AC/WA..."
                          value={card.expectedOutput}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (card.source === 'file') {
                              if (card.expectedFileId) {
                                onEditWorkspaceFile(card.expectedFileId, val);
                              } else {
                                setFileExpectedOverrides((prev) => ({ ...prev, [card.id]: val }));
                              }
                            } else {
                              handleUpdateInlineField(card.id, 'expectedOutput', val);
                            }
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Secondary Diagnostics below IO grid: WA Line Diff + Isolated cerr Debug Box + Error */}
                  {res &&
                    ((res.status === 'WA' && res.diffLine) ||
                      (res.stderr && res.stderr.trim().length > 0) ||
                      Boolean(res.error)) && (
                      <div className="cc-runner-result">
                        {/* Inline WA Line Diff */}
                        {res.status === 'WA' && res.diffLine && (
                          <div className="cc-runner-diff-box" data-testid={`runner-diff-${card.id}`}>
                            <div className="cc-runner-diff-title">
                              Khác biệt đầu tiên tại dòng {res.diffLine}
                            </div>
                            <div className="cc-runner-diff-grid">
                              <div className="cc-runner-diff-cell is-expected">
                                <span className="cc-runner-diff-tag">Đáp án mẫu</span>
                                <code>{res.expectedLine ?? '(dòng trống)'}</code>
                              </div>
                              <div className="cc-runner-diff-cell is-actual">
                                <span className="cc-runner-diff-tag">Kết quả của bạn</span>
                                <code>{res.actualLine ?? '(dòng trống)'}</code>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Dedicated Debug (cerr) Box — completely isolated from stdout */}
                        {res.stderr && res.stderr.trim().length > 0 && (
                          <div className="cc-runner-cerr-box" data-testid="runner-cerr-box">
                            <div className="cc-runner-cerr-head">
                              <Terminal size={11} />
                              <span>Debug (cerr / stderr) — không ảnh hưởng so sánh AC/WA</span>
                            </div>
                            <pre className="cc-runner-cerr-pre">{res.stderr}</pre>
                          </div>
                        )}

                        {res.error && (
                          <div className="cc-runner-err-note">
                            <AlertCircle size={12} />
                            <span>{res.error}</span>
                          </div>
                        )}
                      </div>
                    )}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
};

export default ChauCaoTestRunnerPanel;
