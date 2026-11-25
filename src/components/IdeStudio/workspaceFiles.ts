export type WorkspaceFileKind = 'source' | 'header' | 'input' | 'output' | 'text';

export interface WorkspaceFile {
  id: string;
  name: string;
  kind: WorkspaceFileKind;
  content: string;
  isMainSubmission?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ProblemWorkspaceState {
  files: WorkspaceFile[];
  activeFileId: string;
  openTabIds: string[];
  mainSubmissionFileId: string;
}

export const ALLOWED_WORKSPACE_EXTENSIONS = ['.cpp', '.h', '.hpp', '.inp', '.out', '.txt'] as const;

const SAFE_BASENAME_RE = /^[A-Za-z0-9._-]{1,64}$/;

function isCppFileName(name: string): boolean {
  return name.trim().toLowerCase().endsWith('.cpp');
}

function normalizeMainFileName(rawName: string): string {
  const cleaned = (rawName || '')
    .trim()
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .replace(/^\.+/, '');
  if (!cleaned) return 'main.cpp';
  if (cleaned.toLowerCase().endsWith('.cpp')) return cleaned.slice(0, 64);
  const base = cleaned.replace(/\.[^.]+$/, '').slice(0, 58) || 'main';
  return `${base}.cpp`;
}

function generateFileId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `wf_${Date.now().toString(36)}_${rand}`;
}

export function inferWorkspaceFileKind(name: string): WorkspaceFileKind {
  const lower = (name || '').trim().toLowerCase();
  if (lower.endsWith('.cpp')) return 'source';
  if (lower.endsWith('.h') || lower.endsWith('.hpp')) return 'header';
  if (lower.endsWith('.inp')) return 'input';
  if (lower.endsWith('.out')) return 'output';
  return 'text';
}

export function getMonacoLanguageForFile(name: string): 'cpp' | 'plaintext' {
  const kind = inferWorkspaceFileKind(name);
  return kind === 'source' || kind === 'header' ? 'cpp' : 'plaintext';
}

export function validateWorkspaceFileName(
  rawName: string,
  existingFiles: WorkspaceFile[],
  excludeId?: string
): { ok: boolean; name?: string; error?: string } {
  const trimmed = (rawName || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Tên tệp không được để trống.' };
  }
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes(':')) {
    return { ok: false, error: 'Tên tệp không được chứa đường dẫn hoặc ký tự đặc biệt (/, \\, :, ..).' };
  }
  if (!SAFE_BASENAME_RE.test(trimmed)) {
    return {
      ok: false,
      error: 'Tên tệp chỉ gồm chữ cái không dấu, số, dấu gạch ngang (-), gạch dưới (_) hoặc dấu chấm (tối đa 64 ký tự).',
    };
  }
  const lower = trimmed.toLowerCase();
  const hasAllowedExt = ALLOWED_WORKSPACE_EXTENSIONS.some(ext => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return {
      ok: false,
      error: `Đuôi tệp phải thuộc danh sách cho phép: ${ALLOWED_WORKSPACE_EXTENSIONS.join(', ')}`,
    };
  }
  const baseWithoutExt = trimmed.slice(0, trimmed.lastIndexOf('.'));
  if (!baseWithoutExt || /^\.+$/.test(baseWithoutExt)) {
    return { ok: false, error: 'Tên tệp trước phần mở rộng không hợp lệ.' };
  }
  const duplicate = existingFiles.some(
    f => f.id !== excludeId && f.name.trim().toLowerCase() === lower
  );
  if (duplicate) {
    return { ok: false, error: `Tệp "${trimmed}" đã tồn tại trong Workspace.` };
  }
  return { ok: true, name: trimmed };
}

export function getWorkspaceStorageKey(userId: string | undefined, problemId: string): string {
  const safeUser = (userId || 'guest').replace(/[^A-Za-z0-9_-]/g, '_');
  const safeProblem = (problemId || 'default').replace(/[^A-Za-z0-9_-]/g, '_');
  return `schooljudge_ide_workspace_v1_${safeUser}_${safeProblem}`;
}

