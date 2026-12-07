import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import {
  Activity,
  ArrowLeft,
  ArrowLeftRight,
  BookOpen,
  Braces,
  ChevronDown,
  ChevronUp,
  Columns2,
  Download,
  Eye,
  FlaskConical,
  Folder,
  FolderOpen,
  Gauge,
  Globe,
  Hammer,
  ListChecks,
  Loader2,
  Maximize2,
  PanelBottom,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  Pencil,
  Play,
  Plus,
  Search,
  Settings2,
  SkipForward,
  Sparkles,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import '../../styles/ide-studio.css';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { StatusBanner } from '../../components/ui';
import { useTheme } from '../../context/ThemeContext';
import {
  DEFAULT_IDE_STUDIO_SETTINGS,
  IDE_SKIN_PRESETS,
  IDE_SKIN_PRESET_MAP,
  applySkinPreset,
  getIdeSurfaceThemeKey,
  getIdeCompletionMonacoOptions,
  loadIdeStudioSettings,
  registerIdeMonacoThemes,
  resolveIdeMonacoTheme,
  saveIdeStudioSettings,
  type IdeSkinId,
  type IdeStudioSettings,
} from '../../components/IdeStudio/ideStudioConfig';
import {
  PERSONAL_WORKSPACE_EXTENSIONS,
  PERSONAL_WORKSPACE_IMPORT_EXTENSIONS,
  addBlankFileToProject,
  generateNextUntitledFileName,
  addFileToProject,
  closeFileTabInProject,
  createFolderInProject,
  createProject,
  deleteFileInProject,
  deleteFolderInProject,
  deleteProject,
  duplicateFileInProject,
  getDisplayFilePath,
  getPersonalMonacoLanguage,
  importFilesIntoProject,
  inferPersonalFileKind,
  loadPersonalWorkspace,
  mergePersonalWorkspaceStates,
  moveFileToFolderInProject,
  openFileTabInProject,
  renameFileInProject,
  renameFolderInProject,
  renameProject,
  reorderOpenTabsInProject,
  savePersonalWorkspace,
  selectProject,
  setProjectLinkedProblem,
  setProjectLinkedWebProblem,
  updateFileContentInProject,
  upsertWorkspaceFileContentByName,
  type PersonalWorkspaceFile,
  type PersonalWorkspaceProject,
  type PersonalWorkspaceState,
} from '../../components/IdeStudio/personalWorkspaceStore';
import {
  BuildMessagesPanel,
  type CompilerDiagnostic,
} from '../../components/IdeStudio/BuildMessagesPanel';
import { ChauCaoComplexityPanel } from '../../components/IdeStudio/ChauCaoComplexityPanel';
import { ChauCaoExplorerTree } from '../../components/IdeStudio/ChauCaoExplorerTree';
import {
  ChauCaoSimulatorPanel,
  type SimulationStepDto,
} from '../../components/IdeStudio/ChauCaoSimulatorPanel';
import { ChauCaoTestRunnerPanel } from '../../components/IdeStudio/ChauCaoTestRunnerPanel';
import { IdeCustomizerModal } from '../../components/IdeStudio/IdeCustomizerModal';
import { QuickCreateFileModal } from '../../components/IdeStudio/QuickCreateFileModal';
import { QuickOpenModal } from '../../components/IdeStudio/QuickOpenModal';
import { StressTestGuideDrawer } from '../../components/IdeStudio/StressTestGuideDrawer';
import {
  WorkspaceProblemLinkDrawer,
  type ExternalWebProblem,
  type LinkedProblemMeta,
} from '../../components/IdeStudio/WorkspaceProblemLinkDrawer';
import { MathText } from '../../components/MathText';
import { EditorPowerModeOverlay } from '../../components/VfxStudio/EditorPowerModeOverlay';
import { openVfxStudioModal, triggerVfxCheer } from '../../components/VfxStudio/vfxConfig';
import {
  attachSmartSuggestDismiss,
  registerCppSuggestions,
  setCppWorkspaceContextProvider,
} from '../../lib/monacoCppSuggestions';
import {
  scanCppSymbols,
  scanWorkspaceCppSymbols,
  type CppWorkspaceSymbolIndex,
} from '../../lib/cppWorkspaceSymbols';
import { analyzeCppCpLint, detectFreopenInCode } from '../../lib/cppCpLint';

// Always bind Monaco offline (zero CDN fetches)
loader.config({ monaco });

// ─── Zero-Dependency Offline ZIP Encoder / Decoder (STORE + native DEFLATE) ──

const CRC32_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Bytes(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBlob(entries: Array<{ name: string; content: string }>): Blob {
  const enc = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.name);
    const dataBytes = enc.encode(entry.content);
    const crc = crc32Bytes(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    localChunks.push(localHeader, dataBytes);
    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  let centralSize = 0;
  for (const c of centralChunks) centralSize += c.length;

  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const parts: BlobPart[] = [
    ...localChunks.map(c => c.buffer as ArrayBuffer),
    ...centralChunks.map(c => c.buffer as ArrayBuffer),
    eocd.buffer as ArrayBuffer,
  ];
  return new Blob(parts, { type: 'application/zip' });
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt không hỗ trợ giải nén DEFLATE trực tiếp.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  await writer.write(copy);
  await writer.close();
  const ab = await new Response(ds.readable).arrayBuffer();
  return new Uint8Array(ab);
}

async function extractTextEntriesFromZip(
  buffer: ArrayBuffer
): Promise<Array<{ name: string; content: string }>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const dec = new TextDecoder('utf-8', { fatal: false });
  const results: Array<{ name: string; content: string }> = [];

  // Find End of Central Directory (EOCD) from the tail
  let eocdOffset = -1;
  const minPos = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minPos; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return results;

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  for (let i = 0; i < entryCount && cdOffset + 46 <= bytes.length; i++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const method = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localOff = view.getUint32(cdOffset + 42, true);
    const rawName = dec.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (!rawName || rawName.endsWith('/')) continue;
    if (localOff + 30 > bytes.length || view.getUint32(localOff, true) !== 0x04034b50) continue;

    const lNameLen = view.getUint16(localOff + 26, true);
    const lExtraLen = view.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length) continue;

    try {
      const slice = bytes.subarray(dataStart, dataEnd);
      let plain: Uint8Array;
      if (method === 0) {
        plain = slice;
      } else if (method === 8) {
        plain = await inflateRawBytes(slice);
      } else {
        continue;
      }
      results.push({ name: rawName, content: dec.decode(plain) });
    } catch {
      // skip corrupted/unsupported entry cleanly
    }
  }
  return results;
}

// ─── Helper Formatting ───────────────────────────────────────────────────────

function getPersonalFileDotColor(name: string): string {
  const kind = inferPersonalFileKind(name);
  if (kind === 'cpp') return '#38bdf8';
  if (kind === 'header') return '#a78bfa';
  if (kind === 'markdown') return '#f472b6';
  if (kind === 'input') return '#34d399';
  if (kind === 'output') return '#fbbf24';
  return '#94a3b8';
}

const STRESS_MAX_TESTS = 100;

interface StressTestResponse {
  status: string;
  passedTests?: number;
  totalTests?: number;
  failedTestIndex?: number;
  counterexampleInput?: string;
  solutionOutput?: string;
  bruteOutput?: string;
  solutionTimeMs?: number;
  bruteTimeMs?: number;
  error?: string;
  stderr?: string;
}

