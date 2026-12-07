/**
 * Pure TypeScript Multi-Project Personal C++ IDE Workspace Store
 * Zero DOM dependencies (safe localStorage persistence with strict sanitization & invariant guards).
 * Strict Zero-Template Policy: newly created files & projects start completely blank (`content: ''`).
 */

import type { ExternalWebProblem } from './WorkspaceProblemLinkDrawer';

export type { ExternalWebProblem };

export type PersonalFileKind = 'cpp' | 'header' | 'input' | 'output' | 'markdown' | 'text';

export interface PersonalWorkspaceFile {
  id: string;
  name: string;
  folder?: string;
  content: string;
  updatedAt: number;
}

export interface PersonalWorkspaceProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  files: PersonalWorkspaceFile[];
  folders?: string[];
  openTabIds: string[];
  activeFileId: string;
  linkedProblemId?: string | null;
  linkedWebProblem?: ExternalWebProblem | null;
}

export interface PersonalWorkspaceState {
  projects: PersonalWorkspaceProject[];
  activeProjectId: string;
}

export const PERSONAL_WORKSPACE_EXTENSIONS = [
  '.cpp',
  '.h',
  '.hpp',
  '.inp',
  '.out',
  '.txt',
  '.md'
] as const;

export const PERSONAL_WORKSPACE_IMPORT_EXTENSIONS = [
  '.cpp',
  '.cc',
  '.cxx',
  '.c',
  '.h',
  '.hpp',
  '.hh',
  '.py',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.java',
  '.pas',
  '.go',
  '.rs',
  '.cs',
  '.inp',
  '.in',
  '.out',
  '.ans',
  '.txt',
  '.log',
  '.csv',
  '.md',
  '.json',
  '.yaml',
  '.yml',
  '.xml',
  '.html',
  '.css',
  '.sql',
  '.sh',
  '.bat',
  '.ps1',
  '.toml',
  '.env',
  '.cmake'
] as const;

const IMPORT_EXT_SET = new Set<string>(PERSONAL_WORKSPACE_IMPORT_EXTENSIONS);

export const MAX_PERSONAL_PROJECTS = 100;
export const MAX_PERSONAL_FILES_PER_PROJECT = 100;
export const MAX_PERSONAL_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FOLDER_DEPTH = 6;
export const MAX_FOLDER_PATH_LENGTH = 180;
export const MAX_FOLDERS_PER_PROJECT = 60;

export function sanitizeFolderPath(raw?: unknown): { ok: boolean; folder: string; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { ok: true, folder: '' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, folder: '', error: 'Đường dẫn thư mục không hợp lệ.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, folder: '' };
  }
  if (trimmed.length > MAX_FOLDER_PATH_LENGTH) {
    return { ok: false, folder: '', error: `Đường dẫn thư mục tối đa ${MAX_FOLDER_PATH_LENGTH} ký tự.` };
  }
  if (
    trimmed.includes('\\') ||
    trimmed.includes(':') ||
    trimmed.includes('..') ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.includes('//')
  ) {
    return { ok: false, folder: '', error: `Đường dẫn thư mục không hợp lệ: "${trimmed}".` };
  }
  const segments = trimmed.split('/');
  if (segments.length > MAX_FOLDER_DEPTH) {
    return { ok: false, folder: '', error: `Thư mục chỉ hỗ trợ lồng tối đa ${MAX_FOLDER_DEPTH} cấp.` };
  }
  for (const seg of segments) {
    if (!seg || seg.length > 48 || seg.startsWith('.') || !/^[A-Za-z0-9._-]+$/.test(seg)) {
      return { ok: false, folder: '', error: `Tên thư mục con không hợp lệ: "${seg}".` };
    }
  }
  return { ok: true, folder: segments.join('/') };
}

export function getDisplayFilePath(file: { name: string; folder?: string }): string {
  const folder = typeof file.folder === 'string' && file.folder.trim() ? file.folder.trim() : '';
  return folder ? `${folder}/${file.name}` : file.name;
}