export function createInitialWorkspace(
  mainFileName: string,
  initialSolutionCode: string
): ProblemWorkspaceState {
  const now = Date.now();
  const safeName = normalizeMainFileName(mainFileName);
  const mainId = 'wf_main';
  const mainFile: WorkspaceFile = {
    id: mainId,
    name: safeName,
    kind: 'source',
    content: typeof initialSolutionCode === 'string' ? initialSolutionCode : '',
    isMainSubmission: true,
    createdAt: now,
    updatedAt: now,
  };
  return {
    files: [mainFile],
    activeFileId: mainId,
    openTabIds: [mainId],
    mainSubmissionFileId: mainId,
  };
}

function sanitizeWorkspaceState(
  raw: unknown,
  mainFileName: string,
  fallbackSolutionCode: string
): ProblemWorkspaceState {
  if (!raw || typeof raw !== 'object') {
    return createInitialWorkspace(mainFileName, fallbackSolutionCode);
  }
  const obj = raw as Record<string, unknown>;
  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  const now = Date.now();
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const validFiles: WorkspaceFile[] = [];

  for (const item of rawFiles) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const rawName = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!rawName || !SAFE_BASENAME_RE.test(rawName)) continue;
    const lower = rawName.toLowerCase();
    if (!ALLOWED_WORKSPACE_EXTENSIONS.some(ext => lower.endsWith(ext))) continue;
    if (seenNames.has(lower)) continue;

    let id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : generateFileId();
    while (seenIds.has(id)) {
      id = generateFileId();
    }
    seenIds.add(id);
    seenNames.add(lower);

    validFiles.push({
      id,
      name: rawName,
      kind: inferWorkspaceFileKind(rawName),
      content: typeof rec.content === 'string' ? rec.content : '',
      isMainSubmission: false,
      createdAt: typeof rec.createdAt === 'number' && Number.isFinite(rec.createdAt) ? rec.createdAt : now,
      updatedAt: typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : now,
    });
  }

  // Guarantee at least one valid .cpp file exists
  let cppFiles = validFiles.filter(f => isCppFileName(f.name));
  if (cppFiles.length === 0) {
    const fallbackState = createInitialWorkspace(mainFileName, fallbackSolutionCode);
    if (validFiles.length === 0) return fallbackState;
    validFiles.unshift(fallbackState.files[0]);
    cppFiles = [fallbackState.files[0]];
  }

  // Guarantee mainSubmissionFileId points to a valid .cpp file
  const rawMainId = typeof obj.mainSubmissionFileId === 'string' ? obj.mainSubmissionFileId : '';
  const mainFile = cppFiles.find(f => f.id === rawMainId) || cppFiles[0];
  const mainSubmissionFileId = mainFile.id;

  const filesWithMainFlag = validFiles.map(f => ({
    ...f,
    isMainSubmission: f.id === mainSubmissionFileId,
  }));

  const validIdSet = new Set(filesWithMainFlag.map(f => f.id));
  const rawActiveId = typeof obj.activeFileId === 'string' ? obj.activeFileId : '';
  const activeFileId = validIdSet.has(rawActiveId) ? rawActiveId : mainSubmissionFileId;

  const rawTabs = Array.isArray(obj.openTabIds) ? obj.openTabIds : [];
  const openTabIds: string[] = [];
  const tabSeen = new Set<string>();
  for (const tid of rawTabs) {
    if (typeof tid === 'string' && validIdSet.has(tid) && !tabSeen.has(tid)) {
      tabSeen.add(tid);
      openTabIds.push(tid);
    }
  }
  if (!tabSeen.has(activeFileId)) {
    openTabIds.push(activeFileId);
  }
  if (openTabIds.length === 0) {
    openTabIds.push(mainSubmissionFileId);
  }

  return {
    files: filesWithMainFlag,
    activeFileId,
    openTabIds,
    mainSubmissionFileId,
  };
}

export function loadProblemWorkspace(
  userId: string | undefined,
  problemId: string,
  mainFileName: string,
  fallbackSolutionCode: string
): ProblemWorkspaceState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createInitialWorkspace(mainFileName, fallbackSolutionCode);
    }
    const key = getWorkspaceStorageKey(userId, problemId);
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return createInitialWorkspace(mainFileName, fallbackSolutionCode);
    }
    return sanitizeWorkspaceState(JSON.parse(raw), mainFileName, fallbackSolutionCode);
  } catch {
    return createInitialWorkspace(mainFileName, fallbackSolutionCode);
  }
}