export const WorkspaceView: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isWorkspaceRouteActive = location.pathname === '/workspace';
  const { user } = useAuth();
  const { serverUrl, isConnected } = useNetwork();
  const { theme } = useTheme();

  // Multi-project Personal Workspace state (wsRef.current is the authoritative live snapshot — NEVER overwritten during render!)
  const [wsState, setWsState] = useState<PersonalWorkspaceState>(() =>
    loadPersonalWorkspace(user?.id)
  );
  const wsRef = useRef<PersonalWorkspaceState>(wsState);
  const stateSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const [localCacheQuotaFull, setLocalCacheQuotaFull] = useState<boolean>(false);
  const saveBadgeRef = useRef<string>('✓ Đã lưu tự động');
  const [saveBadgeText, setSaveBadgeText] = useState('✓ Đã lưu tự động');

  const setSaveBadgeSafe = useCallback((next: string) => {
    if (saveBadgeRef.current === next) return;
    saveBadgeRef.current = next;
    setSaveBadgeText(next);
  }, []);

  // Sync a Monaco ITextModel ONLY for explicit programmatic changes (NEVER during user typing!)
  const syncMonacoModelValue = useCallback((modelPath: string, nextContent: string) => {
    try {
      const targetUri = monaco.Uri.parse(modelPath);
      const normalizedPath = modelPath.startsWith('/') ? modelPath : `/${modelPath}`;
      const model =
        monaco.editor.getModel(targetUri) ||
        monaco.editor
          .getModels()
          .find(
            (m) =>
              m.uri.toString() === targetUri.toString() ||
              m.uri.path === targetUri.path ||
              m.uri.path === normalizedPath
          );
      if (model) {
        if (model.getValue() !== nextContent) {
          model.setValue(nextContent);
        }
        return;
      }
      const activeModel = editorRef.current?.getModel?.();
      if (
        activeModel &&
        (activeModel.uri.toString() === targetUri.toString() ||
          activeModel.uri.path === targetUri.path ||
          activeModel.uri.path === normalizedPath) &&
        activeModel.getValue() !== nextContent
      ) {
        activeModel.setValue(nextContent);
      }
    } catch {
      // Model not created yet; defaultValue will initialize it when opened
    }
  }, []);

  const persistLocalWorkspace = useCallback(
    (uid: string | undefined, snapshot: PersonalWorkspaceState) => {
      const res = savePersonalWorkspace(uid, snapshot);
      setLocalCacheQuotaFull(res.quotaExceeded);
      return res;
    },
    []
  );

  // Synchronously read the freshest file content directly from live Monaco ITextModels (zero 220ms debounce lag!)
  const getLatestFileContent = useCallback((fileId: string): string | undefined => {
    if (!fileId) return undefined;
    const proj =
      wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
      wsRef.current.projects[0];
    if (!proj) return undefined;

    const modelPrefix = `personal/${proj.id}/${fileId}/`;
    const normalizedPrefix = `/${modelPrefix}`;
    try {
      const models = monaco.editor.getModels();
      const matchedModel = models.find(m => {
        if (m.isDisposed?.()) return false;
        const p = m.uri?.path || '';
        const s = m.uri?.toString?.() || '';
        return p.startsWith(normalizedPrefix) || p.startsWith(modelPrefix) || s.includes(modelPrefix);
      });
      if (matchedModel) {
        return matchedModel.getValue();
      }
    } catch {
      // ignore Monaco query errors
    }

    for (const ed of [editorRef.current, secondaryEditorRef.current]) {
      try {
        const m = ed?.getModel?.();
        if (m && !m.isDisposed?.()) {
          const p = m.uri?.path || '';
          const s = m.uri?.toString?.() || '';
          if (p.startsWith(normalizedPrefix) || p.startsWith(modelPrefix) || s.includes(modelPrefix)) {
            return m.getValue();
          }
        }
      } catch {
        // ignore
      }
    }

    const file = proj.files.find(f => f.id === fileId);
    return file ? file.content : undefined;
  }, []);

  // Flush any pending debounced typing state & persist immediately (called before Build/Run/Export/Stress/Unmount)
  const flushWorkspaceState = useCallback(() => {
    let mutated = false;
    const proj =
      wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
      wsRef.current.projects[0];
    if (proj) {
      let nextState = wsRef.current;
      for (const f of proj.files) {
        const liveText = getLatestFileContent(f.id);
        if (typeof liveText === 'string' && liveText !== f.content) {
          nextState = updateFileContentInProject(nextState, proj.id, f.id, liveText);
          mutated = true;
        }
      }
      if (mutated) {
        wsRef.current = nextState;
      }
    }
    if (stateSyncTimerRef.current) {
      clearTimeout(stateSyncTimerRef.current);
      stateSyncTimerRef.current = null;
      setWsState(wsRef.current);
    } else if (mutated) {
      setWsState(wsRef.current);
    }
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    persistLocalWorkspace(user?.id, wsRef.current);
    setSaveBadgeSafe('✓ Đã lưu tự động');
  }, [user?.id, setSaveBadgeSafe, persistLocalWorkspace, getLatestFileContent]);

  // Debounced LAN Cloud Sync (PUT /api/workspace/personal) — never blocks offline editing
  const scheduleCloudSync = useCallback(
    (snapshot: PersonalWorkspaceState) => {
      if (!user?.id || !serverUrl) return;
      if (cloudSyncTimerRef.current) {
        clearTimeout(cloudSyncTimerRef.current);
      }
      setSyncStatus('syncing');
      cloudSyncTimerRef.current = setTimeout(() => {
        cloudSyncTimerRef.current = null;
        void (async () => {
          try {
            const res = await apiFetch(`${serverUrl}/api/workspace/personal`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ workspace: snapshot }),
            });
            setSyncStatus(res.ok ? 'synced' : 'offline');
          } catch {
            setSyncStatus('offline');
          }
        })();
      }, 1500);
    },
    [user?.id, serverUrl]
  );

  // Commit structural / programmatic state changes immediately from wsRef.current (never loses pending keystrokes)
  const commitWsImmediate = useCallback(
    (
      nextOrUpdater: PersonalWorkspaceState | ((prev: PersonalWorkspaceState) => PersonalWorkspaceState),
      options?: { skipCloudSync?: boolean }
    ) => {
      if (stateSyncTimerRef.current) {
        clearTimeout(stateSyncTimerRef.current);
        stateSyncTimerRef.current = null;
      }
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      const next =
        typeof nextOrUpdater === 'function' ? nextOrUpdater(wsRef.current) : nextOrUpdater;
      wsRef.current = next;
      setWsState(next);
      persistLocalWorkspace(user?.id, next);
      setSaveBadgeSafe('✓ Đã lưu tự động');
      if (!options?.skipCloudSync) {
        scheduleCloudSync(next);
      }
      return next;
    },
    [user?.id, setSaveBadgeSafe, scheduleCloudSync, persistLocalWorkspace]
  );

  // Zero-lag uncontrolled Monaco typing handler (220ms debounced React state sync -> ZERO cursor jump!)
  const handleEditorChange = useCallback(
    (val: string | undefined) => {
      const nextText = val ?? '';
      const cur = wsRef.current;
      const proj = cur.projects.find((p) => p.id === cur.activeProjectId) || cur.projects[0];
      if (!proj) return;
      const fileId = proj.activeFileId || proj.files[0]?.id;
      if (!fileId) return;
      wsRef.current = updateFileContentInProject(cur, proj.id, fileId, nextText);
      simDecorationsRef.current?.clear();

      setSaveBadgeSafe('Đang lưu...');
      if (stateSyncTimerRef.current) {
        clearTimeout(stateSyncTimerRef.current);
      }
      stateSyncTimerRef.current = setTimeout(() => {
        stateSyncTimerRef.current = null;
        setWsState(wsRef.current);
      }, 220);

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        persistLocalWorkspace(user?.id, wsRef.current);
        setSaveBadgeSafe('✓ Đã lưu tự động');
        scheduleCloudSync(wsRef.current);
      }, 380);
    },
    [user?.id, setSaveBadgeSafe, scheduleCloudSync, persistLocalWorkspace]
  );

  // Secondary Split Editor uncontrolled typing handler (shares same debounced save + LAN cloud sync pipeline)
  const secondaryFileIdRef = useRef<string>('');
  const handleSecondaryEditorChange = useCallback(
    (val: string | undefined) => {
      const nextText = val ?? '';
      const cur = wsRef.current;
      const proj = cur.projects.find((p) => p.id === cur.activeProjectId) || cur.projects[0];
      if (!proj) return;
      const targetId = secondaryFileIdRef.current;
      if (!targetId || !proj.files.some((f) => f.id === targetId)) return;
      wsRef.current = updateFileContentInProject(cur, proj.id, targetId, nextText);

      setSaveBadgeSafe('Đang lưu...');
      if (stateSyncTimerRef.current) {
        clearTimeout(stateSyncTimerRef.current);
      }
      stateSyncTimerRef.current = setTimeout(() => {
        stateSyncTimerRef.current = null;
        setWsState(wsRef.current);
      }, 220);

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        persistLocalWorkspace(user?.id, wsRef.current);
        setSaveBadgeSafe('✓ Đã lưu tự động');
        scheduleCloudSync(wsRef.current);
      }, 380);
    },
    [user?.id, setSaveBadgeSafe, scheduleCloudSync, persistLocalWorkspace]
  );

  // Live edit a selected workspace input file (.inp/.out/.txt) directly inside the Run (I/O) pane
  // Syncs React state, Monaco model (if open in primary/split editor), local cache & LAN cloud disk.
  const handleEditWorkspaceInputFile = useCallback(
    (fileId: string, nextText: string) => {
      const cur = wsRef.current;
      const proj = cur.projects.find((p) => p.id === cur.activeProjectId) || cur.projects[0];
      if (!proj) return;
      const targetFile = proj.files.find((f) => f.id === fileId);
      if (!targetFile) return;

      const nextState = updateFileContentInProject(cur, proj.id, fileId, nextText);
      wsRef.current = nextState;
      if (stateSyncTimerRef.current) {
        clearTimeout(stateSyncTimerRef.current);
        stateSyncTimerRef.current = null;
      }
      setWsState(nextState);
      syncMonacoModelValue(`personal/${proj.id}/${targetFile.id}/${targetFile.name}`, nextText);

      setSaveBadgeSafe('Đang lưu...');
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        persistLocalWorkspace(user?.id, wsRef.current);
        setSaveBadgeSafe('✓ Đã lưu tự động');
        scheduleCloudSync(wsRef.current);
      }, 380);
    },
    [user?.id, syncMonacoModelValue, setSaveBadgeSafe, persistLocalWorkspace, scheduleCloudSync]
  );

  // Reload cleanly if logged-in user switches
  const prevUserIdRef = useRef<string | undefined>(user?.id);
  useEffect(() => {
    if (prevUserIdRef.current === user?.id) return;
    prevUserIdRef.current = user?.id;
    const loaded = loadPersonalWorkspace(user?.id);
    commitWsImmediate(loaded, { skipCloudSync: true });
    const proj = loaded.projects.find((p) => p.id === loaded.activeProjectId) || loaded.projects[0];
    const file = proj?.files.find((f) => f.id === proj.activeFileId) || proj?.files[0];
    if (proj && file) {
      const targetPath = `personal/${proj.id}/${file.id}/${file.name}`;
      window.requestAnimationFrame(() => syncMonacoModelValue(targetPath, file.content));
    }
  }, [user?.id, commitWsImmediate, syncMonacoModelValue]);

  // Hydrate & merge LAN Cloud Sync on mount (GET /api/workspace/personal)
  useEffect(() => {
    if (!user?.id || !serverUrl) return;
    let cancelled = false;
    setSyncStatus('syncing');
    void (async () => {
      try {
        const res = await apiFetch(`${serverUrl}/api/workspace/personal`);
        if (cancelled) return;
        if (!res.ok) {
          setSyncStatus('offline');
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data?.workspace && typeof data.workspace === 'object') {
          const merged = mergePersonalWorkspaceStates(wsRef.current, data.workspace);
          wsRef.current = merged;
          setWsState(merged);
          persistLocalWorkspace(user.id, merged);
          const proj =
            merged.projects.find((p) => p.id === merged.activeProjectId) || merged.projects[0];
          const file = proj?.files.find((f) => f.id === proj.activeFileId) || proj?.files[0];
          if (proj && file) {
            const targetPath = `personal/${proj.id}/${file.id}/${file.name}`;
            window.requestAnimationFrame(() => syncMonacoModelValue(targetPath, file.content));
          }
          setSyncStatus('synced');
        } else {
          setSyncStatus('synced');
        }
      } catch {
        if (!cancelled) setSyncStatus('offline');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, serverUrl, syncMonacoModelValue, persistLocalWorkspace]);

  useEffect(() => {
    return () => {
      if (cloudSyncTimerRef.current) {
        clearTimeout(cloudSyncTimerRef.current);
        cloudSyncTimerRef.current = null;
      }
    };
  }, []);

  // Guaranteed flush on beforeunload / pagehide / unmount
  useEffect(() => {
    const onLeave = () => flushWorkspaceState();
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('pagehide', onLeave);
    return () => {
      window.removeEventListener('beforeunload', onLeave);
      window.removeEventListener('pagehide', onLeave);
      flushWorkspaceState();
    };
  }, [flushWorkspaceState]);

  const activeProject: PersonalWorkspaceProject = useMemo(() => {
    return wsState.projects.find(p => p.id === wsState.activeProjectId) || wsState.projects[0];
  }, [wsState]);

  const activeFile: PersonalWorkspaceFile = useMemo(() => {
    return (
      activeProject.files.find(f => f.id === activeProject.activeFileId) || activeProject.files[0]
    );
  }, [activeProject]);

  // IDE Studio Settings (shared preference with Pro IDE Studio)
  const [ideSettings, setIdeSettings] = useState<IdeStudioSettings>(() => {
    const loaded = loadIdeStudioSettings();
    return { ...loaded, showSidebar: true };
  });
  const [editorFontSize, setEditorFontSize] = useState<number>(() => {
    try {
      const n = Number(window.localStorage.getItem('ccj_editor_font_size'));
      return Number.isFinite(n) && n >= 11 && n <= 26 ? n : 14;
    } catch {
      return 14;
    }
  });
  const [wordWrap, setWordWrap] = useState<'on' | 'off'>('off');
  const [showMinimap, setShowMinimap] = useState(false);
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);
  const [isStressGuideOpen, setIsStressGuideOpen] = useState(false);
  const [isQuickCreateFileOpen, setIsQuickCreateFileOpen] = useState(false);
  const [quickCreateDefaultExt, setQuickCreateDefaultExt] = useState<string>('.cpp');
  const [quickCreateTargetFolder, setQuickCreateTargetFolder] = useState<string>('');
  const [pendingStressRole, setPendingStressRole] = useState<null | 'solution' | 'brute' | 'gen'>(null);
  const [isQuickOpenOpen, setIsQuickOpenOpen] = useState(false);
  const [quickOpenMode, setQuickOpenMode] = useState<'files' | 'search'>('files');
  const [isProblemLinkOpen, setIsProblemLinkOpen] = useState(false);
  const [linkedProblemMeta, setLinkedProblemMeta] = useState<LinkedProblemMeta | null>(null);
  const [isSplitOpen, setIsSplitOpen] = useState(false);
  const [secondaryFileId, setSecondaryFileId] = useState<string>('');
  const [isSecondaryMarkdownPreview, setIsSecondaryMarkdownPreview] = useState(false);

  // Persisted interactive resizable layout dimensions (VS Code-style sashes)
  const [layoutSizes, setLayoutSizes] = useState<{
    sidebarWidth: number;
    splitRatio: number;
    dockHeight: number;
    dockHeightUserSet: boolean;
    dockWidth: number;
    problemSideWidth: number;
  }>(() => {
    const defaults = {
      sidebarWidth: 224,
      splitRatio: 0.5,
      dockHeight: 270,
      dockHeightUserSet: false,
      dockWidth: 380,
      problemSideWidth: 440,
    };
    try {
      const raw = window.localStorage.getItem('ccj_ide_layout_sizes');
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      const clamp = (v: unknown, min: number, max: number, fb: number) =>
        typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fb;
      return {
        sidebarWidth: clamp(parsed?.sidebarWidth, 160, 420, defaults.sidebarWidth),
        splitRatio: clamp(parsed?.splitRatio, 0.25, 0.75, defaults.splitRatio),
        dockHeight: clamp(parsed?.dockHeight, 140, 540, defaults.dockHeight),
        dockHeightUserSet: Boolean(parsed?.dockHeightUserSet),
        dockWidth: clamp(parsed?.dockWidth, 260, 640, defaults.dockWidth),
        problemSideWidth: clamp(parsed?.problemSideWidth, 320, 720, defaults.problemSideWidth),
      };
    } catch {
      return defaults;
    }
  });
  const layoutSizesRef = useRef(layoutSizes);
  layoutSizesRef.current = layoutSizes;
  const [activeSash, setActiveSash] = useState<
    null | 'sidebar' | 'split' | 'dock-h' | 'dock-v' | 'problem-side'
  >(null);
  const editorGridRef = useRef<HTMLDivElement | null>(null);
  const sashCleanupRef = useRef<(() => void) | null>(null);
  const activeConsoleTabRef = useRef<'runner' | 'simulate' | 'complexity' | 'build' | 'stress'>('runner');

  useEffect(() => {
    return () => {
      sashCleanupRef.current?.();
      sashCleanupRef.current = null;
    };
  }, []);

  const startSashDrag = useCallback(
    (
      kind: 'sidebar' | 'split' | 'dock-h' | 'dock-v' | 'problem-side',
      e: React.PointerEvent<HTMLDivElement>
    ) => {
      e.preventDefault();
      sashCleanupRef.current?.();
      const startX = e.clientX;
      const startY = e.clientY;
      const startSizes = { ...layoutSizesRef.current };
      const gridWidth = editorGridRef.current?.getBoundingClientRect().width || 800;
      const curTab = activeConsoleTabRef.current;
      const startDockH = startSizes.dockHeightUserSet
        ? startSizes.dockHeight
        : curTab === 'simulate' || curTab === 'complexity'
          ? 320
          : curTab === 'runner'
            ? 296
            : startSizes.dockHeight;

      setActiveSash(kind);
      let rafId = 0;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        setLayoutSizes((prev) => {
          const next = { ...prev };
          if (kind === 'sidebar') {
            next.sidebarWidth = Math.max(160, Math.min(420, Math.round(startSizes.sidebarWidth + dx)));
          } else if (kind === 'split') {
            const nextRatio = startSizes.splitRatio + dx / Math.max(240, gridWidth);
            next.splitRatio = Math.max(0.25, Math.min(0.75, Math.round(nextRatio * 1000) / 1000));
          } else if (kind === 'dock-h') {
            next.dockHeight = Math.max(140, Math.min(540, Math.round(startDockH - dy)));
            next.dockHeightUserSet = true;
          } else if (kind === 'dock-v') {
            next.dockWidth = Math.max(260, Math.min(640, Math.round(startSizes.dockWidth - dx)));
          } else if (kind === 'problem-side') {
            next.problemSideWidth = Math.max(
              320,
              Math.min(720, Math.round(startSizes.problemSideWidth + dx))
            );
          }
          layoutSizesRef.current = next;
          return next;
        });

        if (!rafId) {
          rafId = requestAnimationFrame(() => {
            rafId = 0;
            editorRef.current?.layout?.();
            secondaryEditorRef.current?.layout?.();
          });
        }
      };

      const finish = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        sashCleanupRef.current = null;
        setActiveSash(null);
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        try {
          window.localStorage.setItem('ccj_ide_layout_sizes', JSON.stringify(layoutSizesRef.current));
        } catch {
          // ignore storage quota errors
        }
        requestAnimationFrame(() => {
          editorRef.current?.layout?.();
          secondaryEditorRef.current?.layout?.();
        });
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
      sashCleanupRef.current = finish;
    },
    []
  );

  // Drag-and-Drop Editor Groups (Group 1 <-> Group 2 <-> Explorer)
  const [draggingTabId, setDraggingTabId] = useState<string | null>(null);
  const [editorDropZone, setEditorDropZone] = useState<null | 'left' | 'right'>(null);
  const draggingFileRef = useRef<{
    fileId: string;
    source: 'explorer' | 'group1' | 'group2';
  } | null>(null);

  const parseDraggedFilePayload = useCallback(
    (dt: DataTransfer | null): { fileId: string; source: 'explorer' | 'group1' | 'group2' } | null => {
      if (dt) {
        const raw = dt.getData('application/x-chaucao-file');
        if (raw) {
          try {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed.fileId === 'string' && parsed.fileId) {
              return {
                fileId: parsed.fileId,
                source:
                  parsed.source === 'group1' || parsed.source === 'group2'
                    ? parsed.source
                    : 'explorer',
              };
            }
          } catch {
            // fall through to text/plain or ref
          }
        }
        const plain = dt.getData('text/plain');
        if (plain && wsRef.current.projects.some((p) => p.files.some((f) => f.id === plain))) {
          return { fileId: plain, source: 'explorer' };
        }
      }
      return draggingFileRef.current;
    },
    []
  );

  const hasChauCaoFileDrag = useCallback((dt: DataTransfer | null): boolean => {
    if (draggingFileRef.current) return true;
    if (!dt) return false;
    const types = Array.from(dt.types || []);
    return types.includes('application/x-chaucao-file') || types.includes('text/plain');
  }, []);

  const handleDropToGroup1 = useCallback(
    (fileId: string) => {
      const proj =
        wsRef.current.projects.find((p) => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!proj || !proj.files.some((f) => f.id === fileId)) return;
      commitWsImmediate((prev) => openFileTabInProject(prev, prev.activeProjectId, fileId));
      setIsMarkdownPreview(false);
    },
    [commitWsImmediate]
  );

  const handleDropToGroup2 = useCallback((fileId: string) => {
    const proj =
      wsRef.current.projects.find((p) => p.id === wsRef.current.activeProjectId) ||
      wsRef.current.projects[0];
    if (!proj || !proj.files.some((f) => f.id === fileId)) return;
    setIsSplitOpen(true);
    setSecondaryFileId(fileId);
    setIsSecondaryMarkdownPreview(false);
  }, []);

  const handleSwapEditorGroups = useCallback(() => {
    const proj =
      wsRef.current.projects.find((p) => p.id === wsRef.current.activeProjectId) ||
      wsRef.current.projects[0];
    if (!proj) return;
    const leftId = proj.activeFileId || proj.files[0]?.id;
    const rightId = secondaryFileIdRef.current;
    if (!leftId || !rightId || leftId === rightId) return;
    commitWsImmediate((prev) => openFileTabInProject(prev, prev.activeProjectId, rightId));
    setSecondaryFileId(leftId);
    setIsMarkdownPreview(false);
    setIsSecondaryMarkdownPreview(false);
  }, [commitWsImmediate]);

  // Clear linkedProblemMeta when switching to a project without a linked problem
  useEffect(() => {
    if (!activeProject.linkedProblemId) {
      setLinkedProblemMeta(null);
    }
  }, [activeProject.id, activeProject.linkedProblemId]);

  // Background Live g++ Diagnostics toggle (persisted in localStorage, default true)
  const [liveDiagnosticsEnabled, setLiveDiagnosticsEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('ccj_ide_live_diag');
      return saved === null ? true : saved !== 'false';
    } catch {
      return true;
    }
  });
  const toggleLiveDiagnostics = useCallback(() => {
    setLiveDiagnosticsEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('ccj_ide_live_diag', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  // Auto Standalone 100vw×100vh Fullscreen ONLY while /workspace route is active (KeepAlive-safe!)
  const [isFullscreen, setIsFullscreen] = useState(true);
  useEffect(() => {
    if (isWorkspaceRouteActive && isFullscreen) {
      document.documentElement.setAttribute('data-ide-fullscreen', 'true');
    } else {
      document.documentElement.removeAttribute('data-ide-fullscreen');
    }
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      if (isWorkspaceRouteActive) {
        editorRef.current?.layout?.();
      }
    });
  }, [isFullscreen, isWorkspaceRouteActive]);

  useEffect(() => {
    return () => {
      document.documentElement.removeAttribute('data-ide-fullscreen');
    };
  }, []);

  // Sidebar & Symbols state
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState<'projects' | 'symbols'>('projects');
  const [symbolViewScope, setSymbolViewScope] = useState<'current' | 'workspace'>('current');
  const [symbolSearch, setSymbolSearch] = useState('');

  // Markdown preview mode (keeps Monaco mounted underneath!)
  const [isMarkdownPreview, setIsMarkdownPreview] = useState(false);
  const isActiveMarkdown = inferPersonalFileKind(activeFile.name) === 'markdown';

  // Split Editor secondary file (auto-picks a second file when available)
  const secondaryFile: PersonalWorkspaceFile = useMemo(() => {
    const found = activeProject.files.find((f) => f.id === secondaryFileId);
    if (found) return found;
    return activeProject.files.find((f) => f.id !== activeFile.id) || activeFile;
  }, [activeProject.files, secondaryFileId, activeFile]);
  secondaryFileIdRef.current = secondaryFile.id;
  const isSecondaryMarkdown = inferPersonalFileKind(secondaryFile.name) === 'markdown';

  const allQuickOpenFiles = useMemo(
    () =>
      wsState.projects.flatMap((p) =>
        p.files.map((f) => ({
          id: f.id,
          name: getDisplayFilePath(f),
          content: f.content,
          projectId: p.id,
          projectName: p.name,
        }))
      ),
    [wsState.projects]
  );

  // Toast / status banner
  const [workspaceNotice, setWorkspaceNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  useEffect(() => {
    if (!workspaceNotice) return;
    const t = window.setTimeout(() => setWorkspaceNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [workspaceNotice]);

  // Console Dock state (5 clean unified tabs: Tests & I/O | Mô phỏng | Đo Big-O | Build | Sinh Test)
  const [activeConsoleTab, setActiveConsoleTab] = useState<
    'runner' | 'simulate' | 'complexity' | 'build' | 'stress'
  >('runner');
  activeConsoleTabRef.current = activeConsoleTab;
  const [isConsoleCollapsed, setIsConsoleCollapsed] = useState(false);

  // Unified CP Runner & Step Simulator state
  const [runTargetCppId, setRunTargetCppId] = useState<string>('');
  const [isRunning, setIsRunning] = useState(false);
  const runAllTriggerRef = useRef<(() => void) | null>(null);
  const simStepNavRef = useRef<{ prev: () => void; next: () => void } | null>(null);
  const simDecorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const [externalStdinInject, setExternalStdinInject] = useState<{ seq: number; input: string } | null>(null);
  const [externalAttachFileIds, setExternalAttachFileIds] = useState<{ seq: number; fileIds: string[] } | null>(null);

  // Build / Diagnostics state
  const [buildStatus, setBuildStatus] = useState<'IDLE' | 'BUILDING' | 'OK' | 'CE' | 'ERROR'>('IDLE');
  const [buildDiagnostics, setBuildDiagnostics] = useState<CompilerDiagnostic[]>([]);
  const [buildCompileTimeMs, setBuildCompileTimeMs] = useState<number | null>(null);
  const [buildRawLog, setBuildRawLog] = useState('');
  const [activeDiagIndex, setActiveDiagIndex] = useState(-1);
  const [builtFileName, setBuiltFileName] = useState('');

  // Stress Test (Self-Written, ZERO pre-filled templates) state
  const [stressSolId, setStressSolId] = useState('');
  const [stressBruteId, setStressBruteId] = useState('');
  const [stressGenId, setStressGenId] = useState('');
  const [stressNumTests, setStressNumTests] = useState(20);
  const [stressStopOnFirst, setStressStopOnFirst] = useState(true);
  const [genSeed, setGenSeed] = useState(42);
  const [isPreviewingGen, setIsPreviewingGen] = useState(false);
  const [isRunningStress, setIsRunningStress] = useState(false);
  const [stressError, setStressError] = useState('');
  const [stressResult, setStressResult] = useState<StressTestResponse | null>(null);

  // Editor refs & cursor telemetry
  const editorRef = useRef<any>(null);
  const secondaryEditorRef = useRef<any>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const decorationsRef = useRef<string[]>([]);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [editingTabName, setEditingTabName] = useState<string>('');

  // Persist IDE studio settings
  const updateIdeSettings = useCallback((next: IdeStudioSettings) => {
    setIdeSettings(next);
    saveIdeStudioSettings(next);
  }, []);

  const handleSelectSkin = useCallback(
    (skinId: IdeSkinId) => {
      setIdeSettings(prev => {
        const next = applySkinPreset(prev, skinId);
        saveIdeStudioSettings(next);
        return next;
      });
    },
    []
  );

  // Resolve Monaco Theme & Dual-Contrast Cursor Surface ('light' | 'dark')
  const customBase =
    typeof document !== 'undefined' ? document.documentElement.getAttribute('data-custom-base') : null;
  const resolvedMonacoTheme = useMemo(
    () => resolveIdeMonacoTheme(ideSettings.colorScheme, theme, customBase, monaco),
    [ideSettings.colorScheme, theme, customBase]
  );

  const isLightEditorTheme = useMemo(
    () =>
      resolvedMonacoTheme === 'light' ||
      resolvedMonacoTheme === 'codeblocks-classic' ||
      resolvedMonacoTheme === 'devcpp-classic' ||
      resolvedMonacoTheme === 'cozy-pastel',
    [resolvedMonacoTheme]
  );

  useEffect(() => {
    try {
      registerIdeMonacoThemes(monaco);
      monaco.editor.setTheme(resolvedMonacoTheme);
    } catch {
      // safe fallback
    }
  }, [resolvedMonacoTheme]);

  // Feed active project files (including folder path!) to C++17 Contextual IntelliSense Provider
  useEffect(() => {
    setCppWorkspaceContextProvider(() => {
      const proj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!proj) return [];
      return proj.files.map(f => ({ name: f.name, folder: f.folder, content: f.content }));
    });
    return () => {
      setCppWorkspaceContextProvider(null);
    };
  }, []);

  // Re-layout Monaco smoothly when layout / sidebar / console / split / docked problem pane changes
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      editorRef.current?.layout?.();
      secondaryEditorRef.current?.layout?.();
    });
    return () => cancelAnimationFrame(id);
  }, [
    sidebarOpen,
    isConsoleCollapsed,
    activeConsoleTab,
    ideSettings.layout,
    isMarkdownPreview,
    isSplitOpen,
    isProblemLinkOpen,
  ]);

  // Step Simulator Monaco Live Decorations (ZERO remount via createDecorationsCollection!)
  const handleSimActiveStepChange = useCallback(
    (step: SimulationStepDto | null, meta?: { status: string; isErrorStep: boolean }) => {
      const ed = editorRef.current;
      if (!step || !ed) {
        simDecorationsRef.current?.clear();
        return;
      }
      const model = ed.getModel?.();
      if (!model) {
        simDecorationsRef.current?.clear();
        return;
      }
      const col = simDecorationsRef.current || ed.createDecorationsCollection([]);
      simDecorationsRef.current = col;
      const maxLine = Math.max(1, model.getLineCount());
      const safeLine = Math.max(1, Math.min(maxLine, Math.round(step.line || 1)));
      const localsMap = step.locals || {};
      const hintParts = (step.changedLocals || [])
        .filter((k) => Object.prototype.hasOwnProperty.call(localsMap, k))
        .slice(0, 4)
        .map((k) => `${k}=${String(localsMap[k])}`);
      const hintText = hintParts.length > 0 ? `  // ${hintParts.join(', ')}` : '';
      col.set([
        {
          range: new monaco.Range(safeLine, 1, safeLine, model.getLineMaxColumn(safeLine)),
          options: {
            isWholeLine: true,
            className: meta?.isErrorStep ? 'cc-sim-error-line' : 'cc-sim-active-line',
            glyphMarginClassName: 'cc-sim-glyph',
            after: hintText
              ? { content: hintText, inlineClassName: 'cc-sim-inline-hint' }
              : undefined,
          },
        },
      ]);
      ed.revealLineInCenterIfOutsideViewport?.(safeLine);
    },
    []
  );

  // Auto-clear simulator line highlights when leaving simulator tab, switching file/project, or leaving route
  useEffect(() => {
    if (activeConsoleTab !== 'simulate' || !isWorkspaceRouteActive) {
      simDecorationsRef.current?.clear();
    }
  }, [activeConsoleTab, isWorkspaceRouteActive]);

  useEffect(() => {
    simDecorationsRef.current?.clear();
  }, [activeProject.id, activeFile.id]);

  useEffect(() => {
    return () => {
      simDecorationsRef.current?.clear();
      simDecorationsRef.current = null;
    };
  }, []);

  const defaultSimInput = useMemo(() => {
    if (externalStdinInject?.input) return externalStdinInject.input;
    const inpFile = activeProject.files.find((f) => inferPersonalFileKind(f.name) === 'input');
    return inpFile ? inpFile.content : '';
  }, [externalStdinInject?.input, activeProject.files]);

  // Source C++ files inside Active Project
  const cppFiles = useMemo(
    () => activeProject.files.filter(f => inferPersonalFileKind(f.name) === 'cpp'),
    [activeProject.files]
  );

  const handleComplexityJumpToLine = useCallback(
    (line: number) => {
      const target =
        (runTargetCppId ? cppFiles.find((f) => f.id === runTargetCppId) : undefined) ||
        (inferPersonalFileKind(activeFile.name) === 'cpp' ? activeFile : undefined) ||
        cppFiles[0];
      if (!target) return;
      if (target.id !== activeFile.id) {
        commitWsImmediate((prev) => openFileTabInProject(prev, prev.activeProjectId, target.id));
        setIsMarkdownPreview(false);
      }
      window.setTimeout(() => {
        const ed = editorRef.current;
        if (!ed) return;
        const safeLine = Math.max(1, Math.round(line || 1));
        ed.revealLineInCenter?.(safeLine);
        ed.setPosition?.({ lineNumber: safeLine, column: 1 });
        ed.focus?.();
      }, 50);
    },
    [runTargetCppId, cppFiles, activeFile, commitWsImmediate]
  );

  // Live Symbols index (current file vs whole active project)
  const symbolIndex = useMemo<CppWorkspaceSymbolIndex>(() => {
    if (symbolViewScope === 'workspace') {
      return scanWorkspaceCppSymbols(
        activeProject.files.map(f => ({ name: f.name, content: f.content })),
        activeFile.name
      );
    }
    if (getPersonalMonacoLanguage(activeFile.name) !== 'cpp') {
      return {
        fileName: activeFile.name,
        structs: [],
        functions: [],
        globals: [],
        locals: [],
        macros: [],
        typeAliases: {},
      };
    }
    return scanCppSymbols(activeFile.content, activeFile.name);
  }, [activeProject.files, activeFile.name, activeFile.content, symbolViewScope]);

  const filteredSymbols = useMemo(() => {
    const q = symbolSearch.trim().toLowerCase();
    const match = (s?: string) => !q || (s || '').toLowerCase().includes(q);
    return {
      functions: symbolIndex.functions.filter(
        fn => match(fn.name) || match(fn.signature) || match(fn.fileName)
      ),
      structs: symbolIndex.structs.filter(
        st =>
          match(st.name) ||
          st.fields.some(m => match(m.name) || match(m.type)) ||
          st.methods.some(m => match(m.name) || match(m.signature))
      ),
      globals: symbolIndex.globals.filter(g => match(g.name) || match(g.type)),
      macros: symbolIndex.macros.filter(m => match(m.name) || match(m.value)),
    };
  }, [symbolIndex, symbolSearch]);

  // Apply Monaco Red Squiggly Markers & #FF8000 Code::Blocks Error Line Decorations
  useEffect(() => {
    const ed = editorRef.current;
    if (!ed) return;
    const model = ed.getModel?.();
    if (!model) return;

    const currentLower = activeFile.name.toLowerCase();
    const builtLower = builtFileName.toLowerCase();
    const relevant = buildDiagnostics.filter(d => {
      const base = (d.file || '').split(/[\\/]/).pop()?.toLowerCase() || '';
      if (!base || base === 'main.cpp' || base === 'solution.cpp') {
        return currentLower === builtLower || (!builtLower && inferPersonalFileKind(activeFile.name) === 'cpp');
      }
      return base === currentLower;
    });

    const markers = relevant.map(d => ({
      severity:
        d.severity === 'error'
          ? monaco.MarkerSeverity.Error
          : d.severity === 'warning'
            ? monaco.MarkerSeverity.Warning
            : monaco.MarkerSeverity.Info,
      message: d.message,
      startLineNumber: Math.max(1, d.line || 1),
      startColumn: Math.max(1, d.column || 1),
      endLineNumber: Math.max(1, d.line || 1),
      endColumn: Math.max(2, (d.column || 1) + 12),
    }));
    monaco.editor.setModelMarkers(model, 'chaucao-gpp-diag', markers);

    const newDecos = relevant
      .filter(d => d.severity === 'error' || d.severity === 'warning')
      .map(d => ({
        range: new monaco.Range(Math.max(1, d.line || 1), 1, Math.max(1, d.line || 1), 1),
        options: {
          isWholeLine: true,
          className: d.severity === 'error' ? 'ide-cb-error-line' : 'ide-cb-warning-line',
          glyphMarginClassName: d.severity === 'error' ? 'ide-cb-error-glyph' : 'ide-cb-warning-glyph',
          hoverMessage: { value: `**${d.severity.toUpperCase()}**: ${d.message}` },
        },
      }));
    decorationsRef.current = ed.deltaDecorations(decorationsRef.current, newDecos);
  }, [buildDiagnostics, activeFile.id, activeFile.name, builtFileName]);

  // 1) Debounced 350ms Pure-Client CP Static Lint (owner 'chaucao-cp-lint')
  useEffect(() => {
    const ed = editorRef.current;
    const model = ed?.getModel?.();
    if (!model) return;
    const kind = inferPersonalFileKind(activeFile.name);
    if (kind !== 'cpp' && kind !== 'header') {
      try {
        monaco.editor.setModelMarkers(model, 'chaucao-cp-lint', []);
      } catch {
        // ignore disposed model
      }
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const curModel = editorRef.current?.getModel?.();
        if (!curModel || curModel.isDisposed?.()) return;
        const lintItems = analyzeCppCpLint(curModel.getValue());
        const lineCount = curModel.getLineCount();
        const markers: monaco.editor.IMarkerData[] = lintItems.map((item) => {
          const line = Math.max(1, Math.min(lineCount, item.line));
          const maxCol = curModel.getLineMaxColumn(line);
          return {
            severity:
              item.severity === 'warning'
                ? monaco.MarkerSeverity.Warning
                : monaco.MarkerSeverity.Info,
            message: `[ChauCao CP Lint] ${item.message}`,
            startLineNumber: line,
            startColumn: Math.max(1, Math.min(maxCol, item.startCol)),
            endLineNumber: line,
            endColumn: Math.max(2, Math.min(maxCol, item.endCol)),
            source: 'ChauCao CP Lint',
            code: item.code,
          };
        });
        monaco.editor.setModelMarkers(curModel, 'chaucao-cp-lint', markers);
      } catch {
        // ignore disposed model
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeFile.id, activeFile.name, activeFile.content]);

  // 2) Background Live g++ Diagnostics (1200ms debounce + AbortController, silent, never steals focus)
  const liveDiagAbortRef = useRef<AbortController | null>(null);
  const liveDiagInFlightRef = useRef<Promise<void> | null>(null);
  const lastLiveDiagKeyRef = useRef<string>('');
  const buildStatusRef = useRef(buildStatus);
  buildStatusRef.current = buildStatus;
  useEffect(() => {
    if (liveDiagAbortRef.current) {
      liveDiagAbortRef.current.abort();
      liveDiagAbortRef.current = null;
    }
    if (!liveDiagnosticsEnabled || !serverUrl) return;
    if (inferPersonalFileKind(activeFile.name) !== 'cpp') return;
    if (isRunning || buildStatusRef.current === 'BUILDING') return;
    const codeSnapshot = activeFile.content;
    if (!codeSnapshot.trim()) {
      lastLiveDiagKeyRef.current = '';
      setBuildDiagnostics([]);
      return;
    }
    const diagKey = `${activeFile.id}:${codeSnapshot}`;
    if (lastLiveDiagKeyRef.current === diagKey) return;

    const timer = window.setTimeout(() => {
      if (buildStatusRef.current === 'BUILDING') return;
      const controller = new AbortController();
      liveDiagAbortRef.current = controller;
      const proj =
        wsRef.current.projects.find((p) => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      const liveHeaders = (proj?.files || [])
        .filter((f) => inferPersonalFileKind(f.name) === 'header')
        .map((f) => ({ name: f.name, content: f.content }));

      let reqPromise: Promise<void> | null = null;
      reqPromise = (async () => {
        try {
          const res = await apiFetch(`${serverUrl}/api/compile-check`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              code: codeSnapshot,
              fileName: activeFile.name,
              memoryLimit: 256,
              extraHeaders: liveHeaders,
            }),
          });
          if (controller.signal.aborted || !res.ok) return;
          const data = await res.json().catch(() => null);
          if (controller.signal.aborted || !data || typeof data !== 'object') return;
          lastLiveDiagKeyRef.current = diagKey;
          const diags: CompilerDiagnostic[] = Array.isArray(data.diagnostics) ? data.diagnostics : [];
          setBuiltFileName(activeFile.name);
          setBuildDiagnostics(diags);
          if (typeof data.compileTimeMs === 'number') setBuildCompileTimeMs(data.compileTimeMs);
          if (typeof data.rawLog === 'string') setBuildRawLog(data.rawLog);
          setBuildStatus(data.success ? 'OK' : 'CE');
        } catch {
          // Silently ignore aborted or offline background compile-check
        } finally {
          if (liveDiagInFlightRef.current === reqPromise) {
            liveDiagInFlightRef.current = null;
          }
        }
      })();
      liveDiagInFlightRef.current = reqPromise;
    }, 1200);

    return () => {
      window.clearTimeout(timer);
      if (liveDiagAbortRef.current) {
        liveDiagAbortRef.current.abort();
        liveDiagAbortRef.current = null;
      }
    };
  }, [liveDiagnosticsEnabled, serverUrl, activeFile.id, activeFile.name, activeFile.content, isRunning]);

  const buildErrorCount = useMemo(
    () => buildDiagnostics.filter(d => d.severity === 'error').length,
    [buildDiagnostics]
  );

  // Helper: collect active project's .h/.hpp headers for multi-file g++ compile
  const getProjectExtraHeaders = useCallback((): Array<{ name: string; content: string }> => {
    const proj =
      wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
      wsRef.current.projects[0];
    if (!proj) return [];
    return proj.files
      .filter(f => inferPersonalFileKind(f.name) === 'header')
      .map(f => ({ name: f.name, content: f.content }));
  }, []);

  // Resolve target .cpp file to build/run
  const resolveTargetCppFile = useCallback((): PersonalWorkspaceFile | null => {
    const proj =
      wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
      wsRef.current.projects[0];
    if (!proj) return null;
    if (runTargetCppId) {
      const picked = proj.files.find(f => f.id === runTargetCppId && inferPersonalFileKind(f.name) === 'cpp');
      if (picked) return picked;
    }
    const cur = proj.files.find(f => f.id === proj.activeFileId);
    if (cur && inferPersonalFileKind(cur.name) === 'cpp') return cur;
    return proj.files.find(f => inferPersonalFileKind(f.name) === 'cpp') || null;
  }, [runTargetCppId]);

  const focusFileLine = useCallback((fileId: string, line = 1, column = 1) => {
    commitWsImmediate(prev => openFileTabInProject(prev, prev.activeProjectId, fileId));
    setIsMarkdownPreview(false);
    window.setTimeout(() => {
      const ed = editorRef.current;
      if (!ed) return;
      const safeLine = Math.max(1, line);
      const safeCol = Math.max(1, column);
      ed.revealLineInCenter?.(safeLine);
      ed.setPosition?.({ lineNumber: safeLine, column: safeCol });
      ed.focus?.();
    }, 60);
  }, [commitWsImmediate]);

  const handleJumpToDiagnostic = useCallback(
    (diag: CompilerDiagnostic, index: number) => {
      setActiveDiagIndex(index);
      const proj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!proj) return;
      const base = (diag.file || '').split(/[\\/]/).pop()?.toLowerCase() || '';
      const matched =
        proj.files.find(f => f.name.toLowerCase() === base) ||
        proj.files.find(f => f.name.toLowerCase() === builtFileName.toLowerCase()) ||
        proj.files.find(f => inferPersonalFileKind(f.name) === 'cpp') ||
        proj.files[0];
      if (matched) {
        focusFileLine(matched.id, diag.line || 1, diag.column || 1);
      }
    },
    [builtFileName, focusFileLine]
  );

  const handleStepDiagnostic = useCallback(
    (delta: -1 | 1) => {
      if (buildDiagnostics.length === 0) return;
      const nextIdx =
        activeDiagIndex < 0
          ? delta > 0
            ? 0
            : buildDiagnostics.length - 1
          : (activeDiagIndex + delta + buildDiagnostics.length) % buildDiagnostics.length;
      handleJumpToDiagnostic(buildDiagnostics[nextIdx], nextIdx);
    },
    [buildDiagnostics, activeDiagIndex, handleJumpToDiagnostic]
  );

  const handleJumpToSymbol = useCallback(
    (line: number, fileName?: string) => {
      const proj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!proj) return;
      const matched = fileName
        ? proj.files.find(f => f.name.toLowerCase() === fileName.toLowerCase())
        : proj.files.find(f => f.id === proj.activeFileId);
      if (matched) {
        focusFileLine(matched.id, line, 1);
      }
    },
    [focusFileLine]
  );

  // ── 1. Build (Compile-Only via POST /api/compile-check, Ctrl+F9) ───────────
  const handleBuild = useCallback(async () => {
    if (buildStatus === 'BUILDING') return;
    flushWorkspaceState();
    const target = resolveTargetCppFile();
    if (!target || !target.content.trim()) {
      setIsConsoleCollapsed(false);
      setActiveConsoleTab('build');
      setBuildStatus('ERROR');
      setBuildDiagnostics([]);
      setBuildRawLog('Tệp C++ đang trống — hãy viết mã nguồn trước khi Build.');
      return;
    }

    setIsConsoleCollapsed(false);
    setActiveConsoleTab('build');
    setBuildStatus('BUILDING');
    setBuildDiagnostics([]);
    setActiveDiagIndex(-1);
    setBuiltFileName(target.name);
    setBuildRawLog('');
    triggerVfxCheer('run');
    lastLiveDiagKeyRef.current = `${target.id}:${target.content}`;

    if (liveDiagInFlightRef.current) {
      await liveDiagInFlightRef.current.catch(() => {});
    }

    try {
      const res = await apiFetch(`${serverUrl}/api/compile-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: target.content,
          fileName: target.name,
          memoryLimit: 256,
          extraHeaders: getProjectExtraHeaders(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBuildStatus('ERROR');
        setBuildRawLog(data?.error || data?.message || `Lỗi máy chủ (${res.status})`);
        return;
      }
      const diags: CompilerDiagnostic[] = Array.isArray(data.diagnostics) ? data.diagnostics : [];
      setBuildDiagnostics(diags);
      setBuildCompileTimeMs(typeof data.compileTimeMs === 'number' ? data.compileTimeMs : null);
      setBuildRawLog(String(data.rawLog || ''));
      setBuildStatus(data.success ? 'OK' : 'CE');
      setActiveDiagIndex(diags.length > 0 ? 0 : -1);
    } catch (err: any) {
      setBuildStatus('ERROR');
      setBuildRawLog('Không thể kết nối máy chủ biên dịch: ' + (err?.message || String(err)));
    }
  }, [buildStatus, flushWorkspaceState, resolveTargetCppFile, serverUrl, getProjectExtraHeaders]);

  // ── 2. Run (Unified ChauCao CP Runner via F9 / Ctrl+Enter / Topbar Run) ───
  const handleRun = useCallback(async () => {
    if (isRunning) return;
    flushWorkspaceState();
    setIsConsoleCollapsed(false);
    const switchingTab = activeConsoleTab !== 'runner';
    if (switchingTab) {
      setActiveConsoleTab('runner');
    }
    triggerVfxCheer('run');
    const target = resolveTargetCppFile();
    if (target) {
      lastLiveDiagKeyRef.current = `${target.id}:${target.content}`;
    }
    if (liveDiagInFlightRef.current) {
      await liveDiagInFlightRef.current.catch(() => {});
    }
    if (switchingTab || !runAllTriggerRef.current) {
      window.setTimeout(() => {
        runAllTriggerRef.current?.();
      }, 60);
    } else {
      runAllTriggerRef.current();
    }
  }, [isRunning, flushWorkspaceState, activeConsoleTab, resolveTargetCppFile]);

  // ── 3. Save Stdout directly into Project File ──────────────────────────────
  const handleSaveOutputToProject = useCallback(
    (outputText: string) => {
      if (!outputText) return;
      flushWorkspaceState();
      const curProj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!curProj) return;
      const defaultName = 'output.out';
      const existing = curProj.files.find(
        f => !f.folder && f.name.toLowerCase() === defaultName
      );
      if (existing) {
        commitWsImmediate(prev =>
          updateFileContentInProject(prev, prev.activeProjectId, existing.id, outputText)
        );
        syncMonacoModelValue(`personal/${curProj.id}/${existing.id}/${existing.name}`, outputText);
        setWorkspaceNotice({ type: 'ok', text: `Đã cập nhật kết quả vào tệp ${existing.name}` });
      } else {
        const added = addFileToProject(wsRef.current, curProj.id, defaultName, outputText, {
          activate: false,
        });
        if ('state' in added) {
          commitWsImmediate(added.state);
          syncMonacoModelValue(
            `personal/${curProj.id}/${added.createdFile.id}/${added.createdFile.name}`,
            outputText
          );
          setWorkspaceNotice({
            type: 'ok',
            text: `Đã lưu kết quả ra tệp mới ${added.createdFile.name}`,
          });
        } else {
          setWorkspaceNotice({ type: 'err', text: added.error });
        }
      }
    },
    [flushWorkspaceState, commitWsImmediate, syncMonacoModelValue]
  );

  // ── 4. Export Active Project as .zip ───────────────────────────────────────
  const handleExportProjectZip = () => {
    try {
      flushWorkspaceState();
      const curProj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0] ||
        activeProject;
      const blob = buildZipBlob(
        curProj.files.map(f => ({ name: f.name, content: f.content }))
      );
      const safeName = activeProject.name.replace(/[^A-Za-z0-9._-]/g, '_') || 'cpp_project';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã xuất ${activeProject.files.length} tệp thành ${safeName}.zip`,
      });
    } catch (err: any) {
      setWorkspaceNotice({ type: 'err', text: 'Lỗi xuất file ZIP: ' + (err?.message || String(err)) });
    }
  };

  // ── 5. Import Files / Archive / OS Folder into Active Project ────────────
  const commitImportedEntries = (
    entries: Array<{ name: string; content: string; folder?: string }>,
    skippedInitial: string[] = [],
    preserveFolders = false
  ) => {
    if (entries.length === 0) {
      setWorkspaceNotice({
        type: 'err',
        text: skippedInitial.length > 0
          ? `Không có tệp văn bản/mã nguồn hợp lệ (đã bỏ qua ${skippedInitial.length} tệp nhị phân hoặc không hỗ trợ).`
          : 'Không tìm thấy tệp hợp lệ để nhập.',
      });
      return;
    }

    const res = importFilesIntoProject(wsRef.current, activeProject.id, entries, { preserveFolders });
    commitWsImmediate(res.state);
    const updatedProj = res.state.projects.find((p) => p.id === activeProject.id);
    if (updatedProj) {
      for (const f of updatedProj.files) {
        syncMonacoModelValue(`personal/${updatedProj.id}/${f.id}/${f.name}`, f.content);
      }
    }
    const totalSkipped = skippedInitial.length + res.skipped.length;
    if (res.importedCount > 0) {
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã mở ${res.importedCount} tệp vào ${activeProject.name}${
          totalSkipped > 0 ? ` (bỏ qua ${totalSkipped})` : ''
        }`,
      });
    } else {
      setWorkspaceNotice({
        type: 'err',
        text: `Không nhập được tệp nào (hỗ trợ C/C++, Python, JS/TS, Java, Pascal, Go, Rust, C#, Web/Config, Testcase .inp/.out/.txt/.md).`,
      });
    }
  };

  const handleImportFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const entries: Array<{ name: string; content: string }> = [];
    let hasArchiveWithFolders = false;

    for (const file of Array.from(fileList)) {
      if (file.name.toLowerCase().endsWith('.zip')) {
        try {
          const ab = await file.arrayBuffer();
          const extracted = await extractTextEntriesFromZip(ab);
          if (extracted.some((item) => item.name.includes('/') || item.name.includes('\\'))) {
            hasArchiveWithFolders = true;
          }
          entries.push(...extracted);
        } catch {
          setWorkspaceNotice({ type: 'err', text: `Không thể giải nén ${file.name}` });
        }
      } else {
        try {
          const text = await file.text();
          entries.push({ name: file.name, content: text });
        } catch {
          // ignore unreadable file
        }
      }
    }
    e.target.value = '';
    commitImportedEntries(entries, [], hasArchiveWithFolders);
  };

  const handleImportFolderChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const ignoredDirs = new Set([
      'node_modules',
      '.git',
      '.hg',
      '.svn',
      '__pycache__',
      'dist',
      'build',
      '.next',
      '.vs',
      '.idea',
    ]);
    const allowedExtSet = new Set<string>(PERSONAL_WORKSPACE_IMPORT_EXTENSIONS);
    const entries: Array<{ name: string; content: string; folder?: string }> = [];
    const skipped: string[] = [];

    for (const file of Array.from(fileList)) {
      const relRaw = String((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name);
      const segments = relRaw.replace(/\\/g, '/').split('/').filter(Boolean);
      if (segments.some((seg) => ignoredDirs.has(seg.toLowerCase()))) {
        continue;
      }
      const dot = file.name.lastIndexOf('.');
      const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
      if (!allowedExtSet.has(ext)) {
        skipped.push(relRaw);
        continue;
      }

      // Strip the outer picked directory name so inner hierarchy maps cleanly into project root
      const innerDirs = segments.length > 2 ? segments.slice(1, -1) : [];
      const folder = innerDirs.join('/');
      try {
        const text = await file.text();
        entries.push({ name: file.name, folder, content: text });
      } catch {
        skipped.push(relRaw);
      }
    }
    e.target.value = '';
    commitImportedEntries(entries, skipped, true);
  };

  // ── 7. Instant Blank File (VS Code style: main.cpp, main2.cpp...) & Quick Create ──
  const handleInstantCreateBlankFile = useCallback(
    (
      defaultExt = '.cpp',
      targetFolder = '',
      stressRole: null | 'solution' | 'brute' | 'gen' = null
    ) => {
      const curProj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!curProj) return;

      const baseStem =
        stressRole === 'solution' || stressRole === 'brute' || stressRole === 'gen'
          ? stressRole
          : defaultExt === '.md'
            ? 'notes'
            : defaultExt === '.inp' || defaultExt === '.out'
              ? 'test'
              : 'main';

      const nextName = generateNextUntitledFileName(
        curProj.files,
        baseStem,
        defaultExt || '.cpp',
        targetFolder || ''
      );
      const added = addBlankFileToProject(
        wsRef.current,
        curProj.id,
        nextName,
        targetFolder || ''
      );
      if ('error' in added) {
        setWorkspaceNotice({ type: 'err', text: added.error });
        return;
      }
      commitWsImmediate(added.state);
      if (stressRole && inferPersonalFileKind(added.createdFile.name) === 'cpp') {
        if (stressRole === 'solution') setStressSolId(added.createdFile.id);
        if (stressRole === 'brute') setStressBruteId(added.createdFile.id);
        if (stressRole === 'gen') setStressGenId(added.createdFile.id);
      }
      setIsMarkdownPreview(false);
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã tạo tệp trống ${getDisplayFilePath(added.createdFile)}`,
      });
      requestAnimationFrame(() => {
        editorRef.current?.focus?.();
      });
    },
    [commitWsImmediate]
  );

  // Keep both Monaco instances properly sized when toggling split or resizing panes
  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      editorRef.current?.layout?.();
      secondaryEditorRef.current?.layout?.();
    });
    return () => cancelAnimationFrame(rafId);
  }, [isSplitOpen, layoutSizes.splitRatio, secondaryFile.id]);

  const openQuickCreateFile = useCallback(
    (
      defaultExt = '.cpp',
      stressRole: null | 'solution' | 'brute' | 'gen' = null,
      targetFolder = ''
    ) => {
      setQuickCreateDefaultExt(defaultExt || '.cpp');
      setQuickCreateTargetFolder(targetFolder || '');
      setPendingStressRole(stressRole);
      setIsQuickCreateFileOpen(true);
    },
    []
  );

  const handleQuickCreateFile = useCallback(
    (fileName: string): { error?: string } | void => {
      const curProj =
        wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) ||
        wsRef.current.projects[0];
      if (!curProj) {
        return { error: 'Không tìm thấy Project đang mở.' };
      }
      const added = addBlankFileToProject(
        wsRef.current,
        curProj.id,
        fileName,
        quickCreateTargetFolder
      );
      if ('error' in added) {
        return { error: added.error };
      }
      commitWsImmediate(added.state);
      if (pendingStressRole && inferPersonalFileKind(added.createdFile.name) === 'cpp') {
        if (pendingStressRole === 'solution') setStressSolId(added.createdFile.id);
        if (pendingStressRole === 'brute') setStressBruteId(added.createdFile.id);
        if (pendingStressRole === 'gen') setStressGenId(added.createdFile.id);
      }
      setPendingStressRole(null);
      setQuickCreateTargetFolder('');
      setIsMarkdownPreview(false);
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã tạo tệp trắng ${getDisplayFilePath(added.createdFile)} (0% code mẫu)`,
      });
      requestAnimationFrame(() => {
        editorRef.current?.focus?.();
      });
    },
    [commitWsImmediate, pendingStressRole, quickCreateTargetFolder]
  );

  const handleCreateBlankStressCpp = (roleLabel: 'solution' | 'brute' | 'gen') => {
    openQuickCreateFile('.cpp', roleLabel);
  };

  const handlePreviewGenerator = async () => {
    flushWorkspaceState();
    const curProj =
      wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) || activeProject;
    const genFile = curProj.files.find(f => f.id === stressGenId);
    if (!genFile || !genFile.content.trim()) {
      setStressError('Hãy tự tạo & viết code cho tệp Sinh test (.cpp) trước khi sinh thử Input.');
      return;
    }
    setIsPreviewingGen(true);
    setStressError('');
    const seedVal = Number.isFinite(genSeed) ? Math.trunc(genSeed) : 42;
    try {
      const res = await apiFetch(`${serverUrl}/api/stress-test/preview-gen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genCode: genFile.content,
          seed: seedVal,
          timeLimit: 2000,
          memoryLimit: 256,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'OK') {
        setStressError(data?.error || data?.stderr || `Lỗi sinh Input (${res.status})`);
        return;
      }
      const nextSeed = (typeof data.seed === 'number' ? data.seed : seedVal) + 1;
      setGenSeed(nextSeed);
      setExternalStdinInject((prev) => ({
        seq: (prev?.seq || 0) + 1,
        input: String(data.input ?? ''),
      }));
      setActiveConsoleTab('runner');
      setIsConsoleCollapsed(false);
      setWorkspaceNotice({ type: 'ok', text: `Đã sinh Input Seed #${seedVal} vào khung Tests & I/O!` });
    } catch (err: any) {
      setStressError('Không thể kết nối máy chủ sinh Input: ' + (err?.message || String(err)));
    } finally {
      setIsPreviewingGen(false);
    }
  };

  const handleRunStressTest = async () => {
    flushWorkspaceState();
    const curProj =
      wsRef.current.projects.find(p => p.id === wsRef.current.activeProjectId) || activeProject;
    const solFile = curProj.files.find(f => f.id === stressSolId);
    const bruteFile = curProj.files.find(f => f.id === stressBruteId);
    const genFile = curProj.files.find(f => f.id === stressGenId);
    if (!solFile?.content.trim() || !bruteFile?.content.trim() || !genFile?.content.trim()) {
      setStressError('Cần chọn đủ 3 tệp .cpp có nội dung (Lời giải, Code trâu, Sinh test) do bạn tự viết.');
      return;
    }
    setIsRunningStress(true);
    setStressError('');
    setStressResult(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/stress-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          solutionCode: solFile.content,
          bruteCode: bruteFile.content,
          genCode: genFile.content,
          numTests: Math.max(1, Math.min(STRESS_MAX_TESTS, stressNumTests)),
          stopOnFirstFail: stressStopOnFirst,
          timeLimit: 2000,
          memoryLimit: 256,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStressError(data?.error || data?.message || `Lỗi máy chủ (${res.status})`);
      } else {
        setStressResult(data as StressTestResponse);
      }
    } catch (err: any) {
      setStressError('Không thể kết nối máy chủ đối chứng: ' + (err?.message || String(err)));
    } finally {
      setIsRunningStress(false);
    }
  };

  // ── Keyboard Shortcuts (Ctrl+F9, F9, Ctrl+S, Ctrl+P, Ctrl+Shift+F, Ctrl+`, Alt+N, Alt+\, Alt+F1/F2) ──
  const buildRef = useRef(handleBuild);
  buildRef.current = handleBuild;
  const runRef = useRef(handleRun);
  runRef.current = handleRun;
  const stepDiagRef = useRef(handleStepDiagnostic);
  stepDiagRef.current = handleStepDiagnostic;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isWorkspaceRouteActive) return;
      if (
        isQuickCreateFileOpen ||
        isQuickOpenOpen ||
        isCustomizerOpen ||
        isStressGuideOpen
      ) {
        return;
      }
      const keyLower = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && keyLower === 's') {
        e.preventDefault();
        persistLocalWorkspace(user?.id, wsRef.current);
        setSaveBadgeText('✓ Đã lưu ngay');
        scheduleCloudSync(wsRef.current);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && keyLower === 'p') {
        e.preventDefault();
        setQuickOpenMode('files');
        setIsQuickOpenOpen(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && keyLower === 'f') {
        e.preventDefault();
        setQuickOpenMode('search');
        setIsQuickOpenOpen(true);
        return;
      }
      const targetEl = e.target instanceof HTMLElement ? e.target : null;
      if (targetEl && !targetEl.closest('.monaco-editor')) {
        const tag = targetEl.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || targetEl.isContentEditable) {
          return;
        }
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && keyLower === 'n') {
        e.preventDefault();
        handleInstantCreateBlankFile('.cpp', '');
      } else if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'Backslash' || e.key === '\\')) {
        e.preventDefault();
        setIsSplitOpen(v => !v);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'F9') {
        e.preventDefault();
        void buildRef.current();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'F9') {
        e.preventDefault();
        void runRef.current();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void runRef.current();
      } else if ((e.ctrlKey || e.metaKey) && (e.code === 'Backquote' || e.key === '`')) {
        e.preventDefault();
        setIsConsoleCollapsed(c => !c);
      } else if (e.altKey && e.key === 'F1') {
        e.preventDefault();
        stepDiagRef.current(-1);
      } else if (e.altKey && e.key === 'F2') {
        e.preventDefault();
        stepDiagRef.current(1);
      } else if (
        activeConsoleTab === 'simulate' &&
        !isConsoleCollapsed &&
        ((e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === 'ArrowRight') ||
          (!e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === 'F10'))
      ) {
        e.preventDefault();
        simStepNavRef.current?.next();
      } else if (
        activeConsoleTab === 'simulate' &&
        !isConsoleCollapsed &&
        ((e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === 'ArrowLeft') ||
          (e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && e.key === 'F10'))
      ) {
        e.preventDefault();
        simStepNavRef.current?.prev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    user?.id,
    isWorkspaceRouteActive,
    activeConsoleTab,
    isConsoleCollapsed,
    isQuickCreateFileOpen,
    isQuickOpenOpen,
    isCustomizerOpen,
    isStressGuideOpen,
    openQuickCreateFile,
    scheduleCloudSync,
    persistLocalWorkspace,
  ]);

  // Monaco Editor Mount (ONE permanent mount!)
  const handleEditorMount = (editor: any, monacoInstance: any) => {
    editorRef.current = editor;
    attachSmartSuggestDismiss(editor);
    registerIdeMonacoThemes(monacoInstance);
    registerCppSuggestions(monacoInstance);
    monacoInstance.editor.setTheme(resolvedMonacoTheme);

    editor.onDidChangeCursorPosition((ev: any) => {
      if (ev?.position) {
        setCursorPos({ line: ev.position.lineNumber, col: ev.position.column });
      }
    });

    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
      void runRef.current();
    });
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.F9, () => {
      void buildRef.current();
    });
    editor.addCommand(monacoInstance.KeyCode.F9, () => {
      void runRef.current();
    });
  };

  // Project CRUD Handlers (wired into ChauCaoExplorerTree)
  const handleCreateProjectByName = useCallback(
    (name: string): { error?: string } | void => {
      const res = createProject(wsRef.current, name);
      if ('error' in res) return { error: res.error };
      commitWsImmediate(res.state);
      setRunTargetCppId('');
      setIsMarkdownPreview(false);
      setWorkspaceNotice({ type: 'ok', text: `Đã tạo workspace ${res.createdProject.name}` });
    },
    [commitWsImmediate]
  );

  const handleRenameProjectByName = useCallback(
    (projectId: string, name: string): { error?: string } | void => {
      const res = renameProject(wsRef.current, projectId, name);
      if ('error' in res) return { error: res.error };
      commitWsImmediate(res.state);
    },
    [commitWsImmediate]
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      const res = deleteProject(wsRef.current, projectId);
      if ('error' in res) {
        setWorkspaceNotice({ type: 'err', text: res.error });
        return;
      }
      commitWsImmediate(res.state);
    },
    [commitWsImmediate]
  );

  // File CRUD + Quick Open + Batch Test Pair Handlers
  const handleQuickOpenSelect = useCallback(
    (fileId: string, line?: number, projectId?: string) => {
      commitWsImmediate((prev) => {
        let next = prev;
        const targetProjId = projectId || prev.activeProjectId;
        if (projectId && projectId !== prev.activeProjectId) {
          next = selectProject(next, projectId);
        }
        return openFileTabInProject(next, targetProjId, fileId);
      });
      setIsMarkdownPreview(false);
      if (typeof line === 'number' && line >= 1) {
        window.setTimeout(() => {
          const ed = editorRef.current;
          if (ed) {
            ed.revealLineInCenter?.(line);
            ed.setPosition?.({ lineNumber: line, column: 1 });
            ed.focus?.();
          }
        }, 65);
      } else {
        requestAnimationFrame(() => editorRef.current?.focus?.());
      }
    },
    [commitWsImmediate]
  );

  const handleCreateTestPair = useCallback(
    (baseName: string, inputContent = '', expectedContent = '', folder = '') => {
      const cleanStem =
        baseName
          .trim()
          .replace(/\.(inp|out|ans|txt)$/i, '')
          .replace(/[^A-Za-z0-9_-]/g, '_') || 'test1';
      let nextState = wsRef.current;
      const proj =
        nextState.projects.find((p) => p.id === nextState.activeProjectId) || nextState.projects[0];
      if (!proj) return;

      const folderLower = (folder || '').trim().toLowerCase();
      const existingLower = new Set(
        proj.files
          .filter((f) => (f.folder || '').toLowerCase() === folderLower)
          .map((f) => f.name.toLowerCase())
      );
      let stem = cleanStem;
      let idx = 2;
      while (
        (existingLower.has(`${stem}.inp`) || existingLower.has(`${stem}.out`)) &&
        idx < 99
      ) {
        stem = `${cleanStem}_${idx}`;
        idx += 1;
      }

      const inpRes = addFileToProject(nextState, proj.id, `${stem}.inp`, inputContent, {
        activate: false,
        folder,
      });
      if ('error' in inpRes) {
        setWorkspaceNotice({ type: 'err', text: inpRes.error });
        return;
      }
      nextState = inpRes.state;

      const outRes = addFileToProject(nextState, proj.id, `${stem}.out`, expectedContent, {
        activate: false,
        folder,
      });
      if ('error' in outRes) {
        setWorkspaceNotice({ type: 'err', text: outRes.error });
        return;
      }
      commitWsImmediate(outRes.state);
      setExternalAttachFileIds(prev => ({
        seq: (prev?.seq || 0) + 1,
        fileIds: [inpRes.createdFile.id],
      }));
      const prefix = folder ? `${folder}/` : '';
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã tạo cặp tệp ${prefix}${stem}.inp & ${prefix}${stem}.out trong ${proj.name}`,
      });
    },
    [commitWsImmediate]
  );

  const handleChangeLinkedWebProblem = useCallback(
    (webProblem: ExternalWebProblem | null) => {
      commitWsImmediate(prev => setProjectLinkedWebProblem(prev, prev.activeProjectId, webProblem));
      if (webProblem) {
        setLinkedProblemMeta(null);
      }
    },
    [commitWsImmediate]
  );

  const handleLoadAllSamples = useCallback(
    (samples: Array<{ input: string; output: string }>, baseName?: string) => {
      if (!Array.isArray(samples) || samples.length === 0) return;
      const cleanBase =
        (baseName || 'sample')
          .trim()
          .replace(/\.(inp|out|ans|txt)$/i, '')
          .replace(/[^A-Za-z0-9_-]/g, '_')
          .slice(0, 32) || 'sample';

      const sampleInpIds: string[] = [];
      commitWsImmediate(prev => {
        const proj = prev.projects.find(p => p.id === prev.activeProjectId) || prev.projects[0];
        if (!proj) return prev;
        let next = prev;
        samples.forEach((sample, idx) => {
          const stem = samples.length === 1 ? cleanBase : `${cleanBase}_${idx + 1}`;
          const inpUp = upsertWorkspaceFileContentByName(next, proj.id, `${stem}.inp`, sample.input || '', '');
          if ('state' in inpUp) {
            next = inpUp.state;
            sampleInpIds.push(inpUp.file.id);
          }
          const outUp = upsertWorkspaceFileContentByName(next, proj.id, `${stem}.out`, sample.output || '', '');
          if ('state' in outUp) next = outUp.state;
        });
        return next;
      });
      if (sampleInpIds.length > 0) {
        setExternalAttachFileIds(prev => ({
          seq: (prev?.seq || 0) + 1,
          fileIds: sampleInpIds,
        }));
      }

      setExternalStdinInject(prev => ({
        seq: (prev?.seq || 0) + 1,
        input: samples[0].input || '',
      }));
      setActiveConsoleTab('runner');
      setIsConsoleCollapsed(false);
      setWorkspaceNotice({ type: 'ok', text: `✓ Đã nạp ${samples.length} test mẫu` });
    },
    [commitWsImmediate]
  );

  // Keep latest route-active flag in ref so Competitive Companion events only mutate state while on /workspace
  const isWorkspaceRouteActiveRef = useRef(isWorkspaceRouteActive);
  isWorkspaceRouteActiveRef.current = isWorkspaceRouteActive;

  // Subscribe to Electron Competitive Companion incoming problems (no-op on web browser)
  useEffect(() => {
    const api = (
      window as unknown as {
        electronAPI?: {
          onCompetitiveCompanionProblem?: (cb: (problem: ExternalWebProblem) => void) => (() => void) | void;
        };
      }
    ).electronAPI;
    if (!api?.onCompetitiveCompanionProblem) return;

    const unsubscribe = api.onCompetitiveCompanionProblem(problem => {
      if (!isWorkspaceRouteActiveRef.current) return;
      if (!problem || problem.source !== 'web') return;
      handleChangeLinkedWebProblem(problem);
      setIsProblemLinkOpen(true);
      if (Array.isArray(problem.samples) && problem.samples.length > 0) {
        handleLoadAllSamples(problem.samples, problem.code || 'sample');
      }
      setWorkspaceNotice({
        type: 'ok',
        text: `✓ Đã nhận đề từ Competitive Companion: ${problem.title}`,
      });
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [handleChangeLinkedWebProblem, handleLoadAllSamples]);

  // Auto-start Electron Competitive Companion listener if user previously enabled it
  useEffect(() => {
    try {
      if (window.localStorage.getItem('ccj_companion_enabled') !== '1') return;
      const api = (
        window as unknown as {
          electronAPI?: {
            startCompetitiveCompanion?: () => Promise<unknown>;
          };
        }
      ).electronAPI;
      api?.startCompetitiveCompanion?.().catch(() => {});
    } catch {
      // Ignore storage or IPC errors when running in browser mode
    }
  }, []);

  const handleBatchDiagnostics = useCallback((diagnostics: any[], rawOutput: string) => {
    const list = Array.isArray(diagnostics) ? (diagnostics as CompilerDiagnostic[]) : [];
    setBuildDiagnostics(list);
    setBuildRawLog(rawOutput || '');
    setBuildStatus(list.length > 0 ? 'CE' : 'OK');
    setActiveDiagIndex(list.length > 0 ? 0 : -1);
  }, []);

  const handleDeleteFile = (fileId: string) => {
    const res = deleteFileInProject(wsRef.current, activeProject.id, fileId);
    if ('error' in res) {
      setWorkspaceNotice({ type: 'err', text: res.error });
      return;
    }
    commitWsImmediate(res.state);
  };

  const handleRenameFileById = useCallback(
    (fileId: string, newName: string): { error?: string } | void => {
      const res = renameFileInProject(wsRef.current, activeProject.id, fileId, newName);
      if ('error' in res) return { error: res.error };
      commitWsImmediate(res.state);
    },
    [activeProject.id, commitWsImmediate]
  );

  const handleDuplicateFile = useCallback(
    (fileId: string) => {
      const res = duplicateFileInProject(wsRef.current, activeProject.id, fileId);
      if ('error' in res) {
        setWorkspaceNotice({ type: 'err', text: res.error });
        return;
      }
      commitWsImmediate(res.state);
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã nhân bản ${getDisplayFilePath(res.createdFile)}`,
      });
    },
    [activeProject.id, commitWsImmediate]
  );

  const handleCreateFolder = useCallback(
    (folderPath: string): { error?: string } | void => {
      const res = createFolderInProject(wsRef.current, activeProject.id, folderPath);
      if ('error' in res) return { error: res.error };
      commitWsImmediate(res.state);
      setWorkspaceNotice({ type: 'ok', text: `Đã tạo thư mục ${res.folder}` });
    },
    [activeProject.id, commitWsImmediate]
  );

  const handleRenameFolder = useCallback(
    (oldFolderPath: string, newFolderPath: string): { error?: string } | void => {
      const res = renameFolderInProject(wsRef.current, activeProject.id, oldFolderPath, newFolderPath);
      if ('error' in res) return { error: res.error };
      commitWsImmediate(res.state);
      setWorkspaceNotice({ type: 'ok', text: `Đã đổi tên thư mục thành ${res.folder}` });
    },
    [activeProject.id, commitWsImmediate]
  );

  const handleDeleteFolder = useCallback(
    (folderPath: string) => {
      const res = deleteFolderInProject(wsRef.current, activeProject.id, folderPath);
      if ('error' in res) {
        setWorkspaceNotice({ type: 'err', text: res.error });
        return;
      }
      commitWsImmediate(res.state);
      setWorkspaceNotice({ type: 'ok', text: `Đã xóa thư mục ${folderPath}` });
    },
    [activeProject.id, commitWsImmediate]
  );

  const handleMoveFileToFolder = useCallback(
    (fileId: string, targetFolder: string): { error?: string } | void => {
      const res = moveFileToFolderInProject(wsRef.current, activeProject.id, fileId, targetFolder);
      if ('error' in res) return { error: res.error };
      commitWsImmediate(res.state);
      const destLabel = targetFolder ? targetFolder : 'thư mục gốc';
      setWorkspaceNotice({
        type: 'ok',
        text: `Đã chuyển ${res.file.name} vào ${destLabel}`,
      });
    },
    [activeProject.id, commitWsImmediate]
  );

  const handleWriteFreopenOutput = useCallback(
    (outputFileName: string, content: string, folder?: string) => {
      const cur = wsRef.current;
      const proj = cur.projects.find((p) => p.id === cur.activeProjectId) || cur.projects[0];
      if (!proj) return;
      const res = upsertWorkspaceFileContentByName(
        cur,
        proj.id,
        outputFileName,
        content,
        folder ?? ''
      );
      if ('error' in res) return;
      wsRef.current = res.state;
      setWsState(res.state);
      const targetPath = `personal/${proj.id}/${res.file.id}/${res.file.name}`;
      syncMonacoModelValue(targetPath, content);
      persistLocalWorkspace(user?.id, res.state);
      scheduleCloudSync(res.state);
      setWorkspaceNotice({
        type: 'ok',
        text: `✓ Đã ghi kết quả vào ${getDisplayFilePath(res.file)}`,
      });
    },
    [user?.id, syncMonacoModelValue, persistLocalWorkspace, scheduleCloudSync]
  );

  // Skin Chrome CSS Variables + Scoped IDE Surface Theme (syncs Console/Input/Output/Build/Stress)
  const skinPreset = IDE_SKIN_PRESET_MAP[ideSettings.skin] || IDE_SKIN_PRESET_MAP.modern;
  const ideSurfaceTheme = getIdeSurfaceThemeKey(ideSettings.skin, ideSettings.colorScheme);
  const isLightSurface =
    ideSurfaceTheme === 'codeblocks-classic' ||
    ideSurfaceTheme === 'devcpp-classic' ||
    ideSurfaceTheme === 'cozy-pastel' ||
    ideSurfaceTheme === 'light';
  const isLightChrome = ideSurfaceTheme === 'auto' ? skinPreset.chrome.isLightChrome : isLightSurface;
  const hasPolarityOverride =
    ideSurfaceTheme !== 'auto' && isLightSurface !== skinPreset.chrome.isLightChrome;
  const shellVars = (
    hasPolarityOverride
      ? {
          '--ide-bg': 'var(--bg-code)',
          '--ide-fg': 'var(--text-main)',
          '--ide-toolbar-bg': 'var(--bg-surface-elevated)',
          '--ide-border': 'var(--border-subtle)',
          '--ide-sidebar-bg': 'var(--bg-surface)',
          '--ide-sidebar-text': 'var(--text-main)',
          '--ide-sidebar-active-bg': 'var(--primary-subtle)',
          '--ide-sidebar-active-text': 'var(--primary)',
          '--ide-accent': 'var(--primary)',
          '--ide-accent-secondary': 'var(--accent-cyan)',
          '--ide-statusbar-bg': 'var(--bg-surface-elevated)',
          '--ide-statusbar-text': 'var(--text-secondary)',
        }
      : {
          '--ide-bg': skinPreset.chrome.editorBg,
          '--ide-fg': skinPreset.chrome.toolbarText,
          '--ide-toolbar-bg': skinPreset.chrome.toolbarBg,
          '--ide-border': skinPreset.chrome.toolbarBorder,
          '--ide-sidebar-bg': skinPreset.chrome.sidebarBg,
          '--ide-sidebar-text': skinPreset.chrome.sidebarText,
          '--ide-sidebar-active-bg': skinPreset.chrome.sidebarActiveBg,
          '--ide-sidebar-active-text': skinPreset.chrome.sidebarActiveText,
          '--ide-accent': skinPreset.chrome.accent,
          '--ide-accent-secondary': skinPreset.chrome.accentSecondary,
          '--ide-statusbar-bg': skinPreset.chrome.statusBarBg,
          '--ide-statusbar-text': skinPreset.chrome.statusBarText,
        }
  ) as React.CSSProperties;

  const openTabs = activeProject.openTabIds
    .map(id => activeProject.files.find(f => f.id === id))
    .filter((f): f is PersonalWorkspaceFile => Boolean(f));

  const isSublime3Col = ideSettings.layout === 'sublime-3col';

  // Active target C++ file & live detected freopen() badge for unified CP Runner
  const activeCppForRunner = useMemo(() => {
    const target =
      (runTargetCppId ? cppFiles.find(f => f.id === runTargetCppId) : undefined) ||
      (inferPersonalFileKind(activeFile.name) === 'cpp' ? activeFile : undefined) ||
      cppFiles[0];
    return target || null;
  }, [runTargetCppId, cppFiles, activeFile]);

  const detectedFreopen = useMemo(
    () => detectFreopenInCode(activeCppForRunner?.content || ''),
    [activeCppForRunner?.content]
  );

  const totalSymbols =
    filteredSymbols.functions.length +
    filteredSymbols.structs.length +
    filteredSymbols.globals.length +
    filteredSymbols.macros.length;

  return (
    <div
      className="ide-studio-shell"
      data-testid="personal-workspace-view"
      data-ide-skin={ideSettings.skin}
      data-ide-theme-surface={ideSurfaceTheme}
      data-ide-light={isLightChrome ? 'true' : 'false'}
      style={{
        ...shellVars,
        flex: 1,
        height: isFullscreen ? '100vh' : '100%',
        minHeight: 0,
        borderRadius: 0,
        border: 'none',
      }}
    >
      {/* Hidden File & Folder Inputs for Project Import */}
      <input
        ref={importInputRef}
        type="file"
        multiple
        accept={`${PERSONAL_WORKSPACE_IMPORT_EXTENSIONS.join(',')},.zip`}
        style={{ display: 'none' }}
        data-testid="workspace-files-input"
        onChange={handleImportFilesChange}
      />
      <input
        ref={folderInputRef}
        type="file"
        {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
        multiple
        style={{ display: 'none' }}
        data-testid="workspace-folder-input"
        onChange={handleImportFolderChange}
      />

      {/* 1. 40px Standalone ChauCao IDE Unified TopBar */}
      <header
        className="ide-unified-topbar"
        data-testid="workspace-unified-topbar"
        data-ide-skin={ideSettings.skin}
        data-ide-light={isLightChrome ? 'true' : 'false'}
      >
        <div className="ide-unified-topbar-left">
          <button
            type="button"
            data-testid="btn-chaucao-ide-back"
            className="ide-peek-pill-btn"
            onClick={() => {
              document.documentElement.removeAttribute('data-ide-fullscreen');
              navigate('/contests');
            }}
            title="Quay lại hệ thống bài tập & kỳ thi ChauCaoJudge"
          >
            <ArrowLeft size={12} />
            <span>Quay lại</span>
          </button>

          <span className="cc-ide-brand" data-testid="chaucao-ide-brand">
            <span className="cc-ide-brand-dot" aria-hidden="true" />
            <span>ChauCao IDE</span>
          </span>

          {!sidebarOpen ? (
            <select
              aria-label="Chọn Project C++ cá nhân"
              data-testid="workspace-project-selector"
              className="ide-unified-skin-select"
              value={activeProject.id}
              onChange={e => {
                commitWsImmediate(prev => selectProject(prev, e.target.value));
                setRunTargetCppId('');
                setIsMarkdownPreview(false);
              }}
              style={{ maxWidth: '175px', fontWeight: 600 }}
            >
              {wsState.projects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : (
            <span
              data-testid="workspace-project-pill"
              title={`Workspace đang mở: ${activeProject.name}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '2px 8px',
                borderRadius: '6px',
                fontSize: '0.72rem',
                fontWeight: 600,
                background: 'var(--bg-surface)',
                border: '1px solid var(--ide-border, var(--border-subtle))',
                color: 'var(--ide-fg, var(--text-main))',
                maxWidth: '170px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeProject.name}
            </span>
          )}

          {(activeProject.linkedWebProblem || activeProject.linkedProblemId) && (
            <button
              type="button"
              data-testid="btn-topbar-problem-toggle"
              className={`ide-peek-pill-btn ${isProblemLinkOpen ? 'active' : ''}`}
              onClick={() => setIsProblemLinkOpen(v => !v)}
              title={
                activeProject.linkedWebProblem
                  ? `Đề Web OJ (${activeProject.linkedWebProblem.platformLabel}): ${activeProject.linkedWebProblem.title}`
                  : `Đề bài đang gắn: ${linkedProblemMeta?.title || activeProject.linkedProblemId}`
              }
              style={{
                height: '24px',
                padding: '0 8px',
                fontSize: '0.7rem',
                fontWeight: 600,
                gap: '5px',
                maxWidth: '165px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {activeProject.linkedWebProblem ? <Globe size={12} /> : <BookOpen size={12} />}
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {activeProject.linkedWebProblem
                  ? activeProject.linkedWebProblem.code || activeProject.linkedWebProblem.platformLabel
                  : linkedProblemMeta?.code || 'Đề bài'}
              </span>
            </button>
          )}

          {workspaceNotice && (
            <span
              role="status"
              style={{
                fontSize: '0.7rem',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '6px',
                background:
                  workspaceNotice.type === 'ok'
                    ? 'rgba(16, 185, 129, 0.16)'
                    : 'rgba(239, 68, 68, 0.18)',
                color: workspaceNotice.type === 'ok' ? '#10b981' : '#f87171',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '240px',
              }}
            >
              {workspaceNotice.text}
            </span>
          )}
        </div>

        {/* CENTER: Clear, High-Visibility Fullscreen / Menu Toggle */}
        <div className="ide-unified-topbar-center">
          <button
            type="button"
            data-testid="btn-workspace-fullscreen"
            aria-pressed={isFullscreen}
            onClick={() => setIsFullscreen(v => !v)}
            className={`ide-peek-pill-btn ${isFullscreen ? '' : 'active'}`}
            style={{
              height: '26px',
              padding: '0 11px',
              fontSize: '0.73rem',
              fontWeight: 600,
              gap: '6px',
              borderColor: isFullscreen
                ? (isLightChrome ? '#0284c7' : 'rgba(56, 189, 248, 0.55)')
                : (isLightChrome ? '#4f46e5' : 'rgba(129, 140, 248, 0.65)'),
              background: isFullscreen
                ? (isLightChrome ? '#e0f2fe' : 'rgba(56, 189, 248, 0.16)')
                : (isLightChrome ? '#eef2ff' : 'rgba(99, 102, 241, 0.22)'),
              color: isFullscreen
                ? (isLightChrome ? '#0369a1' : '#7dd3fc')
                : (isLightChrome ? '#3730a3' : '#c7d2fe'),
            }}
            title={
              isFullscreen
                ? 'Hiện lại thanh mục lục ChauCaoJudge (Thoát toàn màn hình)'
                : 'Mở rộng ChauCao IDE toàn màn hình 100%'
            }
          >
            {isFullscreen ? <PanelLeftOpen size={13} /> : <Maximize2 size={13} />}
            <span>{isFullscreen ? 'Hiện mục lục' : 'Toàn màn hình'}</span>
          </button>
        </div>

        <div className="ide-unified-topbar-right">
          <button
            type="button"
            data-testid="btn-toggle-live-diag"
            aria-pressed={liveDiagnosticsEnabled}
            onClick={toggleLiveDiagnostics}
            className={`ide-peek-pill-btn ${liveDiagnosticsEnabled ? 'active' : ''}`}
            title={
              liveDiagnosticsEnabled
                ? 'Đang bật Live g++ Diagnostics (tự gạch đỏ lỗi biên dịch sau 1.2s ngừng gõ)'
                : 'Live g++ Diagnostics đang tắt — bấm để bật lại'
            }
          >
            <Activity size={12} />
            <span className="ide-compact-hide-label">Live g++</span>
          </button>

          <select
            aria-label="Chọn giao diện IDE Skin"
            data-testid="workspace-skin-selector"
            className="ide-unified-skin-select"
            value={ideSettings.skin}
            onChange={e => handleSelectSkin(e.target.value as IdeSkinId)}
          >
            {IDE_SKIN_PRESETS.map(p => (
              <option key={p.id} value={p.id}>
                {p.shortName}
              </option>
            ))}
          </select>

          <div className="ide-unified-action-cluster">
            <button
              type="button"
              className="ide-chrome-cta-build"
              data-testid="btn-workspace-build"
              disabled={buildStatus === 'BUILDING'}
              onClick={() => void handleBuild()}
              title="Biên dịch kiểm tra lỗi C++ (Ctrl+F9)"
              style={{ height: '26px' }}
            >
              {buildStatus === 'BUILDING' ? (
                <Loader2 size={12} className="animate-spin" />
              ) : (
                <Hammer size={12} />
              )}
              <span>Build</span>
              {buildErrorCount > 0 && <span className="ide-unified-error-dot" />}
            </button>

            <button
              type="button"
              className="ide-chrome-cta-run"
              data-testid="btn-workspace-run"
              disabled={isRunning || buildStatus === 'BUILDING'}
              onClick={() => void handleRun()}
              title="Biên dịch & Chạy thử (F9 hoặc Ctrl+Enter)"
              style={{ height: '26px' }}
            >
              {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
              <span>Run</span>
            </button>
          </div>

          <button
            type="button"
            className="ide-unified-icon-btn"
            data-testid="btn-workspace-export-zip"
            onClick={handleExportProjectZip}
            title={`Xuất toàn bộ project ${activeProject.name} thành tệp .zip`}
          >
            <Download size={13} />
            <span className="ide-compact-hide-label">Xuất .zip</span>
          </button>

          <button
            type="button"
            className="ide-unified-icon-btn"
            data-testid="btn-workspace-open-folder"
            onClick={() => folderInputRef.current?.click()}
            title="Mở cả thư mục (folder) từ máy tính vào project (giữ nguyên cấu trúc cây thư mục)"
          >
            <FolderOpen size={13} />
            <span className="ide-compact-hide-label">Mở folder</span>
          </button>

          <button
            type="button"
            className="ide-unified-icon-btn"
            data-testid="btn-workspace-import-files"
            onClick={() => importInputRef.current?.click()}
            title="Nhập nhiều định dạng tệp (.cpp, .py, .js, .ts, .java, .json, .html, .md, .inp, .out, .zip...)"
          >
            <Upload size={13} />
            <span className="ide-compact-hide-label">Nhập file</span>
          </button>

          <button
            type="button"
            className="ide-unified-icon-btn"
            data-testid="btn-workspace-customizer"
            onClick={() => setIsCustomizerOpen(true)}
            title="Tùy chỉnh Pro IDE Studio"
            aria-label="Tùy chỉnh IDE"
          >
            <Settings2 size={13} />
          </button>

          {isFullscreen && (
            <button
              type="button"
              className="ide-unified-icon-btn"
              data-testid="btn-workspace-vfx"
              onClick={() => openVfxStudioModal()}
              title="Mở VFX & Custom Studio"
              aria-label="Mở VFX Studio"
            >
              <Sparkles size={13} />
            </button>
          )}
        </div>
      </header>

      {(!isConnected || syncStatus === 'offline') && (
        <div style={{ padding: '6px 12px', background: 'var(--ccj-surface-low, var(--bg-surface))', borderBottom: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
          <StatusBanner
            variant="warning"
            title="Mất kết nối máy chủ LAN · Đang lưu bản nháp cục bộ"
            message="Mã nguồn của bạn vẫn được tự động lưu trên máy và sẽ đồng bộ lại khi kết nối LAN ổn định."
          />
        </div>
      )}

      {/* 2. Main IDE Body: 38px Activity Rail + Multi-Project Sidebar + Editor/Dock Workspace */}
      <div className="ide-studio-body">
        {/* 38px Left Activity Rail — 4 strictly unique controls */}
        <nav
          className="ide-activity-rail"
          data-testid="workspace-activity-rail"
          aria-label="Thanh công cụ Workspace C++"
        >
          <div className="ide-activity-rail-top">
            <button
              type="button"
              data-testid="sidebar-tab-projects"
              className={`ide-activity-rail-btn ${sidebarOpen && sidebarTab === 'projects' ? 'active' : ''}`}
              title="Projects & Explorer"
              aria-label="Projects & Explorer"
              onClick={() => {
                if (sidebarOpen && sidebarTab === 'projects') setSidebarOpen(false);
                else {
                  setSidebarTab('projects');
                  setSidebarOpen(true);
                }
              }}
            >
              <Folder size={16} />
            </button>

            <button
              type="button"
              data-testid="sidebar-tab-symbols"
              className={`ide-activity-rail-btn ${sidebarOpen && sidebarTab === 'symbols' ? 'active' : ''}`}
              title="Symbols Browser (Hàm, Struct, Biến C++)"
              aria-label="Symbols Browser"
              onClick={() => {
                if (sidebarOpen && sidebarTab === 'symbols') setSidebarOpen(false);
                else {
                  setSidebarTab('symbols');
                  setSidebarOpen(true);
                }
              }}
            >
              <Braces size={16} />
            </button>

            <button
              type="button"
              data-testid="workspace-rail-quick-open"
              className={`ide-activity-rail-btn ${isQuickOpenOpen ? 'active' : ''}`}
              title="Tìm nhanh tệp / nội dung (Ctrl+P · Ctrl+Shift+F)"
              aria-label="Tìm nhanh tệp hoặc nội dung"
              onClick={() => {
                setQuickOpenMode('files');
                setIsQuickOpenOpen(true);
              }}
            >
              <Search size={16} />
            </button>

            <button
              type="button"
              data-testid="workspace-rail-problem-link"
              className={`ide-activity-rail-btn ${isProblemLinkOpen ? 'active' : ''}`}
              title={
                activeProject.linkedWebProblem
                  ? `Đề Web OJ (${activeProject.linkedWebProblem.platformLabel}): ${activeProject.linkedWebProblem.code || activeProject.linkedWebProblem.title}`
                  : activeProject.linkedProblemId
                    ? 'Đề bài đang gắn · Xem đề & Nộp thẳng lên máy chấm'
                    : 'Gắn Đề Bài (Kho trường / Web OJ) & Nộp Thẳng'
              }
              aria-label="Gắn Đề Bài & Nộp Thẳng"
              onClick={() => setIsProblemLinkOpen(v => !v)}
              style={{ position: 'relative' }}
            >
              <BookOpen size={16} />
              {(activeProject.linkedProblemId || activeProject.linkedWebProblem) && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: '6px',
                    right: '6px',
                    width: '7px',
                    height: '7px',
                    borderRadius: '999px',
                    background: activeProject.linkedWebProblem ? '#38bdf8' : '#10b981',
                    boxShadow: '0 0 0 2px var(--ide-sidebar-bg, var(--bg-surface))',
                  }}
                />
              )}
            </button>
          </div>
        </nav>

        {/* Collapsible & Resizable Explorer / Symbols Sidebar */}
        {sidebarOpen && (
          <>
          <aside
            className="ide-studio-sidebar"
            data-testid="workspace-explorer-sidebar"
            style={{
              width: `${layoutSizes.sidebarWidth}px`,
              minWidth: '160px',
              maxWidth: '420px',
              flexShrink: 0,
            }}
          >
            {sidebarTab === 'projects' ? (
              <ChauCaoExplorerTree
                workspaceName={activeProject.name}
                workspaces={wsState.projects.map(p => ({
                  id: p.id,
                  name: p.name,
                  fileCount: p.files.length,
                }))}
                activeWorkspaceId={activeProject.id}
                onSelectWorkspace={projectId => {
                  commitWsImmediate(prev => selectProject(prev, projectId));
                  setRunTargetCppId('');
                  setIsMarkdownPreview(false);
                }}
                onCreateWorkspace={handleCreateProjectByName}
                onRenameWorkspace={handleRenameProjectByName}
                onDeleteWorkspace={handleDeleteProject}
                files={activeProject.files}
                folders={activeProject.folders || []}
                activeFileId={activeFile.id}
                onSelectFile={fileId => {
                  commitWsImmediate(prev => openFileTabInProject(prev, prev.activeProjectId, fileId));
                  setIsMarkdownPreview(false);
                }}
                onOpenQuickCreateFile={(defaultExt, targetFolder) =>
                  handleInstantCreateBlankFile(defaultExt || '.cpp', targetFolder || '')
                }
                onCreateFolder={handleCreateFolder}
                onRenameFile={handleRenameFileById}
                onDuplicateFile={handleDuplicateFile}
                onDeleteFile={handleDeleteFile}
                onRenameFolder={handleRenameFolder}
                onDeleteFolder={handleDeleteFolder}
                onMoveFileToFolder={handleMoveFileToFolder}
                onCollapseSidebar={() => setSidebarOpen(false)}
              />
            ) : (
              /* Symbols Tab */
              <>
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
                      fontWeight: 600,
                      letterSpacing: '0em',
                      textTransform: 'none',
                      opacity: 0.82,
                    }}
                  >
                    SYMBOLS ({totalSymbols})
                  </span>
                  <button
                    type="button"
                    className="ide-sidebar-icon-btn"
                    title="Thu gọn thanh bên"
                    aria-label="Thu gọn thanh bên"
                    onClick={() => setSidebarOpen(false)}
                  >
                    <PanelLeftClose size={13} />
                  </button>
                </div>
                <div className="ide-sidebar-scroll" data-testid="workspace-symbols-panel">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', fontWeight: 600 }}>
                    <span style={{ opacity: 0.78, width: '38px', flexShrink: 0 }}>View:</span>
                    <select
                      data-testid="symbols-view-select"
                      className="ide-sidebar-input"
                      value={symbolViewScope}
                      onChange={e => setSymbolViewScope(e.target.value as 'current' | 'workspace')}
                    >
                      <option value="current">Tệp hiện tại</option>
                      <option value="workspace">Cả Project</option>
                    </select>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem', fontWeight: 600 }}>
                    <span style={{ opacity: 0.78, width: '38px', flexShrink: 0 }}>Search:</span>
                    <input
                      type="text"
                      data-testid="symbols-search-input"
                      className="ide-sidebar-input"
                      placeholder="Tìm hàm, struct, biến"
                      value={symbolSearch}
                      onChange={e => setSymbolSearch(e.target.value)}
                    />
                  </label>
                </div>

                {totalSymbols === 0 ? (
                  <div style={{ fontSize: '0.7rem', opacity: 0.65, padding: '8px 6px' }}>
                    Chưa có ký hiệu C++ phù hợp.
                  </div>
                ) : (
                  <>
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
                              onClick={() => handleJumpToSymbol(fn.line, fn.fileName)}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                ƒ {fn.name}({fn.params})
                              </span>
                              <span style={{ opacity: 0.55, fontSize: '0.62rem' }}>:{fn.line}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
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
                                style={{ fontWeight: 600 }}
                                onClick={() => handleJumpToSymbol(st.line, st.fileName)}
                              >
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  ◆ {st.name}
                                </span>
                                <span style={{ opacity: 0.55, fontSize: '0.62rem' }}>:{st.line}</span>
                              </button>
                              {st.fields.map((f, fIdx) => (
                                <button
                                  key={`${st.name}:f:${f.name}:${fIdx}`}
                                  type="button"
                                  className="ide-symbol-item ide-symbol-member"
                                  onClick={() => handleJumpToSymbol(f.line, f.fileName || st.fileName)}
                                >
                                  <span>• {f.name}: {f.type}</span>
                                  <span style={{ opacity: 0.5, fontSize: '0.6rem' }}>:{f.line}</span>
                                </button>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {filteredSymbols.globals.length > 0 && (
                      <div>
                        <div className="ide-sidebar-section-title">
                          Globals ({filteredSymbols.globals.length})
                        </div>
                        <div className="ide-sidebar-list">
                          {filteredSymbols.globals.map((g, idx) => (
                            <button
                              key={`${g.fileName || 'cur'}:${g.name}:${g.line}:${idx}`}
                              type="button"
                              className="ide-symbol-item"
                              onClick={() => handleJumpToSymbol(g.line, g.fileName)}
                            >
                              <span>○ {g.name}: {g.type}</span>
                              <span style={{ opacity: 0.55, fontSize: '0.62rem' }}>:{g.line}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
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
                              onClick={() => handleJumpToSymbol(m.line, m.fileName)}
                            >
                              <span># {m.name}</span>
                              <span style={{ opacity: 0.55, fontSize: '0.62rem' }}>:{m.line}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
              </>
            )}
          </aside>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Kéo để thay đổi chiều rộng Explorer"
            data-testid="resize-sash-sidebar"
            className={`cc-resize-sash-v ${activeSash === 'sidebar' ? 'is-dragging' : ''}`}
            onPointerDown={e => startSashDrag('sidebar', e)}
          />
          </>
        )}

        {/* Docked Problem Statement Side Pane — LEFT of the editor, same as contest/exam view (statement left, code right) */}
        {isProblemLinkOpen && (
          <>
            <div
              style={{
                width: `${layoutSizes.problemSideWidth}px`,
                minWidth: '320px',
                maxWidth: '720px',
                flexShrink: 0,
                height: '100%',
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              <WorkspaceProblemLinkDrawer
                renderMode="docked"
                isOpen={true}
                serverUrl={serverUrl || ''}
                linkedProblemId={activeProject.linkedProblemId || null}
                onChangeLinkedProblem={pid => {
                  commitWsImmediate(prev => setProjectLinkedProblem(prev, activeProject.id, pid));
                  if (!pid) setLinkedProblemMeta(null);
                }}
                linkedWebProblem={activeProject?.linkedWebProblem ?? null}
                onChangeLinkedWebProblem={handleChangeLinkedWebProblem}
                onLoadAllSamples={handleLoadAllSamples}
                onProblemLoaded={meta => setLinkedProblemMeta(meta)}
                activeCppFile={
                  activeCppForRunner
                    ? {
                        id: activeCppForRunner.id,
                        name: activeCppForRunner.name,
                        content: activeCppForRunner.content,
                      }
                    : null
                }
                getLatestCppContent={() =>
                  activeCppForRunner ? getLatestFileContent(activeCppForRunner.id) : undefined
                }
                onClose={() => setIsProblemLinkOpen(false)}
                onLoadSampleToStdin={sampleInput => {
                  setExternalStdinInject(prev => ({
                    seq: (prev?.seq || 0) + 1,
                    input: sampleInput,
                  }));
                  setActiveConsoleTab('runner');
                  setIsConsoleCollapsed(false);
                  setWorkspaceNotice({ type: 'ok', text: 'Đã nạp Sample Input vào khung Tests & I/O!' });
                }}
                onCreateSampleTestPair={(name, input, expected) => {
                  handleCreateTestPair(name, input, expected);
                }}
                onNotify={(type, text) => setWorkspaceNotice({ type, text })}
              />
            </div>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Kéo để thay đổi chiều rộng khung Đề bài"
              data-testid="resize-sash-problem-side"
              className={`cc-resize-sash-v ${activeSash === 'problem-side' ? 'is-dragging' : ''}`}
              onPointerDown={e => startSashDrag('problem-side', e)}
            />
          </>
        )}

        {/* Main Workspace: Permanent Monaco Editor + Bottom/Right Dock */}
        <div
          className={`ide-studio-workspace ${isSublime3Col ? 'layout-sublime-3col' : ''}`}
        >
          {/* Editor Column */}
          <div className="ide-studio-editor-wrap">
            {/* Multi-File Tabs Strip */}
            <div
              className="ide-studio-header"
              style={{ minHeight: '34px', padding: '3px 8px', flexWrap: 'nowrap' }}
            >
              <div className="ide-file-tabs" role="tablist" aria-label="Các tệp đang mở">
                {openTabs.map(tab => {
                  const isActiveTab = tab.id === activeFile.id;
                  const tabDisplayPath = getDisplayFilePath(tab);
                  return (
                    <div
                      key={tab.id}
                      role="tab"
                      aria-selected={isActiveTab}
                      title={`${tabDisplayPath} — Kéo để sắp xếp tab hoặc thả sang khung phải để chia đôi`}
                      draggable={true}
                      className={`ide-file-tab ${isActiveTab ? 'active' : ''} ${draggingTabId === tab.id ? 'cc-tab-dragging' : ''}`}
                      onDragStart={e => {
                        const payload = { fileId: tab.id, source: 'group1' as const };
                        draggingFileRef.current = payload;
                        setDraggingTabId(tab.id);
                        e.dataTransfer.effectAllowed = 'copyMove';
                        e.dataTransfer.setData('application/x-chaucao-file', JSON.stringify(payload));
                        e.dataTransfer.setData('text/plain', tab.id);
                      }}
                      onDragEnd={() => {
                        draggingFileRef.current = null;
                        setDraggingTabId(null);
                        setEditorDropZone(null);
                      }}
                      onDragOver={e => {
                        if (!hasChauCaoFileDrag(e.dataTransfer)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                      }}
                      onDrop={e => {
                        const payload = parseDraggedFilePayload(e.dataTransfer);
                        draggingFileRef.current = null;
                        setDraggingTabId(null);
                        setEditorDropZone(null);
                        if (!payload) return;
                        e.preventDefault();
                        e.stopPropagation();
                        if (payload.source === 'group1') {
                          if (payload.fileId !== tab.id) {
                            commitWsImmediate(prev =>
                              reorderOpenTabsInProject(prev, prev.activeProjectId, payload.fileId, tab.id)
                            );
                          }
                        } else {
                          handleDropToGroup1(payload.fileId);
                        }
                      }}
                      onClick={() => {
                        if (editingTabId === tab.id) return;
                        commitWsImmediate(prev => openFileTabInProject(prev, prev.activeProjectId, tab.id));
                        setIsMarkdownPreview(false);
                      }}
                      onDoubleClick={e => {
                        e.stopPropagation();
                        setEditingTabId(tab.id);
                        setEditingTabName(tab.name);
                      }}
                      onMouseDown={e => {
                        if (e.button === 1 && openTabs.length > 1) {
                          e.preventDefault();
                          e.stopPropagation();
                          commitWsImmediate(prev => closeFileTabInProject(prev, prev.activeProjectId, tab.id));
                        }
                      }}
                    >
                      <span
                        className="ide-file-dot"
                        style={{ backgroundColor: getPersonalFileDotColor(tab.name) }}
                      />
                      {editingTabId === tab.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingTabName}
                          onChange={e => setEditingTabName(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          onDoubleClick={e => e.stopPropagation()}
                          onBlur={() => {
                            const trimmed = editingTabName.trim();
                            if (trimmed && trimmed !== tab.name) {
                              const res = handleRenameFileById(tab.id, trimmed);
                              if (res?.error) {
                                setWorkspaceNotice({ type: 'err', text: res.error });
                              }
                            }
                            setEditingTabId(null);
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              (e.currentTarget as HTMLInputElement).blur();
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              setEditingTabId(null);
                            }
                          }}
                          style={{
                            width: `${Math.max(editingTabName.length + 2, 8)}ch`,
                            maxWidth: '160px',
                            height: '20px',
                            padding: '0 4px',
                            fontSize: '0.75rem',
                            fontFamily: 'var(--font-mono)',
                            background: 'var(--ccj-surface-container-highest)',
                            color: 'var(--text-main)',
                            border: '1px solid var(--ccj-primary)',
                            borderRadius: '4px',
                            outline: 'none',
                          }}
                        />
                      ) : (
                        <span title="Nhấp đúp để đổi tên">{tabDisplayPath}</span>
                      )}
                      {openTabs.length > 1 && (
                        <button
                          type="button"
                          className="ide-file-tab-close"
                          aria-label={`Đóng tab ${tabDisplayPath}`}
                          onClick={e => {
                            e.stopPropagation();
                            commitWsImmediate(prev => closeFileTabInProject(prev, prev.activeProjectId, tab.id));
                          }}
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  data-testid="btn-tab-add-file"
                  className="ide-file-tab-add"
                  title="Tạo tệp trống mới (Alt+N)"
                  onClick={() => handleInstantCreateBlankFile('.cpp', '')}
                >
                  <Plus size={13} />
                </button>
              </div>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                {isActiveMarkdown && (
                  <button
                    type="button"
                    data-testid="btn-toggle-markdown-preview"
                    className={`ide-tool-btn ${isMarkdownPreview ? 'active-toggle' : ''}`}
                    onClick={() => setIsMarkdownPreview(v => !v)}
                  >
                    {isMarkdownPreview ? <Pencil size={12} /> : <Eye size={12} />}
                    <span>{isMarkdownPreview ? 'Sửa Markdown' : 'Xem trước KaTeX'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="btn-workspace-split-editor"
                  aria-pressed={isSplitOpen}
                  className={`ide-tool-btn ${isSplitOpen ? 'active-toggle' : ''}`}
                  title="Chia đôi trình soạn thảo 2 tệp song song (Alt+\)"
                  onClick={() => setIsSplitOpen(v => !v)}
                >
                  <Columns2 size={12} />
                  <span className="ide-compact-hide-label">{isSplitOpen ? 'Đóng chia đôi' : 'Chia đôi'}</span>
                </button>
              </div>
            </div>

            {/* VS Code-style 24px Breadcrumb Bar + Quick Open Trigger */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                height: '24px',
                padding: '0 10px',
                fontSize: '0.72rem',
                color: 'var(--text-muted)',
                background: 'var(--ide-bg, var(--ccj-surface-dim))',
                borderBottom: '1px solid var(--ide-border, var(--ccj-outline-variant))',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  minWidth: 0,
                  overflow: 'hidden',
                  whiteSpace: 'nowrap',
                  textOverflow: 'ellipsis',
                  fontFamily: 'var(--font-mono)',
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>{activeProject.name}</span>
                {activeFile.folder && (
                  <>
                    <span>/</span>
                    <span style={{ color: 'var(--text-secondary)' }}>{activeFile.folder}</span>
                  </>
                )}
                <span>/</span>
                <span style={{ color: 'var(--text-main)', fontWeight: 500 }}>{activeFile.name}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setQuickOpenMode('search');
                  setIsQuickOpenOpen(true);
                }}
                title="Mở nhanh tệp (Ctrl+P)"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  height: '18px',
                  padding: '0 6px',
                  borderRadius: '4px',
                  border: '1px solid var(--ccj-outline-variant)',
                  background: 'var(--ccj-surface-container-low)',
                  color: 'var(--text-secondary)',
                  fontSize: '0.67rem',
                  fontFamily: 'var(--font-mono)',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
              >
                <span>Ctrl+P</span>
              </button>
            </div>

            {/* PERMANENT Split-Capable Editor Grid — Primary Monaco NEVER remounts when toggling Split or Resizing! */}
            <div
              ref={editorGridRef}
              className={isSplitOpen ? 'ide-split-editor-grid' : undefined}
              onDragOver={e => {
                if (!hasChauCaoFileDrag(e.dataTransfer)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                const rect = editorGridRef.current?.getBoundingClientRect();
                if (!rect) return;
                const relX = e.clientX - rect.left;
                if (isSplitOpen) {
                  setEditorDropZone(relX >= rect.width * layoutSizes.splitRatio ? 'right' : 'left');
                } else {
                  setEditorDropZone(relX >= rect.width * 0.65 ? 'right' : 'left');
                }
              }}
              onDragLeave={e => {
                const related = e.relatedTarget as Node | null;
                if (related && e.currentTarget.contains(related)) return;
                setEditorDropZone(null);
              }}
              onDrop={e => {
                const payload = parseDraggedFilePayload(e.dataTransfer);
                const rect = editorGridRef.current?.getBoundingClientRect();
                const relX = rect ? e.clientX - rect.left : 0;
                const dropTarget =
                  editorDropZone ||
                  (rect && (isSplitOpen ? relX >= rect.width * layoutSizes.splitRatio : relX >= rect.width * 0.65)
                    ? 'right'
                    : 'left');
                draggingFileRef.current = null;
                setDraggingTabId(null);
                setEditorDropZone(null);
                if (!payload) return;
                e.preventDefault();
                if (dropTarget === 'right') {
                  handleDropToGroup2(payload.fileId);
                } else {
                  handleDropToGroup1(payload.fileId);
                }
              }}
              style={{
                flex: 1,
                minHeight: 0,
                minWidth: 0,
                display: 'flex',
                flexDirection: 'row',
                position: 'relative',
                overflow: 'hidden',
              }}
            >
              {/* Primary Pane (PERMANENT child #0 — ZERO Monaco remount!) */}
              <div
                key="primary-editor-pane"
                className={isSplitOpen ? 'ide-split-editor-pane' : undefined}
                style={{
                  flex: isSplitOpen ? `0 0 calc(${(layoutSizes.splitRatio * 100).toFixed(2)}% - 2.5px)` : '1 1 auto',
                  minHeight: 0,
                  minWidth: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                {isSplitOpen && (
                  <div
                    className="ide-split-editor-pane-header"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      padding: '0 8px',
                      height: '32px',
                      background: 'var(--ide-toolbar-bg, var(--ccj-surface-container-low))',
                      borderBottom: '1px solid var(--ide-border, var(--ccj-outline-variant))',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          background: 'var(--ccj-surface-container)',
                          border: '1px solid var(--ccj-outline-variant)',
                          color: 'var(--text-secondary)',
                          flexShrink: 0,
                        }}
                      >
                        <span
                          className="ide-file-dot"
                          style={{ backgroundColor: getPersonalFileDotColor(activeFile.name) }}
                        />
                        <span>Khung 1</span>
                      </span>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 500,
                          color: 'var(--text-main)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {getDisplayFilePath(activeFile)}
                      </span>
                    </div>
                  </div>
                )}

                {/* ONE Permanent Monaco Host with Dual-Contrast Cursor Surface Attribute */}
                <div
                  ref={editorContainerRef}
                  data-testid="monaco-editor-host"
                  data-editor-surface={isLightEditorTheme ? 'light' : 'dark'}
                  style={{
                    flex: 1,
                    minHeight: 0,
                    position: 'relative',
                    overflow: 'hidden',
                    background: 'var(--ide-bg, var(--bg-code))',
                  }}
                >
                  <div style={{ position: 'absolute', inset: 0 }}>
                    <Editor
                      height="100%"
                      path={`personal/${activeProject.id}/${activeFile.id}/${activeFile.name}`}
                      keepCurrentModel={true}
                      language={getPersonalMonacoLanguage(activeFile.name)}
                      theme={resolvedMonacoTheme}
                      defaultValue={activeFile.content}
                      onMount={handleEditorMount}
                      onChange={handleEditorChange}
                      options={{
                        fontSize: editorFontSize,
                        tabSize: ideSettings.tabSize,
                        insertSpaces: true,
                        autoIndent: 'brackets',
                        formatOnType: false,
                        formatOnPaste: true,
                        wordWrap,
                        minimap: { enabled: showMinimap },
                        automaticLayout: true,
                        cursorWidth: 2,
                        glyphMargin: true,
                        smoothScrolling: true,
                        fontLigatures: true,
                        scrollBeyondLastLine: false,
                        renderLineHighlight: 'all',
                        padding: { top: 8, bottom: 10 },
                        ...getIdeCompletionMonacoOptions(ideSettings.codeCompletion !== false),
                      }}
                    />
                  </div>

                  {/* Zero-Lag Editor Power Mode Overlay */}
                  <EditorPowerModeOverlay
                    editorRef={editorRef}
                    containerRef={editorContainerRef}
                  />

                  {/* Markdown KaTeX Preview Overlay (Zero Monaco Remount!) */}
                  {isActiveMarkdown && isMarkdownPreview && (
                    <div
                      data-testid="workspace-markdown-preview"
                      style={{
                        position: 'absolute',
                        inset: 0,
                        zIndex: 28,
                        overflowY: 'auto',
                        overscrollBehavior: 'contain',
                        padding: '20px 26px',
                        background: 'var(--bg-surface)',
                        color: 'var(--text-main)',
                        lineHeight: 1.7,
                      }}
                    >
                      {activeFile.content.trim() ? (
                        <MathText content={activeFile.content} />
                      ) : (
                        <div style={{ opacity: 0.6, fontSize: '0.85rem' }}>
                          Tệp ghi chú Markdown đang trống — bấm &ldquo;Sửa Markdown&rdquo; để viết công thức LaTeX ($O(N \log N)$) và ghi chú thuật toán.
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Resizable Split Sash between Group 1 & Group 2 */}
              {isSplitOpen && (
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Kéo để chia tỷ lệ khung soạn thảo trái/phải"
                  data-testid="resize-sash-split"
                  className={`cc-resize-sash-v ${activeSash === 'split' ? 'is-dragging' : ''}`}
                  onPointerDown={e => startSashDrag('split', e)}
                />
              )}

              {/* Secondary Split Pane (2nd file side-by-side) */}
              {isSplitOpen && (
                <div
                  key="secondary-editor-pane"
                  className="ide-split-editor-pane"
                  data-testid="workspace-split-secondary-pane"
                  style={{
                    flex: '1 1 0%',
                    minHeight: 0,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    background: 'var(--ide-bg, var(--bg-code))',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    className="ide-split-editor-pane-header"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '6px',
                      padding: '0 8px',
                      height: '32px',
                      background: 'var(--ide-toolbar-bg, var(--bg-surface-elevated))',
                      borderBottom: '1px solid var(--ide-border, var(--border-subtle))',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
                      <span
                        draggable={true}
                        data-testid="split-editor-drag-pill"
                        title={`Kéo ${getDisplayFilePath(secondaryFile)} sang khung trái`}
                        onDragStart={e => {
                          const payload = { fileId: secondaryFile.id, source: 'group2' as const };
                          draggingFileRef.current = payload;
                          e.dataTransfer.effectAllowed = 'copyMove';
                          e.dataTransfer.setData('application/x-chaucao-file', JSON.stringify(payload));
                          e.dataTransfer.setData('text/plain', secondaryFile.id);
                        }}
                        onDragEnd={() => {
                          draggingFileRef.current = null;
                          setEditorDropZone(null);
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '1px 6px',
                          borderRadius: '5px',
                          fontSize: '0.67rem',
                          fontWeight: 600,
                          cursor: 'grab',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--ide-border, var(--border-subtle))',
                          color: 'var(--text-secondary)',
                          flexShrink: 0,
                        }}
                      >
                        <span
                          className="ide-file-dot"
                          style={{ backgroundColor: getPersonalFileDotColor(secondaryFile.name) }}
                        />
                        <span>Khung 2</span>
                      </span>

                      <select
                        aria-label="Chọn tệp cho khung soạn thảo phụ"
                        data-testid="split-editor-file-select"
                        className="ide-sidebar-input"
                        value={secondaryFile.id}
                        onChange={e => {
                          setSecondaryFileId(e.target.value);
                          setIsSecondaryMarkdownPreview(false);
                        }}
                        style={{ maxWidth: '175px', height: '22px', fontSize: '0.71rem', fontWeight: 600 }}
                      >
                        {activeProject.files.map(f => (
                          <option key={f.id} value={f.id}>
                            {getDisplayFilePath(f)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                      {isSecondaryMarkdown && (
                        <button
                          type="button"
                          className={`ide-tool-btn ${isSecondaryMarkdownPreview ? 'active-toggle' : ''}`}
                          style={{ height: '22px', fontSize: '0.67rem', padding: '0 6px' }}
                          onClick={() => setIsSecondaryMarkdownPreview(v => !v)}
                        >
                          {isSecondaryMarkdownPreview ? <Pencil size={11} /> : <Eye size={11} />}
                          <span>{isSecondaryMarkdownPreview ? 'Sửa' : 'Xem KaTeX'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="btn-split-swap-groups"
                        className="ide-sidebar-icon-btn"
                        title="Hoán đổi khung trái ↔ khung phải"
                        aria-label="Hoán đổi khung trái và khung phải"
                        onClick={handleSwapEditorGroups}
                      >
                        <ArrowLeftRight size={12} />
                      </button>
                      <button
                        type="button"
                        className="ide-sidebar-icon-btn"
                        title="Đóng khung chia đôi (Alt+\)"
                        aria-label="Đóng khung chia đôi"
                        onClick={() => setIsSplitOpen(false)}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>

                  <div
                    data-testid="monaco-secondary-editor-host"
                    data-editor-surface={isLightEditorTheme ? 'light' : 'dark'}
                    style={{
                      flex: 1,
                      minHeight: 0,
                      position: 'relative',
                      overflow: 'hidden',
                      background: 'var(--ide-bg, var(--bg-code))',
                    }}
                  >
                    <div style={{ position: 'absolute', inset: 0 }}>
                      <Editor
                        height="100%"
                        path={`personal/${activeProject.id}/${secondaryFile.id}/${secondaryFile.name}`}
                        keepCurrentModel={true}
                        language={getPersonalMonacoLanguage(secondaryFile.name)}
                        theme={resolvedMonacoTheme}
                        defaultValue={secondaryFile.content}
                        onMount={(editor, monacoInstance) => {
                          secondaryEditorRef.current = editor;
                          attachSmartSuggestDismiss(editor);
                          registerIdeMonacoThemes(monacoInstance);
                          monacoInstance.editor.setTheme(resolvedMonacoTheme);
                          requestAnimationFrame(() => editor.layout());
                        }}
                        onChange={handleSecondaryEditorChange}
                        options={{
                          fontSize: editorFontSize,
                          tabSize: ideSettings.tabSize,
                          insertSpaces: true,
                          autoIndent: 'brackets',
                          formatOnType: false,
                          formatOnPaste: true,
                          wordWrap,
                          minimap: { enabled: false },
                          automaticLayout: true,
                          cursorWidth: 2,
                          glyphMargin: true,
                          smoothScrolling: true,
                          fontLigatures: true,
                          scrollBeyondLastLine: false,
                          renderLineHighlight: 'all',
                          padding: { top: 8, bottom: 10 },
                          ...getIdeCompletionMonacoOptions(ideSettings.codeCompletion !== false),
                        }}
                      />
                    </div>

                    {isSecondaryMarkdown && isSecondaryMarkdownPreview && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          zIndex: 28,
                          overflowY: 'auto',
                          overscrollBehavior: 'contain',
                          padding: '18px 22px',
                          background: 'var(--bg-surface)',
                          color: 'var(--text-main)',
                          lineHeight: 1.7,
                        }}
                      >
                        {secondaryFile.content.trim() ? (
                          <MathText content={secondaryFile.content} />
                        ) : (
                          <div style={{ opacity: 0.6, fontSize: '0.82rem' }}>
                            Tệp ghi chú Markdown đang trống.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* VS Code-Style Editor Group Drop Zone Overlays */}
              {editorDropZone === 'right' && (
                <div
                  className="cc-editor-drop-overlay is-right"
                  data-testid="editor-drop-right"
                  onDrop={e => {
                    const payload = parseDraggedFilePayload(e.dataTransfer);
                    draggingFileRef.current = null;
                    setDraggingTabId(null);
                    setEditorDropZone(null);
                    if (!payload) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropToGroup2(payload.fileId);
                  }}
                >
                  <span>Thả để mở song song ở Khung Phải</span>
                </div>
              )}
              {editorDropZone === 'left' && (
                <div
                  className="cc-editor-drop-overlay is-left"
                  data-testid="editor-drop-left"
                  onDrop={e => {
                    const payload = parseDraggedFilePayload(e.dataTransfer);
                    draggingFileRef.current = null;
                    setDraggingTabId(null);
                    setEditorDropZone(null);
                    if (!payload) return;
                    e.preventDefault();
                    e.stopPropagation();
                    handleDropToGroup1(payload.fileId);
                  }}
                >
                  <span>Thả để mở ở Khung Trái</span>
                </div>
              )}
            </div>
          </div>

          {/* Resizable Sash for Console Dock (Horizontal above Bottom Dock / Vertical left of Right Dock) */}
          {!isConsoleCollapsed && !isSublime3Col && (
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Kéo để thay đổi chiều cao khung Console"
              data-testid="resize-sash-dock-h"
              className={`cc-resize-sash-h ${activeSash === 'dock-h' ? 'is-dragging' : ''}`}
              onPointerDown={e => startSashDrag('dock-h', e)}
            />
          )}
          {!isConsoleCollapsed && isSublime3Col && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Kéo để thay đổi chiều rộng khung Console phải"
              data-testid="resize-sash-dock-v"
              className={`cc-resize-sash-v ${activeSash === 'dock-v' ? 'is-dragging' : ''}`}
              onPointerDown={e => startSashDrag('dock-v', e)}
            />
          )}

          {/* Bottom / Sublime 3-Col Right Dock — 5 Clean Unified Tabs: Tests & I/O | Mô phỏng | Đo Big-O | Build | Sinh Test */}
          <div
            className={`ide-studio-console-dock ${isConsoleCollapsed ? 'is-collapsed' : ''}`}
            data-testid="workspace-console-dock"
            style={
              isSublime3Col
                ? isConsoleCollapsed
                  ? undefined
                  : {
                      width: `${layoutSizes.dockWidth}px`,
                      minWidth: '260px',
                      maxWidth: '640px',
                    }
                : {
                    height: isConsoleCollapsed
                      ? '34px'
                      : `${
                          layoutSizes.dockHeightUserSet
                            ? layoutSizes.dockHeight
                            : activeConsoleTab === 'simulate' || activeConsoleTab === 'complexity'
                              ? 320
                              : activeConsoleTab === 'runner'
                                ? 296
                                : layoutSizes.dockHeight
                        }px`,
                    borderTop: isConsoleCollapsed
                      ? '1px solid var(--ide-border, var(--border-medium))'
                      : 'none',
                  }
            }
          >
            {/* Dock Header Bar */}
            <div
              style={{
                height: '34px',
                minHeight: '34px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                padding: '0 10px',
                background: 'var(--ide-toolbar-bg, var(--bg-surface-elevated))',
                borderBottom: isConsoleCollapsed
                  ? 'none'
                  : '1px solid var(--ide-border, var(--border-subtle))',
                flexShrink: 0,
              }}
            >
              {isSublime3Col && isConsoleCollapsed ? (
                <button
                  type="button"
                  className="ide-tool-btn"
                  title="Mở bảng Tests & I/O"
                  onClick={() => setIsConsoleCollapsed(false)}
                  style={{ width: '24px', padding: 0, justifyContent: 'center' }}
                >
                  <Terminal size={13} />
                </button>
              ) : (
                <>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      flex: 1,
                      minWidth: 0,
                      overflowX: 'auto',
                      scrollbarWidth: 'none',
                    }}
                  >
                    <button
                      type="button"
                      data-testid="workspace-tab-runner"
                      title="Tests & I/O — Chạy nhiều test cùng lúc, sửa trực tiếp .inp/.out & Debug (cerr)"
                      className={`ide-tool-btn ${activeConsoleTab === 'runner' ? 'active-toggle' : ''}`}
                      style={{
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        ...(isSublime3Col ? { padding: '0 6px' } : {}),
                      }}
                      onClick={() => {
                        setActiveConsoleTab('runner');
                        setIsConsoleCollapsed(false);
                      }}
                    >
                      <ListChecks size={12} /> {isSublime3Col ? 'Tests' : 'Tests & I/O'}
                    </button>

                    <button
                      type="button"
                      data-testid="workspace-tab-simulate"
                      title="Mô phỏng từng bước (Step Simulator — trực quan biến, mảng 1D/2D & call stack)"
                      className={`ide-tool-btn ${activeConsoleTab === 'simulate' ? 'active-toggle' : ''}`}
                      style={{
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        ...(isSublime3Col ? { padding: '0 6px' } : {}),
                      }}
                      onClick={() => {
                        setActiveConsoleTab('simulate');
                        setIsConsoleCollapsed(false);
                      }}
                    >
                      <SkipForward size={12} /> {isSublime3Col ? 'Step' : 'Mô phỏng'}
                    </button>

                    <button
                      type="button"
                      data-testid="workspace-tab-complexity"
                      title="Đo Big-O — Phân tích độ phức tạp, biểu đồ mở rộng N & dự đoán Subtask HSG"
                      className={`ide-tool-btn ${activeConsoleTab === 'complexity' ? 'active-toggle' : ''}`}
                      style={{
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        ...(isSublime3Col ? { padding: '0 6px' } : {}),
                      }}
                      onClick={() => {
                        setActiveConsoleTab('complexity');
                        setIsConsoleCollapsed(false);
                      }}
                    >
                      <Gauge size={12} /> {isSublime3Col ? 'Big-O' : 'Đo Big-O'}
                    </button>

                    <button
                      type="button"
                      data-testid="workspace-tab-build"
                      title="Build messages (Log biên dịch g++)"
                      className={`ide-tool-btn ${activeConsoleTab === 'build' ? 'active-toggle' : ''}`}
                      style={{
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        ...(isSublime3Col ? { padding: '0 6px' } : {}),
                      }}
                      onClick={() => {
                        setActiveConsoleTab('build');
                        setIsConsoleCollapsed(false);
                      }}
                    >
                      <Hammer size={12} /> Build
                      {buildErrorCount > 0 && (
                        <span
                          style={{
                            padding: '0 5px',
                            borderRadius: '999px',
                            background: '#ef4444',
                            color: '#fff',
                            fontSize: '0.62rem',
                            fontWeight: 600,
                          }}
                        >
                          {buildErrorCount}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="workspace-tab-stress"
                      title="Sinh Test (Tự Viết)"
                      className={`ide-tool-btn ${activeConsoleTab === 'stress' ? 'active-toggle' : ''}`}
                      style={{
                        flexShrink: 0,
                        whiteSpace: 'nowrap',
                        ...(isSublime3Col ? { padding: '0 6px' } : {}),
                      }}
                      onClick={() => {
                        setActiveConsoleTab('stress');
                        setIsConsoleCollapsed(false);
                      }}
                    >
                      <FlaskConical size={12} /> {isSublime3Col ? 'Stress' : 'Sinh Test'}
                    </button>
                  </div>

                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                    <button
                      type="button"
                      data-testid="btn-toggle-dock-side"
                      className="ide-tool-btn"
                      style={{ flexShrink: 0 }}
                      title={
                        isSublime3Col
                          ? 'Chuyển bảng điều khiển xuống dưới (Bottom Dock)'
                          : 'Chuyển bảng điều khiển sang phải (Right Dock)'
                      }
                      aria-label={
                        isSublime3Col ? 'Chuyển Dock xuống dưới' : 'Chuyển Dock sang phải'
                      }
                      onClick={() =>
                        updateIdeSettings({
                          ...ideSettings,
                          layout: isSublime3Col ? 'split-bottom' : 'sublime-3col',
                        })
                      }
                    >
                      {isSublime3Col ? <PanelBottom size={13} /> : <PanelRight size={13} />}
                    </button>

                    <button
                      type="button"
                      className="ide-tool-btn"
                      style={{ flexShrink: 0 }}
                      title={isConsoleCollapsed ? 'Mở rộng Console (Ctrl+`)' : 'Thu gọn Console (Ctrl+`)'}
                      onClick={() => setIsConsoleCollapsed(c => !c)}
                    >
                      {isConsoleCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Dock Body */}
            {!isConsoleCollapsed && (
              <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {/* TAB 1: Unified Tests & I/O Runner (CP Editor Multi-Test Cards + cerr Debug + freopen) */}
                {activeConsoleTab === 'runner' && (
                  <ChauCaoTestRunnerPanel
                    serverUrl={serverUrl || ''}
                    projectId={activeProject.id}
                    projectFiles={activeProject.files}
                    cppFiles={cppFiles}
                    activeFile={activeFile}
                    runTargetCppId={runTargetCppId}
                    onChangeRunTargetCppId={setRunTargetCppId}
                    extraHeaders={getProjectExtraHeaders()}
                    detectedFreopen={detectedFreopen}
                    runAllTriggerRef={runAllTriggerRef}
                    onEditWorkspaceFile={handleEditWorkspaceInputFile}
                    onCreateTestFilePair={handleCreateTestPair}
                    onOpenFileById={fileId => {
                      commitWsImmediate(prev => openFileTabInProject(prev, prev.activeProjectId, fileId));
                      setIsMarkdownPreview(false);
                    }}
                    onSaveOutputToFile={handleSaveOutputToProject}
                    onWriteFreopenOutput={handleWriteFreopenOutput}
                    onDiagnostics={handleBatchDiagnostics}
                    onRunStatusChange={setIsRunning}
                    externalStdinInject={externalStdinInject}
                    externalAttachFileIds={externalAttachFileIds}
                    getLatestFileContent={getLatestFileContent}
                    onBeforeRun={flushWorkspaceState}
                  />
                )}

                {/* TAB 2: Zero-GDB C++17 Step-by-Step Simulator */}
                {activeConsoleTab === 'simulate' && (
                  <ChauCaoSimulatorPanel
                    serverUrl={serverUrl || ''}
                    activeCppFile={
                      activeCppForRunner
                        ? {
                            id: activeCppForRunner.id,
                            name: activeCppForRunner.name,
                            content: activeCppForRunner.content,
                          }
                        : null
                    }
                    extraHeaders={getProjectExtraHeaders()}
                    defaultInput={defaultSimInput}
                    onActiveStepChange={handleSimActiveStepChange}
                    onDiagnostics={handleBatchDiagnostics}
                    onRunningChange={setIsRunning}
                    stepNavRef={simStepNavRef}
                  />
                )}

                {/* TAB 3: Hybrid Static & Empirical Big-O Complexity Profiler */}
                {activeConsoleTab === 'complexity' && (
                  <ChauCaoComplexityPanel
                    serverUrl={serverUrl || ''}
                    activeCppFile={
                      activeCppForRunner
                        ? {
                            id: activeCppForRunner.id,
                            name: activeCppForRunner.name,
                            content: activeCppForRunner.content,
                          }
                        : null
                    }
                    cppFiles={cppFiles}
                    extraHeaders={getProjectExtraHeaders()}
                    defaultTimeLimitMs={
                      activeProject?.linkedWebProblem?.timeLimit || linkedProblemMeta?.timeLimit || 1000
                    }
                    onJumpToLine={handleComplexityJumpToLine}
                    onDiagnostics={handleBatchDiagnostics}
                  />
                )}

                {/* TAB 4: Build Messages */}
                {activeConsoleTab === 'build' && (
                  <BuildMessagesPanel
                    diagnostics={buildDiagnostics}
                    status={buildStatus}
                    compileTimeMs={buildCompileTimeMs}
                    rawLog={buildRawLog}
                    activeIndex={activeDiagIndex}
                    onJumpToDiagnostic={handleJumpToDiagnostic}
                    onPrevError={() => handleStepDiagnostic(-1)}
                    onNextError={() => handleStepDiagnostic(1)}
                    onClear={() => {
                      setBuildDiagnostics([]);
                      setBuildRawLog('');
                      setBuildStatus('IDLE');
                      setActiveDiagIndex(-1);
                    }}
                  />
                )}

                {/* TAB 3: Sinh Test (Tự Viết — ZERO Pre-filled Templates) */}
                {activeConsoleTab === 'stress' && (
                  <div
                    style={{
                      flex: 1,
                      minHeight: 0,
                      overflowY: 'auto',
                      overscrollBehavior: 'contain',
                      padding: '10px 12px',
                      background: 'var(--bg-surface)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)' }}>
                        Đối Chứng &amp; Sinh Test (100% Tự Viết — không điền sẵn code mẫu)
                      </div>
                      <button
                        type="button"
                        className="ide-tool-btn"
                        onClick={() => setIsStressGuideOpen(true)}
                      >
                        <BookOpen size={12} /> Cẩm nang Sinh Test
                      </button>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '8px' }}>
                      {(
                        [
                          { role: 'solution', label: '1. Lời giải chính (.cpp)', val: stressSolId, set: setStressSolId },
                          { role: 'brute', label: '2. Code trâu (.cpp)', val: stressBruteId, set: setStressBruteId },
                          { role: 'gen', label: '3. File sinh test (.cpp)', val: stressGenId, set: setStressGenId },
                        ] as const
                      ).map(slot => (
                        <div
                          key={slot.role}
                          style={{
                            padding: '8px',
                            borderRadius: '8px',
                            background: 'var(--bg-surface-elevated)',
                            border: '1px solid var(--border-subtle)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '5px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                            <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                              {slot.label}
                            </span>
                            <button
                              type="button"
                              className="ide-tool-btn"
                              style={{ height: '20px', fontSize: '0.65rem', padding: '0 6px' }}
                              onClick={() => handleCreateBlankStressCpp(slot.role)}
                            >
                              + .cpp trắng
                            </button>
                          </div>
                          <select
                            className="ide-sidebar-input"
                            value={slot.val}
                            onChange={e => slot.set(e.target.value)}
                          >
                            <option value="">-- Chọn tệp trong Project --</option>
                            {cppFiles.map(f => (
                              <option key={f.id} value={f.id}>
                                {getDisplayFilePath(f)}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', fontWeight: 600 }}>
                        Seed:
                        <input
                          type="number"
                          className="ide-sidebar-input"
                          style={{ width: '68px' }}
                          value={genSeed}
                          onChange={e => setGenSeed(Number(e.target.value))}
                        />
                      </label>

                      <button
                        type="button"
                        className="ide-tool-btn"
                        disabled={isPreviewingGen}
                        onClick={() => void handlePreviewGenerator()}
                      >
                        {isPreviewingGen ? <Loader2 size={12} className="animate-spin" /> : ''} Sinh thử 1 Input
                      </button>

                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', fontWeight: 600 }}>
                        Số test:
                        <input
                          type="number"
                          min={1}
                          max={STRESS_MAX_TESTS}
                          className="ide-sidebar-input"
                          style={{ width: '64px' }}
                          value={stressNumTests}
                          onChange={e => setStressNumTests(Number(e.target.value))}
                        />
                      </label>

                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.71rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={stressStopOnFirst}
                          onChange={e => setStressStopOnFirst(e.target.checked)}
                        />
                        Dừng ngay khi sai
                      </label>

                      <button
                        type="button"
                        className="ide-chrome-cta-submit"
                        disabled={isRunningStress}
                        onClick={() => void handleRunStressTest()}
                        style={{ height: '26px' }}
                      >
                        {isRunningStress ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
                        <span>Chạy Đối Chứng</span>
                      </button>
                    </div>

                    {stressError && (
                      <div style={{ fontSize: '0.73rem', color: '#f87171', fontWeight: 600 }}>
                        {stressError}
                      </div>
                    )}

                    {stressResult && (
                      <div
                        style={{
                          padding: '9px 11px',
                          borderRadius: '8px',
                          border: `1px solid ${stressResult.status === 'PASS' ? 'rgba(16,185,129,0.4)' : 'rgba(239,68,68,0.4)'}`,
                          background:
                            stressResult.status === 'PASS'
                              ? 'rgba(16,185,129,0.1)'
                              : 'rgba(239,68,68,0.1)',
                          fontSize: '0.75rem',
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>
                          {stressResult.status === 'PASS'
                            ? `PASS ${stressResult.passedTests ?? stressNumTests}/${stressResult.totalTests ?? stressNumTests} test!`
                            : `${stressResult.status} tại test #${stressResult.failedTestIndex ?? '?'}: ${stressResult.error || stressResult.stderr || 'Kết quả khác nhau'}`}
                        </div>
                        {stressResult.counterexampleInput && (
                          <button
                            type="button"
                            className="ide-tool-btn"
                            style={{ marginTop: '6px' }}
                            onClick={() => {
                              setExternalStdinInject(prev => ({
                                seq: (prev?.seq || 0) + 1,
                                input: stressResult.counterexampleInput || '',
                              }));
                              setActiveConsoleTab('runner');
                              setIsConsoleCollapsed(false);
                            }}
                          >
                            Nạp test sai vào khung Tests &amp; I/O
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* 3. 24px IDE Status Bar */}
      {ideSettings.showStatusBar && (
        <footer
          className="ide-studio-statusbar"
          data-testid="workspace-status-bar"
          style={{
            height: '24px',
            minHeight: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 10px',
            fontSize: '0.68rem',
            fontFamily: 'var(--font-mono)',
            background: 'var(--ide-statusbar-bg, var(--bg-surface-elevated))',
            color: 'var(--ide-statusbar-text, var(--text-secondary))',
            borderTop: '1px solid var(--ide-border, var(--border-subtle))',
            flexShrink: 0,
            gap: '10px',
            overflow: 'hidden',
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, overflow: 'hidden' }}>
            <span style={{ color: '#10b981', fontWeight: 600 }}>{saveBadgeText}</span>
            <span
              data-testid="workspace-cloud-sync-badge"
              data-local-quota-full={localCacheQuotaFull ? 'true' : 'false'}
              title={
                localCacheQuotaFull
                  ? 'Bộ nhớ đệm trình duyệt đã đạt giới hạn — dữ liệu đang được lưu trực tiếp trên ổ đĩa máy chủ LAN.'
                  : undefined
              }
              style={{
                fontWeight: 600,
                color:
                  syncStatus === 'synced'
                    ? '#38bdf8'
                    : syncStatus === 'syncing'
                      ? '#f59e0b'
                      : localCacheQuotaFull
                        ? '#f59e0b'
                        : 'var(--ide-statusbar-text, var(--text-secondary))',
                opacity: syncStatus === 'idle' && !localCacheQuotaFull ? 0.78 : 1,
              }}
            >
              {localCacheQuotaFull
                ? syncStatus === 'synced'
                  ? 'Đã lưu ổ máy chủ LAN (bộ nhớ đệm trình duyệt đầy)'
                  : syncStatus === 'syncing'
                    ? 'Đang lưu ổ máy chủ LAN...'
                    : '⚠️ Bộ nhớ đệm trình duyệt đầy · Chờ đồng bộ LAN'
                : syncStatus === 'synced'
                  ? 'Đã đồng bộ LAN'
                  : syncStatus === 'syncing'
                    ? 'Đang đồng bộ...'
                    : 'Cục bộ'}
            </span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activeProject.name} / {getDisplayFilePath(activeFile)}
            </span>
          </div>
          <div className="tabular-nums" style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
            <span>
              Ln {cursorPos.line}, Col {cursorPos.col}
            </span>
            <span>Spaces: {ideSettings.tabSize}</span>
            <button
              type="button"
              data-testid="workspace-statusbar-toggle-code-completion"
              onClick={() =>
                updateIdeSettings({
                  ...ideSettings,
                  codeCompletion: ideSettings.codeCompletion === false,
                })
              }
              title={
                ideSettings.codeCompletion !== false
                  ? 'Đang bật gợi ý code (Code Completion) — Nhấn để tắt'
                  : 'Đang tắt gợi ý code (Code Completion) — Nhấn để bật'
              }
              style={{
                background: 'transparent',
                border: 'none',
                padding: '0 4px',
                margin: 0,
                color: 'inherit',
                font: 'inherit',
                fontWeight: 600,
                cursor: 'pointer',
                opacity: ideSettings.codeCompletion !== false ? 0.95 : 0.65,
                textDecoration: ideSettings.codeCompletion !== false ? 'none' : 'line-through',
              }}
            >
              Gợi ý: {ideSettings.codeCompletion !== false ? 'Bật' : 'Tắt'}
            </button>
            <span>C++17 (g++ -O2)</span>
            <span className="ide-compact-hide-label" style={{ opacity: 0.78 }}>
              Ctrl+P Tìm · Ctrl+F9 Build · F9 Run · Alt+\ Chia đôi
            </span>
          </div>
        </footer>
      )}

      {/* Pro IDE Studio Customizer Modal */}
      <IdeCustomizerModal
        isOpen={isCustomizerOpen}
        onClose={() => setIsCustomizerOpen(false)}
        settings={ideSettings}
        onChange={updateIdeSettings}
        onSelectSkin={handleSelectSkin}
        onResetDefaults={() => updateIdeSettings({ ...DEFAULT_IDE_STUDIO_SETTINGS, showSidebar: true })}
        editorFontSize={editorFontSize}
        onChangeFontSize={delta => {
          setEditorFontSize(prev => {
            const next = Math.max(11, Math.min(26, prev + delta));
            try {
              window.localStorage.setItem('ccj_editor_font_size', String(next));
            } catch {
              // ignore
            }
            return next;
          });
        }}
        wordWrap={wordWrap}
        onToggleWordWrap={() => setWordWrap(w => (w === 'on' ? 'off' : 'on'))}
        showMinimap={showMinimap}
        onToggleMinimap={() => setShowMinimap(m => !m)}
      />

      {/* Concept-Only Stress Test Guide Drawer */}
      <StressTestGuideDrawer
        isOpen={isStressGuideOpen}
        onClose={() => setIsStressGuideOpen(false)}
        problemCode={activeProject.name}
      />

      {/* Quick Create Blank File Modal (Extension Chips + Live Preview, ZERO templates) */}
      <QuickCreateFileModal
        isOpen={isQuickCreateFileOpen}
        onClose={() => {
          setIsQuickCreateFileOpen(false);
          setPendingStressRole(null);
          setQuickCreateTargetFolder('');
        }}
        existingFileNames={activeProject.files
          .filter(f => (f.folder || '').toLowerCase() === quickCreateTargetFolder.toLowerCase())
          .map(f => f.name)}
        allowedExtensions={PERSONAL_WORKSPACE_EXTENSIONS}
        defaultExtension={quickCreateDefaultExt}
        projectLabel={
          quickCreateTargetFolder
            ? `${activeProject.name}/${quickCreateTargetFolder}`
            : activeProject.name
        }
        onCreateFile={handleQuickCreateFile}
      />

      {/* Quick Open (Ctrl+P) & Project Text Search (Ctrl+Shift+F) */}
      <QuickOpenModal
        isOpen={isQuickOpenOpen}
        initialMode={quickOpenMode}
        files={allQuickOpenFiles}
        activeFileId={activeFile.id}
        onClose={() => setIsQuickOpenOpen(false)}
        onSelectFile={handleQuickOpenSelect}
      />
    </div>
  );
};

export default WorkspaceView;