export interface SavePersonalWorkspaceResult {
  ok: boolean;
  quotaExceeded: boolean;
  error?: string;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

const DEFAULT_STARTER_CPP = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);

    cout << "Hello ChauCaoJudge Workspace!\\n";
    return 0;
}
`;

let idCounter = 0;

function makeId(prefix: string): string {
  idCounter = (idCounter + 1) % 1_000_000;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function getExtensionLower(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

export function inferPersonalFileKind(name: string): PersonalFileKind {
  const ext = getExtensionLower(name.trim());
  if (ext === '.cpp' || ext === '.cc' || ext === '.cxx' || ext === '.c') return 'cpp';
  if (ext === '.h' || ext === '.hpp' || ext === '.hh') return 'header';
  if (ext === '.inp' || ext === '.in') return 'input';
  if (ext === '.out' || ext === '.ans') return 'output';
  if (ext === '.md') return 'markdown';
  return 'text';
}

const MONACO_LANG_BY_EXT: Record<string, string> = {
  '.cpp': 'cpp',
  '.cc': 'cpp',
  '.cxx': 'cpp',
  '.c': 'c',
  '.h': 'cpp',
  '.hpp': 'cpp',
  '.hh': 'cpp',
  '.py': 'python',
  '.js': 'javascript',
  '.jsx': 'javascript',
  '.ts': 'typescript',
  '.tsx': 'typescript',
  '.java': 'java',
  '.pas': 'pascal',
  '.go': 'go',
  '.rs': 'rust',
  '.cs': 'csharp',
  '.json': 'json',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.xml': 'xml',
  '.html': 'html',
  '.css': 'css',
  '.sql': 'sql',
  '.sh': 'shell',
  '.bat': 'bat',
  '.ps1': 'powershell',
  '.md': 'markdown',
};

export function getPersonalMonacoLanguage(name: string): string {
  const ext = getExtensionLower(name.trim());
  return MONACO_LANG_BY_EXT[ext] || 'plaintext';
}

export function validatePersonalProjectName(
  raw: string,
  existing: PersonalWorkspaceProject[],
  excludeId?: string
): { ok: boolean; name?: string; error?: string } {
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (!name) {
    return { ok: false, error: 'Tên project không được để trống.' };
  }
  if (name.length > 48) {
    return { ok: false, error: 'Tên project tối đa 48 ký tự.' };
  }
  if (name.includes('..') || /[/\\:*?"<>|]/.test(name)) {
    return { ok: false, error: 'Tên project chứa ký tự không hợp lệ (/, \\, :, ..).' };
  }
  const lower = name.toLowerCase();
  const duplicate = existing.some((p) => p.id !== excludeId && p.name.toLowerCase() === lower);
  if (duplicate) {
    return { ok: false, error: `Project "${name}" đã tồn tại.` };
  }
  return { ok: true, name };
}

export function validatePersonalFileName(
  raw: string,
  existing: PersonalWorkspaceFile[],
  excludeId?: string,
  folder?: string
): { ok: boolean; name?: string; error?: string } {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name) {
    return { ok: false, error: 'Tên tệp không được để trống.' };
  }
  if (name.length > 64) {
    return { ok: false, error: 'Tên tệp tối đa 64 ký tự.' };
  }
  if (name.includes('..') || name.includes('/') || name.includes('\\')) {
    return { ok: false, error: 'Tên tệp không được chứa đường dẫn hoặc "..".' };
  }
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.')) {
    return {
      ok: false,
      error: 'Tên tệp chỉ gồm chữ cái không dấu, số, dấu chấm, gạch dưới (_) hoặc gạch ngang (-).'
    };
  }
  const ext = getExtensionLower(name);
  if (!IMPORT_EXT_SET.has(ext)) {
    return {
      ok: false,
      error: `Đuôi tệp "${ext || '(không có)'}" chưa được hỗ trợ trong Workspace.`
    };
  }
  const targetFolder = typeof folder === 'string' ? folder.trim() : '';
  const targetKey = `${targetFolder}/${name}`.toLowerCase();
  const duplicate = existing.some((f) => {
    if (f.id === excludeId) return false;
    const fFolder = typeof f.folder === 'string' ? f.folder.trim() : '';
    return `${fFolder}/${f.name}`.toLowerCase() === targetKey;
  });
  if (duplicate) {
    const label = targetFolder ? `${targetFolder}/${name}` : name;
    return { ok: false, error: `Tệp "${label}" đã tồn tại trong thư mục này.` };
  }
  return { ok: true, name };
}

export function getPersonalWorkspaceStorageKey(userId?: string): string {
  const safeUser = typeof userId === 'string' && userId.trim() ? userId.trim() : 'guest';
  return `ccj_personal_cpp_workspace_v1_${safeUser}`;
}

export function createDefaultPersonalWorkspace(): PersonalWorkspaceState {
  const now = Date.now();
  const mainFileId = makeId('file');
  const projectId = makeId('proj');
  return {
    projects: [
      {
        id: projectId,
        name: 'C++_Project_1',
        createdAt: now,
        updatedAt: now,
        files: [
          {
            id: mainFileId,
            name: 'main.cpp',
            content: DEFAULT_STARTER_CPP,
            updatedAt: now
          }
        ],
        openTabIds: [mainFileId],
        activeFileId: mainFileId
      }
    ],
    activeProjectId: projectId
  };
}

const VALID_WEB_PLATFORMS = new Set<ExternalWebProblem['platform']>([
  'codeforces',
  'vnoj',
  'lqdoj',
  'atcoder',
  'cses',
  'spoj',
  'kattis',
  'dmoj',
  'other'
]);

function sanitizeWebIoFilename(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 64) return undefined;
  if (trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes(':')) {
    return undefined;
  }
  return /^[A-Za-z0-9._-]+$/.test(trimmed) && !trimmed.startsWith('.') ? trimmed : undefined;
}

function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : '';
}

export function sanitizeExternalWebProblem(raw: unknown): ExternalWebProblem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.source !== 'web') return null;

  const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 240) : '';
  const url = sanitizeHttpUrl(obj.url);
  const submitUrl = sanitizeHttpUrl(obj.submitUrl);
  if (!title || !url || !submitUrl || !Array.isArray(obj.samples)) return null;

  const rawPlatform = typeof obj.platform === 'string' ? obj.platform.trim().toLowerCase() : 'other';
  const platform: ExternalWebProblem['platform'] = VALID_WEB_PLATFORMS.has(
    rawPlatform as ExternalWebProblem['platform']
  )
    ? (rawPlatform as ExternalWebProblem['platform'])
    : 'other';

  const platformLabel =
    typeof obj.platformLabel === 'string' && obj.platformLabel.trim()
      ? obj.platformLabel.trim().slice(0, 64)
      : platform.toUpperCase();

  const code =
    typeof obj.code === 'string' && obj.code.trim()
      ? obj.code.trim().slice(0, 64)
      : title.slice(0, 24);

  const rawTime = typeof obj.timeLimit === 'number' && Number.isFinite(obj.timeLimit) ? obj.timeLimit : 1000;
  const timeLimit = Math.max(100, Math.min(60000, Math.round(rawTime)));

  const rawMem = typeof obj.memoryLimit === 'number' && Number.isFinite(obj.memoryLimit) ? obj.memoryLimit : 256;
  const memoryLimit = Math.max(16, Math.min(4096, Math.round(rawMem)));

  const samples: ExternalWebProblem['samples'] = [];
  for (const s of obj.samples.slice(0, 50)) {
    if (!s || typeof s !== 'object') continue;
    const sObj = s as Record<string, unknown>;
    const input = typeof sObj.input === 'string' ? sObj.input.slice(0, 256 * 1024) : '';
    const output = typeof sObj.output === 'string' ? sObj.output.slice(0, 256 * 1024) : '';
    const explanation =
      typeof sObj.explanation === 'string' && sObj.explanation.trim()
        ? sObj.explanation.slice(0, 16 * 1024)
        : undefined;
    samples.push(explanation ? { input, output, explanation } : { input, output });
  }

  let cfMeta: ExternalWebProblem['cfMeta'] = null;
  if (obj.cfMeta && typeof obj.cfMeta === 'object') {
    const cm = obj.cfMeta as Record<string, unknown>;
    const contestId = typeof cm.contestId === 'string' ? cm.contestId.trim() : '';
    const index = typeof cm.index === 'string' ? cm.index.trim() : '';
    if (contestId && index && /^[0-9]{1,8}$/.test(contestId) && /^[A-Za-z][A-Za-z0-9]{0,4}$/.test(index)) {
      cfMeta = { contestId, index };
    }
  }

  const inputFile = sanitizeWebIoFilename(obj.inputFile);
  const outputFile = sanitizeWebIoFilename(obj.outputFile);
  const group = typeof obj.group === 'string' && obj.group.trim() ? obj.group.trim().slice(0, 200) : undefined;
  const statementHtml =
    typeof obj.statementHtml === 'string' && obj.statementHtml.trim()
      ? obj.statementHtml.slice(0, 512 * 1024)
      : undefined;
  const description =
    typeof obj.description === 'string' && obj.description.trim()
      ? obj.description.slice(0, 256 * 1024)
      : undefined;
  const inputDescription =
    typeof obj.inputDescription === 'string' && obj.inputDescription.trim()
      ? obj.inputDescription.slice(0, 64 * 1024)
      : undefined;
  const outputDescription =
    typeof obj.outputDescription === 'string' && obj.outputDescription.trim()
      ? obj.outputDescription.slice(0, 64 * 1024)
      : undefined;
  const constraints =
    typeof obj.constraints === 'string' && obj.constraints.trim()
      ? obj.constraints.slice(0, 64 * 1024)
      : undefined;
  const importedAt =
    typeof obj.importedAt === 'number' && Number.isFinite(obj.importedAt) ? obj.importedAt : Date.now();

  return {
    source: 'web',
    platform,
    platformLabel,
    url,
    submitUrl,
    code,
    title,
    ...(group ? { group } : {}),
    timeLimit,
    memoryLimit,
    ...(inputFile ? { inputFile } : {}),
    ...(outputFile ? { outputFile } : {}),
    ...(statementHtml ? { statementHtml } : {}),
    ...(description ? { description } : {}),
    ...(inputDescription ? { inputDescription } : {}),
    ...(outputDescription ? { outputDescription } : {}),
    ...(constraints ? { constraints } : {}),
    samples,
    cfMeta,
    importedAt
  };
}

function sanitizeProject(raw: unknown, seenProjectIds: Set<string>): PersonalWorkspaceProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const now = Date.now();

  let id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : makeId('proj');
  if (seenProjectIds.has(id)) id = makeId('proj');
  seenProjectIds.add(id);

  const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
  const name =
    rawName && rawName.length <= 48 && !rawName.includes('..') && !/[/\\:*?"<>|]/.test(rawName)
      ? rawName
      : 'C++_Project';

  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  const files: PersonalWorkspaceFile[] = [];
  const seenFileIds = new Set<string>();
  const seenFileKeys = new Set<string>();

  for (const rf of rawFiles) {
    if (!rf || typeof rf !== 'object') continue;
    const fObj = rf as Record<string, unknown>;
    const fName = typeof fObj.name === 'string' ? fObj.name.trim() : '';
    const ext = getExtensionLower(fName);
    if (
      !fName ||
      fName.length > 64 ||
      fName.includes('..') ||
      !/^[A-Za-z0-9._-]+$/.test(fName) ||
      fName.startsWith('.') ||
      !IMPORT_EXT_SET.has(ext)
    ) {
      continue;
    }
    const folderCheck = sanitizeFolderPath(fObj.folder);
    const cleanFolder = folderCheck.ok ? folderCheck.folder : '';
    const fileKey = `${cleanFolder}/${fName}`.toLowerCase();
    if (seenFileKeys.has(fileKey)) continue;
    seenFileKeys.add(fileKey);

    let fId = typeof fObj.id === 'string' && fObj.id.trim() ? fObj.id.trim() : makeId('file');
    if (seenFileIds.has(fId)) fId = makeId('file');
    seenFileIds.add(fId);

    const content = typeof fObj.content === 'string' ? fObj.content.slice(0, MAX_PERSONAL_FILE_BYTES) : '';
    const updatedAt = typeof fObj.updatedAt === 'number' && Number.isFinite(fObj.updatedAt) ? fObj.updatedAt : now;
    const fileEntry: PersonalWorkspaceFile = { id: fId, name: fName, content, updatedAt };
    if (cleanFolder) fileEntry.folder = cleanFolder;
    files.push(fileEntry);
    if (files.length >= MAX_PERSONAL_FILES_PER_PROJECT) break;
  }

  const rawFolders = Array.isArray(obj.folders) ? obj.folders : [];
  const folders: string[] = [];
  const seenFoldersLower = new Set<string>();
  for (const rf of rawFolders) {
    const chk = sanitizeFolderPath(rf);
    if (!chk.ok || !chk.folder) continue;
    const lower = chk.folder.toLowerCase();
    if (seenFoldersLower.has(lower)) continue;
    seenFoldersLower.add(lower);
    folders.push(chk.folder);
    if (folders.length >= MAX_FOLDERS_PER_PROJECT) break;
  }

  if (files.length === 0) {
    const fallbackId = makeId('file');
    files.push({ id: fallbackId, name: 'main.cpp', content: '', updatedAt: now });
  }

  const validFileIdSet = new Set(files.map((f) => f.id));
  const rawTabs = Array.isArray(obj.openTabIds) ? obj.openTabIds : [];
  const openTabIds: string[] = [];
  for (const tid of rawTabs) {
    if (typeof tid === 'string' && validFileIdSet.has(tid) && !openTabIds.includes(tid)) {
      openTabIds.push(tid);
    }
  }
  if (openTabIds.length === 0) {
    openTabIds.push(files[0].id);
  }

  const rawActive = typeof obj.activeFileId === 'string' ? obj.activeFileId : '';
  const activeFileId = validFileIdSet.has(rawActive) ? rawActive : openTabIds[0];
  if (!openTabIds.includes(activeFileId)) {
    openTabIds.push(activeFileId);
  }

  const rawLinked =
    typeof obj.linkedProblemId === 'string' && obj.linkedProblemId.trim()
      ? obj.linkedProblemId.trim().slice(0, 128)
      : null;
  const sanitizedWebProblem = rawLinked ? null : sanitizeExternalWebProblem(obj.linkedWebProblem);

  return {
    id,
    name,
    createdAt: typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt) ? obj.createdAt : now,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : now,
    files,
    ...(folders.length > 0 ? { folders } : {}),
    openTabIds,
    activeFileId,
    linkedProblemId: rawLinked,
    ...(sanitizedWebProblem ? { linkedWebProblem: sanitizedWebProblem } : { linkedWebProblem: null })
  };
}

export function sanitizePersonalWorkspaceState(raw: unknown): PersonalWorkspaceState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultPersonalWorkspace();
  }
  const obj = raw as Record<string, unknown>;
  const rawProjects = Array.isArray(obj.projects) ? obj.projects : [];
  const seenProjectIds = new Set<string>();
  const projects: PersonalWorkspaceProject[] = [];

  for (const rp of rawProjects) {
    const clean = sanitizeProject(rp, seenProjectIds);
    if (clean) projects.push(clean);
    if (projects.length >= MAX_PERSONAL_PROJECTS) break;
  }

  if (projects.length === 0) {
    return createDefaultPersonalWorkspace();
  }

  const rawActiveProj = typeof obj.activeProjectId === 'string' ? obj.activeProjectId : '';
  const activeProjectId = projects.some((p) => p.id === rawActiveProj) ? rawActiveProj : projects[0].id;

  return {
    projects,
    activeProjectId
  };
}

export function loadPersonalWorkspace(userId?: string): PersonalWorkspaceState {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return createDefaultPersonalWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(getPersonalWorkspaceStorageKey(userId));
    if (!raw) return createDefaultPersonalWorkspace();
    return sanitizePersonalWorkspaceState(JSON.parse(raw));
  } catch {
    return createDefaultPersonalWorkspace();
  }
}

export function savePersonalWorkspace(
  userId: string | undefined,
  state: PersonalWorkspaceState
): SavePersonalWorkspaceResult {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { ok: false, quotaExceeded: false, error: 'localStorage unavailable' };
  }
  try {
    window.localStorage.setItem(getPersonalWorkspaceStorageKey(userId), JSON.stringify(state));
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      return {
        ok: false,
        quotaExceeded: true,
        error: 'Bộ nhớ đệm trình duyệt đã đầy — dữ liệu sẽ được lưu trực tiếp trên ổ máy chủ LAN.'
      };
    }
    return {
      ok: false,
      quotaExceeded: false,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}

export function createProject(
  state: PersonalWorkspaceState,
  rawName: string
): { state: PersonalWorkspaceState; createdProject: PersonalWorkspaceProject } | { error: string } {
  if (state.projects.length >= MAX_PERSONAL_PROJECTS) {
    return { error: `Đã đạt giới hạn tối đa ${MAX_PERSONAL_PROJECTS} project cá nhân.` };
  }
  const check = validatePersonalProjectName(rawName, state.projects);
  if (!check.ok || !check.name) {
    return { error: check.error || 'Tên project không hợp lệ.' };
  }
  const now = Date.now();
  const mainFileId = makeId('file');
  const createdProject: PersonalWorkspaceProject = {
    id: makeId('proj'),
    name: check.name,
    createdAt: now,
    updatedAt: now,
    files: [
      {
        id: mainFileId,
        name: 'main.cpp',
        content: '',
        updatedAt: now
      }
    ],
    openTabIds: [mainFileId],
    activeFileId: mainFileId
  };

  return {
    createdProject,
    state: {
      projects: [...state.projects, createdProject],
      activeProjectId: createdProject.id
    }
  };
}

export function renameProject(
  state: PersonalWorkspaceState,
  projectId: string,
  rawName: string
): { state: PersonalWorkspaceState } | { error: string } {
  const exists = state.projects.some((p) => p.id === projectId);
  if (!exists) return { error: 'Không tìm thấy project.' };

  const check = validatePersonalProjectName(rawName, state.projects, projectId);
  if (!check.ok || !check.name) {
    return { error: check.error || 'Tên project không hợp lệ.' };
  }

  const validName = check.name;
  const now = Date.now();
  return {
    state: {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId ? { ...p, name: validName, updatedAt: now } : p
      )
    }
  };
}

export function deleteProject(
  state: PersonalWorkspaceState,
  projectId: string
): { state: PersonalWorkspaceState } | { error: string } {
  if (state.projects.length <= 1) {
    return { error: 'Cần giữ lại ít nhất 1 project trong Workspace C++.' };
  }
  const idx = state.projects.findIndex((p) => p.id === projectId);
  if (idx === -1) return { error: 'Không tìm thấy project cần xóa.' };

  const nextProjects = state.projects.filter((p) => p.id !== projectId);
  const nextActiveProjectId =
    state.activeProjectId === projectId
      ? nextProjects[Math.max(0, idx - 1)].id
      : state.activeProjectId;

  return {
    state: {
      projects: nextProjects,
      activeProjectId: nextActiveProjectId
    }
  };
}

export function selectProject(
  state: PersonalWorkspaceState,
  projectId: string
): PersonalWorkspaceState {
  if (!state.projects.some((p) => p.id === projectId)) return state;
  if (state.activeProjectId === projectId) return state;
  return { ...state, activeProjectId: projectId };
}

export function generateNextUntitledFileName(
  files: PersonalWorkspaceFile[],
  baseStem = 'main',
  ext = '.cpp',
  folder = ''
): string {
  const normalizedExt = ext.startsWith('.') ? ext : `.${ext}`;
  const cleanFolder = folder.trim().replace(/^\/+|\/+$/g, '');
  const usedNames = new Set(
    files
      .filter((f) => (f.folder || '').trim().replace(/^\/+|\/+$/g, '') === cleanFolder)
      .map((f) => f.name.toLowerCase())
  );
  const firstCandidate = `${baseStem}${normalizedExt}`;
  if (!usedNames.has(firstCandidate.toLowerCase())) {
    return firstCandidate;
  }
  let counter = 2;
  while (usedNames.has(`${baseStem}${counter}${normalizedExt}`.toLowerCase())) {
    counter += 1;
  }
  return `${baseStem}${counter}${normalizedExt}`;
}

export function addBlankFileToProject(
  state: PersonalWorkspaceState,
  projectId: string,
  rawFileName: string,
  folder?: string
): { state: PersonalWorkspaceState; createdFile: PersonalWorkspaceFile } | { error: string } {
  return addFileToProject(state, projectId, rawFileName, '', { activate: true, folder });
}

export function renameFileInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string,
  rawFileName: string,
  newFolder?: string
): { state: PersonalWorkspaceState } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  const targetFile = project.files.find((f) => f.id === fileId);
  if (!targetFile) return { error: 'Không tìm thấy tệp.' };

  const folderToCheck = newFolder !== undefined ? newFolder : targetFile.folder || '';
  const folderRes = sanitizeFolderPath(folderToCheck);
  if (!folderRes.ok) {
    return { error: folderRes.error || 'Đường dẫn thư mục không hợp lệ.' };
  }

  const check = validatePersonalFileName(rawFileName, project.files, fileId, folderRes.folder);
  if (!check.ok || !check.name) {
    return { error: check.error || 'Tên tệp không hợp lệ.' };
  }

  const validName = check.name;
  const now = Date.now();
  return {
    state: {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              updatedAt: now,
              files: p.files.map((f) => {
                if (f.id !== fileId) return f;
                const updated: PersonalWorkspaceFile = { ...f, name: validName, updatedAt: now };
                if (folderRes.folder) updated.folder = folderRes.folder;
                else delete updated.folder;
                return updated;
              })
            }
          : p
      )
    }
  };
}

export function deleteFileInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string
): { state: PersonalWorkspaceState } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  if (project.files.length <= 1) {
    return { error: 'Cần giữ lại ít nhất 1 tệp trong project.' };
  }
  if (!project.files.some((f) => f.id === fileId)) {
    return { error: 'Không tìm thấy tệp cần xóa.' };
  }

  const now = Date.now();
  return {
    state: {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== projectId) return p;
        const nextFiles = p.files.filter((f) => f.id !== fileId);
        let nextTabs = p.openTabIds.filter((id) => id !== fileId);
        if (nextTabs.length === 0) {
          nextTabs = [nextFiles[0].id];
        }
        const nextActive = p.activeFileId === fileId ? nextTabs[0] : p.activeFileId;
        return {
          ...p,
          updatedAt: now,
          files: nextFiles,
          openTabIds: nextTabs,
          activeFileId: nextActive
        };
      })
    }
  };
}

export function updateFileContentInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string,
  content: string
): PersonalWorkspaceState {
  const now = Date.now();
  return {
    ...state,
    projects: state.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            updatedAt: now,
            files: p.files.map((f) =>
              f.id === fileId ? { ...f, content, updatedAt: now } : f
            )
          }
        : p
    )
  };
}

export function openFileTabInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string
): PersonalWorkspaceState {
  return {
    ...state,
    projects: state.projects.map((p) => {
      if (p.id !== projectId) return p;
      if (!p.files.some((f) => f.id === fileId)) return p;
      const openTabIds = p.openTabIds.includes(fileId) ? p.openTabIds : [...p.openTabIds, fileId];
      return { ...p, openTabIds, activeFileId: fileId };
    })
  };
}

export function closeFileTabInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string
): PersonalWorkspaceState {
  return {
    ...state,
    projects: state.projects.map((p) => {
      if (p.id !== projectId) return p;
      if (p.openTabIds.length <= 1) return p;
      const idx = p.openTabIds.indexOf(fileId);
      if (idx === -1) return p;
      const nextTabs = p.openTabIds.filter((id) => id !== fileId);
      const nextActive =
        p.activeFileId === fileId ? nextTabs[Math.max(0, idx - 1)] : p.activeFileId;
      return { ...p, openTabIds: nextTabs, activeFileId: nextActive };
    })
  };
}

function deduplicateFileName(baseName: string, existingNamesLower: Set<string>): string {
  if (!existingNamesLower.has(baseName.toLowerCase())) return baseName;
  const dot = baseName.lastIndexOf('.');
  const stem = dot >= 0 ? baseName.slice(0, dot) : baseName;
  const ext = dot >= 0 ? baseName.slice(dot) : '';
  for (let n = 1; n <= 99; n++) {
    const candidate = `${stem}_${n}${ext}`;
    if (!existingNamesLower.has(candidate.toLowerCase())) {
      return candidate;
    }
  }
  return `${stem}_${Date.now().toString(36).slice(-4)}${ext}`;
}

export function importFilesIntoProject(
  state: PersonalWorkspaceState,
  projectId: string,
  entries: Array<{ name: string; content: string; folder?: string }>,
  options?: { preserveFolders?: boolean }
): { state: PersonalWorkspaceState; importedCount: number; skipped: string[] } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { state, importedCount: 0, skipped: entries.map((e) => e.name) };
  }

  const preserveFolders = Boolean(options?.preserveFolders);
  const now = Date.now();
  const nextFiles = [...project.files];
  const nextFolders = [...(project.folders || [])];
  const seenFoldersLower = new Set(nextFolders.map((f) => f.toLowerCase()));
  const existingKeysLower = new Set(
    nextFiles.map((f) => `${(f.folder || '').toLowerCase()}/${f.name.toLowerCase()}`)
  );
  const skipped: string[] = [];
  const addedFiles: PersonalWorkspaceFile[] = [];

  for (const entry of entries) {
    if (!entry || typeof entry.name !== 'string' || typeof entry.content !== 'string') continue;

    const normalizedRawPath = entry.name.replace(/\\/g, '/').trim();
    const parts = normalizedRawPath.split('/').filter(Boolean);
    const rawBase = parts.pop() || '';
    const cleanedBase = rawBase.replace(/[^A-Za-z0-9._-]/g, '_');
    const ext = getExtensionLower(cleanedBase);

    if (
      !cleanedBase ||
      cleanedBase.startsWith('.') ||
      cleanedBase.includes('..') ||
      !IMPORT_EXT_SET.has(ext)
    ) {
      skipped.push(entry.name);
      continue;
    }

    if (entry.content.length > MAX_PERSONAL_FILE_BYTES) {
      skipped.push(`${entry.name} (> 5 MB)`);
      continue;
    }

    if (nextFiles.length >= MAX_PERSONAL_FILES_PER_PROJECT) {
      skipped.push(`${entry.name} (đạt giới hạn ${MAX_PERSONAL_FILES_PER_PROJECT} tệp)`);
      continue;
    }

    let resolvedFolder = '';
    if (preserveFolders) {
      const rawFolderSource =
        typeof entry.folder === 'string' && entry.folder.trim()
          ? entry.folder.replace(/\\/g, '/').trim()
          : parts.join('/');
      if (rawFolderSource) {
        const sanitizedSegs = rawFolderSource
          .split('/')
          .filter(Boolean)
          .slice(0, MAX_FOLDER_DEPTH)
          .map((seg) => seg.replace(/[^A-Za-z0-9._-]/g, '_'))
          .filter((seg) => seg && !seg.startsWith('.'));
        if (sanitizedSegs.length > 0) {
          const check = sanitizeFolderPath(sanitizedSegs.join('/'));
          if (check.ok && check.folder) {
            resolvedFolder = check.folder;
            // Register each intermediate ancestor folder so ChauCaoExplorerTree displays nested tree cleanly
            for (let depth = 1; depth <= sanitizedSegs.length; depth++) {
              const ancestor = sanitizedSegs.slice(0, depth).join('/');
              const ancLower = ancestor.toLowerCase();
              if (!seenFoldersLower.has(ancLower) && nextFolders.length < MAX_FOLDERS_PER_PROJECT) {
                seenFoldersLower.add(ancLower);
                nextFolders.push(ancestor);
              }
            }
          }
        }
      }
    }

    const folderExistingNamesLower = new Set(
      nextFiles
        .filter((f) => (f.folder || '').toLowerCase() === resolvedFolder.toLowerCase())
        .map((f) => f.name.toLowerCase())
    );
    const finalName = deduplicateFileName(cleanedBase, folderExistingNamesLower);
    const finalKey = `${resolvedFolder.toLowerCase()}/${finalName.toLowerCase()}`;
    if (existingKeysLower.has(finalKey)) continue;
    existingKeysLower.add(finalKey);

    const newFile: PersonalWorkspaceFile = {
      id: makeId('file'),
      name: finalName,
      ...(resolvedFolder ? { folder: resolvedFolder } : {}),
      content: entry.content,
      updatedAt: now
    };
    nextFiles.push(newFile);
    addedFiles.push(newFile);
  }

  if (addedFiles.length === 0) {
    return { state, importedCount: 0, skipped };
  }

  const firstAdded = addedFiles[0];
  const nextProjects = state.projects.map((p) =>
    p.id === projectId
      ? {
          ...p,
          updatedAt: now,
          files: nextFiles,
          folders: nextFolders,
          openTabIds: p.openTabIds.includes(firstAdded.id)
            ? p.openTabIds
            : [...p.openTabIds, firstAdded.id],
          activeFileId: firstAdded.id
        }
      : p
  );

  return {
    state: { ...state, projects: nextProjects },
    importedCount: addedFiles.length,
    skipped
  };
}

export function setProjectLinkedProblem(
  state: PersonalWorkspaceState,
  projectId: string,
  problemId: string | null
): PersonalWorkspaceState {
  const cleanId = typeof problemId === 'string' && problemId.trim() ? problemId.trim().slice(0, 128) : null;
  const now = Date.now();
  return {
    ...state,
    projects: state.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            linkedProblemId: cleanId,
            ...(cleanId ? { linkedWebProblem: null } : {}),
            updatedAt: now
          }
        : p
    )
  };
}

export function setProjectLinkedWebProblem(
  state: PersonalWorkspaceState,
  projectId: string,
  webProblem: ExternalWebProblem | null
): PersonalWorkspaceState {
  const cleanWeb = webProblem ? sanitizeExternalWebProblem(webProblem) : null;
  const now = Date.now();
  return {
    ...state,
    projects: state.projects.map((p) =>
      p.id === projectId
        ? {
            ...p,
            linkedWebProblem: cleanWeb,
            ...(cleanWeb ? { linkedProblemId: null } : {}),
            updatedAt: now
          }
        : p
    )
  };
}

export function addFileToProject(
  state: PersonalWorkspaceState,
  projectId: string,
  rawName: string,
  initialContent = '',
  options?: { activate?: boolean; folder?: string }
): { state: PersonalWorkspaceState; createdFile: PersonalWorkspaceFile } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    return { error: 'Không tìm thấy project.' };
  }
  if (project.files.length >= MAX_PERSONAL_FILES_PER_PROJECT) {
    return { error: `Mỗi project tối đa ${MAX_PERSONAL_FILES_PER_PROJECT} tệp.` };
  }
  const folderRes = sanitizeFolderPath(options?.folder);
  if (!folderRes.ok) {
    return { error: folderRes.error || 'Đường dẫn thư mục không hợp lệ.' };
  }
  const check = validatePersonalFileName(rawName, project.files, undefined, folderRes.folder);
  if (!check.ok || !check.name) {
    return { error: check.error || 'Tên tệp không hợp lệ.' };
  }
  const safeContent =
    typeof initialContent === 'string' ? initialContent.slice(0, MAX_PERSONAL_FILE_BYTES) : '';
  const now = Date.now();
  const createdFile: PersonalWorkspaceFile = {
    id: makeId('file'),
    name: check.name,
    ...(folderRes.folder ? { folder: folderRes.folder } : {}),
    content: safeContent,
    updatedAt: now
  };
  const activate = options?.activate !== false;
  return {
    createdFile,
    state: {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== projectId) return p;
        const curFolders = Array.isArray(p.folders) ? [...p.folders] : [];
        if (
          folderRes.folder &&
          !curFolders.some((f) => f.toLowerCase() === folderRes.folder.toLowerCase()) &&
          curFolders.length < MAX_FOLDERS_PER_PROJECT
        ) {
          curFolders.push(folderRes.folder);
        }
        return {
          ...p,
          updatedAt: now,
          files: [...p.files, createdFile],
          ...(curFolders.length > 0 ? { folders: curFolders } : {}),
          openTabIds: activate
            ? p.openTabIds.includes(createdFile.id)
              ? p.openTabIds
              : [...p.openTabIds, createdFile.id]
            : p.openTabIds,
          activeFileId: activate ? createdFile.id : p.activeFileId
        };
      })
    }
  };
}

export function createFolderInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  rawFolderPath: string
): { state: PersonalWorkspaceState; folder: string } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  const chk = sanitizeFolderPath(rawFolderPath);
  if (!chk.ok || !chk.folder) {
    return { error: chk.error || 'Tên thư mục không được để trống.' };
  }
  const existingFolders = Array.isArray(project.folders) ? project.folders : [];
  if (
    existingFolders.some((f) => f.toLowerCase() === chk.folder.toLowerCase()) ||
    project.files.some((f) => (f.folder || '').toLowerCase() === chk.folder.toLowerCase())
  ) {
    return { error: `Thư mục "${chk.folder}" đã tồn tại.` };
  }
  if (existingFolders.length >= MAX_FOLDERS_PER_PROJECT) {
    return { error: `Mỗi project tối đa ${MAX_FOLDERS_PER_PROJECT} thư mục.` };
  }
  const now = Date.now();
  return {
    folder: chk.folder,
    state: {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              updatedAt: now,
              folders: [...existingFolders, chk.folder]
            }
          : p
      )
    }
  };
}

export function renameFolderInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  rawOldFolderPath: string,
  rawNewFolderPath: string
): { state: PersonalWorkspaceState; folder: string } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  const oldChk = sanitizeFolderPath(rawOldFolderPath);
  const newChk = sanitizeFolderPath(rawNewFolderPath);
  if (!oldChk.ok || !oldChk.folder) {
    return { error: oldChk.error || 'Thư mục nguồn không hợp lệ.' };
  }
  if (!newChk.ok || !newChk.folder) {
    return { error: newChk.error || 'Tên thư mục mới không hợp lệ.' };
  }
  const oldPath = oldChk.folder;
  const newPath = newChk.folder;
  if (oldPath.toLowerCase() === newPath.toLowerCase() && oldPath === newPath) {
    return { state, folder: newPath };
  }
  const oldLower = oldPath.toLowerCase();
  const newLower = newPath.toLowerCase();
  if (newLower.startsWith(`${oldLower}/`)) {
    return { error: 'Không thể di chuyển thư mục vào bên trong chính nó.' };
  }

  const remap = (fp: string): string => {
    const low = fp.toLowerCase();
    if (low === oldLower) return newPath;
    if (low.startsWith(`${oldLower}/`)) return `${newPath}${fp.slice(oldPath.length)}`;
    return fp;
  };

  // Validate depth + no file collision after remap
  const seenKeys = new Set<string>();
  const remappedFiles: PersonalWorkspaceFile[] = [];
  const now = Date.now();
  for (const f of project.files) {
    const nextFolder = f.folder ? remap(f.folder) : '';
    if (nextFolder) {
      const checkDepth = sanitizeFolderPath(nextFolder);
      if (!checkDepth.ok) {
        return { error: checkDepth.error || 'Đường dẫn sau đổi tên vượt quá độ sâu cho phép.' };
      }
    }
    const key = `${nextFolder}/${f.name}`.toLowerCase();
    if (seenKeys.has(key)) {
      return { error: `Trùng tệp "${nextFolder ? `${nextFolder}/` : ''}${f.name}" sau khi đổi tên thư mục.` };
    }
    seenKeys.add(key);
    const updatedFile: PersonalWorkspaceFile = {
      ...f,
      updatedAt: nextFolder !== (f.folder || '') ? now : f.updatedAt
    };
    if (nextFolder) updatedFile.folder = nextFolder;
    else delete updatedFile.folder;
    remappedFiles.push(updatedFile);
  }

  const nextFolders: string[] = [];
  const seenFolders = new Set<string>();
  const rawExistingFolders = Array.isArray(project.folders) ? project.folders : [];
  for (const fp of rawExistingFolders) {
    const mapped = remap(fp);
    const checkF = sanitizeFolderPath(mapped);
    if (!checkF.ok || !checkF.folder) {
      return { error: checkF.error || 'Đường dẫn thư mục con sau đổi tên không hợp lệ.' };
    }
    const low = checkF.folder.toLowerCase();
    if (!seenFolders.has(low)) {
      seenFolders.add(low);
      nextFolders.push(checkF.folder);
    }
  }
  if (!seenFolders.has(newLower)) {
    nextFolders.push(newPath);
  }

  return {
    folder: newPath,
    state: {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              updatedAt: now,
              files: remappedFiles,
              folders: nextFolders
            }
          : p
      )
    }
  };
}

export function deleteFolderInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  rawFolderPath: string
): { state: PersonalWorkspaceState } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  const chk = sanitizeFolderPath(rawFolderPath);
  if (!chk.ok || !chk.folder) return { error: chk.error || 'Thư mục không hợp lệ.' };

  const targetLower = chk.folder.toLowerCase();
  const isInside = (fp?: string) => {
    if (!fp) return false;
    const low = fp.toLowerCase();
    return low === targetLower || low.startsWith(`${targetLower}/`);
  };

  const remainingFiles = project.files.filter((f) => !isInside(f.folder));
  if (remainingFiles.length === 0) {
    return { error: 'Không thể xóa thư mục này vì sẽ không còn tệp nào trong workspace.' };
  }

  const remainingFileIdSet = new Set(remainingFiles.map((f) => f.id));
  const nextFolders = (Array.isArray(project.folders) ? project.folders : []).filter(
    (fp) => !isInside(fp)
  );
  let nextTabs = project.openTabIds.filter((id) => remainingFileIdSet.has(id));
  if (nextTabs.length === 0) {
    nextTabs = [remainingFiles[0].id];
  }
  const nextActive = remainingFileIdSet.has(project.activeFileId)
    ? project.activeFileId
    : nextTabs[0];

  const now = Date.now();
  return {
    state: {
      ...state,
      projects: state.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              updatedAt: now,
              files: remainingFiles,
              folders: nextFolders,
              openTabIds: nextTabs,
              activeFileId: nextActive
            }
          : p
      )
    }
  };
}

export function duplicateFileInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string
): { state: PersonalWorkspaceState; createdFile: PersonalWorkspaceFile } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  const source = project.files.find((f) => f.id === fileId);
  if (!source) return { error: 'Không tìm thấy tệp cần nhân bản.' };
  if (project.files.length >= MAX_PERSONAL_FILES_PER_PROJECT) {
    return { error: `Mỗi project tối đa ${MAX_PERSONAL_FILES_PER_PROJECT} tệp.` };
  }

  const folder = source.folder || '';
  const sameFolderLower = new Set(
    project.files
      .filter((f) => (f.folder || '').toLowerCase() === folder.toLowerCase())
      .map((f) => f.name.toLowerCase())
  );
  const dot = source.name.lastIndexOf('.');
  const stem = dot >= 0 ? source.name.slice(0, dot) : source.name;
  const ext = dot >= 0 ? source.name.slice(dot) : '';
  let candidate = `${stem}_copy${ext}`;
  let idx = 2;
  while (sameFolderLower.has(candidate.toLowerCase()) && idx < 99) {
    candidate = `${stem}_copy_${idx}${ext}`;
    idx += 1;
  }

  return addFileToProject(state, projectId, candidate, source.content, {
    activate: true,
    folder
  });
}

export function moveFileToFolderInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  fileId: string,
  rawTargetFolder: string
): { state: PersonalWorkspaceState; file: PersonalWorkspaceFile } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };
  const file = project.files.find((f) => f.id === fileId);
  if (!file) return { error: 'Không tìm thấy tệp cần di chuyển.' };

  const folderRes = sanitizeFolderPath(rawTargetFolder);
  if (!folderRes.ok) {
    return { error: folderRes.error || 'Đường dẫn thư mục đích không hợp lệ.' };
  }
  const targetFolder = folderRes.folder;
  const currentFolder = file.folder || '';
  if (currentFolder.toLowerCase() === targetFolder.toLowerCase()) {
    return { state, file };
  }

  const conflict = project.files.some(
    (f) =>
      f.id !== fileId &&
      (f.folder || '').toLowerCase() === targetFolder.toLowerCase() &&
      f.name.toLowerCase() === file.name.toLowerCase()
  );
  if (conflict) {
    const destLabel = targetFolder ? `thư mục "${targetFolder}"` : 'thư mục gốc';
    return { error: `Tệp "${file.name}" đã tồn tại trong ${destLabel}.` };
  }

  const now = Date.now();
  const movedFile: PersonalWorkspaceFile = {
    id: file.id,
    name: file.name,
    ...(targetFolder ? { folder: targetFolder } : {}),
    content: file.content,
    updatedAt: now
  };

  return {
    file: movedFile,
    state: {
      ...state,
      projects: state.projects.map((p) => {
        if (p.id !== projectId) return p;
        const curFolders = Array.isArray(p.folders) ? [...p.folders] : [];
        if (
          targetFolder &&
          !curFolders.some((f) => f.toLowerCase() === targetFolder.toLowerCase()) &&
          curFolders.length < MAX_FOLDERS_PER_PROJECT
        ) {
          curFolders.push(targetFolder);
        }
        return {
          ...p,
          updatedAt: now,
          ...(curFolders.length > 0 ? { folders: curFolders } : {}),
          files: p.files.map((f) => (f.id === fileId ? movedFile : f))
        };
      })
    }
  };
}

export function upsertWorkspaceFileContentByName(
  state: PersonalWorkspaceState,
  projectId: string,
  rawFileName: string,
  content: string,
  preferredFolder = ''
): { state: PersonalWorkspaceState; file: PersonalWorkspaceFile; created: boolean } | { error: string } {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return { error: 'Không tìm thấy project.' };

  const baseName = String(rawFileName || '').split(/[/\\]/).pop()?.trim() || '';
  if (!baseName) return { error: 'Tên tệp không hợp lệ.' };

  const prefChk = sanitizeFolderPath(preferredFolder);
  const cleanPrefFolder = prefChk.ok ? prefChk.folder : '';
  const nameLower = baseName.toLowerCase();

  // Prefer matching file inside preferredFolder, else project-wide
  const existing =
    project.files.find(
      (f) =>
        (f.folder || '').toLowerCase() === cleanPrefFolder.toLowerCase() &&
        f.name.toLowerCase() === nameLower
    ) || project.files.find((f) => f.name.toLowerCase() === nameLower);

  const safeContent = typeof content === 'string' ? content.slice(0, MAX_PERSONAL_FILE_BYTES) : '';

  if (existing) {
    const nextState = updateFileContentInProject(state, projectId, existing.id, safeContent);
    const updatedProj = nextState.projects.find((p) => p.id === projectId);
    const updatedFile = updatedProj?.files.find((f) => f.id === existing.id) || {
      ...existing,
      content: safeContent
    };
    return { state: nextState, file: updatedFile, created: false };
  }

  const addRes = addFileToProject(state, projectId, baseName, safeContent, {
    activate: false,
    folder: cleanPrefFolder
  });
  if ('error' in addRes) {
    return { error: addRes.error };
  }
  return { state: addRes.state, file: addRes.createdFile, created: true };
}

export function reorderOpenTabsInProject(
  state: PersonalWorkspaceState,
  projectId: string,
  draggedFileId: string,
  targetFileId: string
): PersonalWorkspaceState {
  if (!draggedFileId || !targetFileId || draggedFileId === targetFileId) return state;
  return {
    ...state,
    projects: state.projects.map((p) => {
      if (p.id !== projectId) return p;
      const fromIdx = p.openTabIds.indexOf(draggedFileId);
      const toIdx = p.openTabIds.indexOf(targetFileId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return p;
      const nextTabs = [...p.openTabIds];
      const [moved] = nextTabs.splice(fromIdx, 1);
      nextTabs.splice(toIdx, 0, moved);
      return { ...p, openTabIds: nextTabs };
    })
  };
}

function isUntouchedDefaultStarter(state: PersonalWorkspaceState): boolean {
  if (state.projects.length !== 1) return false;
  const p = state.projects[0];
  if (p.name !== 'C++_Project_1' || p.files.length !== 1) return false;
  const f = p.files[0];
  return f.name === 'main.cpp' && f.content === DEFAULT_STARTER_CPP && !p.linkedProblemId && !p.linkedWebProblem;
}

export function mergePersonalWorkspaceStates(
  local: PersonalWorkspaceState,
  remoteRaw: unknown
): PersonalWorkspaceState {
  if (!remoteRaw || typeof remoteRaw !== 'object') {
    return local;
  }
  const remote = sanitizePersonalWorkspaceState(remoteRaw);
  const localIsUntouched = isUntouchedDefaultStarter(local);
  const remoteIsUntouched = isUntouchedDefaultStarter(remote);

  if (localIsUntouched && !remoteIsUntouched) {
    return remote;
  }
  if (!localIsUntouched && remoteIsUntouched) {
    return local;
  }

  const mergedMap = new Map<string, PersonalWorkspaceProject>();
  const nameToId = new Map<string, string>();

  for (const lp of local.projects) {
    mergedMap.set(lp.id, lp);
    nameToId.set(lp.name.toLowerCase(), lp.id);
  }

  for (const rp of remote.projects) {
    const existingById = mergedMap.get(rp.id);
    if (existingById) {
      if ((rp.updatedAt || 0) > (existingById.updatedAt || 0)) {
        mergedMap.set(rp.id, rp);
      }
      continue;
    }
    const existingIdByName = nameToId.get(rp.name.toLowerCase());
    if (existingIdByName) {
      const existingByName = mergedMap.get(existingIdByName);
      if (existingByName && (rp.updatedAt || 0) > (existingByName.updatedAt || 0)) {
        mergedMap.delete(existingIdByName);
        mergedMap.set(rp.id, rp);
        nameToId.set(rp.name.toLowerCase(), rp.id);
      }
      continue;
    }
    if (mergedMap.size < MAX_PERSONAL_PROJECTS) {
      mergedMap.set(rp.id, rp);
      nameToId.set(rp.name.toLowerCase(), rp.id);
    }
  }

  const projects = Array.from(mergedMap.values());
  if (projects.length === 0) {
    return local;
  }

  const activeProjectId = projects.some((p) => p.id === local.activeProjectId)
    ? local.activeProjectId
    : projects.some((p) => p.id === remote.activeProjectId)
      ? remote.activeProjectId
      : projects[0].id;

  return {
    projects,
    activeProjectId
  };
}