export function saveProblemWorkspace(
  userId: string | undefined,
  problemId: string,
  state: ProblemWorkspaceState
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = getWorkspaceStorageKey(userId, problemId);
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota or restricted-mode errors
  }
}

export function addBlankWorkspaceFile(
  state: ProblemWorkspaceState,
  fileName: string
): { state: ProblemWorkspaceState; createdFile: WorkspaceFile } | { error: string } {
  const check = validateWorkspaceFileName(fileName, state.files);
  if (!check.ok || !check.name) {
    return { error: check.error || 'Tên tệp không hợp lệ.' };
  }
  const now = Date.now();
  const createdFile: WorkspaceFile = {
    id: generateFileId(),
    name: check.name,
    kind: inferWorkspaceFileKind(check.name),
    content: '',
    isMainSubmission: false,
    createdAt: now,
    updatedAt: now,
  };
  const nextTabs = state.openTabIds.includes(createdFile.id)
    ? state.openTabIds
    : [...state.openTabIds, createdFile.id];

  return {
    createdFile,
    state: {
      ...state,
      files: [...state.files, createdFile],
      activeFileId: createdFile.id,
      openTabIds: nextTabs,
    },
  };
}

export function renameWorkspaceFile(
  state: ProblemWorkspaceState,
  fileId: string,
  newName: string
): { state: ProblemWorkspaceState } | { error: string } {
  const target = state.files.find(f => f.id === fileId);
  if (!target) {
    return { error: 'Không tìm thấy tệp cần đổi tên.' };
  }
  const check = validateWorkspaceFileName(newName, state.files, fileId);
  if (!check.ok || !check.name) {
    return { error: check.error || 'Tên tệp mới không hợp lệ.' };
  }
  if (fileId === state.mainSubmissionFileId && !isCppFileName(check.name)) {
    return {
      error: 'Không thể đổi phần mở rộng của ★ File Nộp Bài chính sang tệp không phải .cpp.',
    };
  }
  const now = Date.now();
  const nextFiles = state.files.map(f =>
    f.id === fileId
      ? {
          ...f,
          name: check.name!,
          kind: inferWorkspaceFileKind(check.name!),
          updatedAt: now,
        }
      : f
  );
  return {
    state: {
      ...state,
      files: nextFiles,
    },
  };
}

export function deleteWorkspaceFile(
  state: ProblemWorkspaceState,
  fileId: string
): { state: ProblemWorkspaceState } | { error: string } {
  const target = state.files.find(f => f.id === fileId);
  if (!target) {
    return { error: 'Không tìm thấy tệp cần xóa.' };
  }
  if (fileId === state.mainSubmissionFileId) {
    return {
      error: 'Không thể xóa ★ File Nộp Bài chính. Hãy chọn một tệp .cpp khác làm ★ File Nộp Bài chính trước khi xóa!',
    };
  }
  const nextFiles = state.files.filter(f => f.id !== fileId);
  const nextOpenTabs = state.openTabIds.filter(id => id !== fileId);
  const ensuredTabs = nextOpenTabs.length > 0 ? nextOpenTabs : [state.mainSubmissionFileId];

  let nextActiveId = state.activeFileId;
  if (state.activeFileId === fileId) {
    const oldIdx = state.openTabIds.indexOf(fileId);
    const fallbackIdx = Math.max(0, Math.min(oldIdx - 1, ensuredTabs.length - 1));
    nextActiveId = ensuredTabs[fallbackIdx] || state.mainSubmissionFileId;
  }

  return {
    state: {
      ...state,
      files: nextFiles,
      openTabIds: ensuredTabs,
      activeFileId: nextActiveId,
    },
  };
}

export function setMainSubmissionFile(
  state: ProblemWorkspaceState,
  fileId: string
): { state: ProblemWorkspaceState } | { error: string } {
  const target = state.files.find(f => f.id === fileId);
  if (!target) {
    return { error: 'Không tìm thấy tệp trong Workspace.' };
  }
  if (!isCppFileName(target.name)) {
    return { error: 'Chỉ tệp mã nguồn .cpp mới có thể đặt làm ★ File Nộp Bài chính.' };
  }
  return {
    state: {
      ...state,
      mainSubmissionFileId: fileId,
      files: state.files.map(f => ({
        ...f,
        isMainSubmission: f.id === fileId,
      })),
    },
  };
}
