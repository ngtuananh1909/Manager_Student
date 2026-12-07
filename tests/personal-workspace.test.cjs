'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const nodeModule = require('node:module');

// Load ESM TypeScript modules cleanly inside CommonJS package in Node 24
nodeModule.registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.ts')) {
      return nextLoad(url, { ...context, format: 'module-typescript' });
    }
    return nextLoad(url, context);
  }
});

const store = require('../src/components/IdeStudio/personalWorkspaceStore.ts');

const {
  PERSONAL_WORKSPACE_EXTENSIONS,
  MAX_PERSONAL_PROJECTS,
  MAX_PERSONAL_FILES_PER_PROJECT,
  MAX_PERSONAL_FILE_BYTES,
  isQuotaExceededError,
  sanitizeFolderPath,
  getDisplayFilePath,
  inferPersonalFileKind,
  getPersonalMonacoLanguage,
  validatePersonalProjectName,
  validatePersonalFileName,
  getPersonalWorkspaceStorageKey,
  createDefaultPersonalWorkspace,
  sanitizePersonalWorkspaceState,
  loadPersonalWorkspace,
  savePersonalWorkspace,
  createProject,
  renameProject,
  deleteProject,
  selectProject,
  addBlankFileToProject,
  renameFileInProject,
  deleteFileInProject,
  createFolderInProject,
  renameFolderInProject,
  deleteFolderInProject,
  duplicateFileInProject,
  moveFileToFolderInProject,
  upsertWorkspaceFileContentByName,
  reorderOpenTabsInProject,
  updateFileContentInProject,
  openFileTabInProject,
  closeFileTabInProject,
  importFilesIntoProject,
  setProjectLinkedProblem,
  setProjectLinkedWebProblem,
  sanitizeExternalWebProblem
} = store;

test('Default workspace, extensions, file kind & Monaco language detection', () => {
  assert.deepEqual(PERSONAL_WORKSPACE_EXTENSIONS, ['.cpp', '.h', '.hpp', '.inp', '.out', '.txt', '.md']);

  assert.equal(inferPersonalFileKind('main.cpp'), 'cpp');
  assert.equal(inferPersonalFileKind('dsu.h'), 'header');
  assert.equal(inferPersonalFileKind('graph.hpp'), 'header');
  assert.equal(inferPersonalFileKind('test.inp'), 'input');
  assert.equal(inferPersonalFileKind('ans.out'), 'output');
  assert.equal(inferPersonalFileKind('notes.md'), 'markdown');
  assert.equal(inferPersonalFileKind('readme.txt'), 'text');

  assert.equal(getPersonalMonacoLanguage('main.cpp'), 'cpp');
  assert.equal(getPersonalMonacoLanguage('dsu.hpp'), 'cpp');
  assert.equal(getPersonalMonacoLanguage('notes.md'), 'markdown');
  assert.equal(getPersonalMonacoLanguage('test.inp'), 'plaintext');
  assert.equal(getPersonalMonacoLanguage('ans.out'), 'plaintext');
  assert.equal(getPersonalMonacoLanguage('readme.txt'), 'plaintext');

  const def = createDefaultPersonalWorkspace();
  assert.equal(def.projects.length, 1);
  assert.equal(def.projects[0].name, 'C++_Project_1');
  assert.equal(def.projects[0].files.length, 1);
  assert.equal(def.projects[0].files[0].name, 'main.cpp');
  assert.ok(!/mt19937|stress|brute/i.test(def.projects[0].files[0].content), 'Starter file must NOT include stress templates');
  assert.equal(getPersonalWorkspaceStorageKey('stu_42'), 'ccj_personal_cpp_workspace_v1_stu_42');
  assert.equal(getPersonalWorkspaceStorageKey(undefined), 'ccj_personal_cpp_workspace_v1_guest');
});

test('Project CRUD: create (blank main.cpp), rename, select, and last-project delete guard', () => {
  let state = createDefaultPersonalWorkspace();
  const initialProjId = state.activeProjectId;

  // Cannot delete the last remaining project
  const delLast = deleteProject(state, initialProjId);
  assert.ok('error' in delLast);

  // Create second project -> starts with blank main.cpp (content === '')
  const created = createProject(state, 'Graph_HSG');
  assert.ok('state' in created);
  assert.equal(created.createdProject.name, 'Graph_HSG');
  assert.equal(created.createdProject.files.length, 1);
  assert.equal(created.createdProject.files[0].name, 'main.cpp');
  assert.equal(created.createdProject.files[0].content, '', 'New project main.cpp must be 100% blank');
  state = created.state;
  assert.equal(state.activeProjectId, created.createdProject.id);

  // Duplicate project name (case-insensitive) rejected
  const dup = createProject(state, 'graph_hsg');
  assert.ok('error' in dup);

  // Invalid project names rejected
  assert.equal(validatePersonalProjectName('', state.projects).ok, false);
  assert.equal(validatePersonalProjectName('../escape', state.projects).ok, false);
  assert.equal(validatePersonalProjectName('bad/name', state.projects).ok, false);

  // Rename project
  const renamed = renameProject(state, created.createdProject.id, 'DP_Nang_Cao');
  assert.ok('state' in renamed);
  state = renamed.state;
  assert.equal(state.projects.find((p) => p.id === created.createdProject.id)?.name, 'DP_Nang_Cao');

  // Switch project back
  state = selectProject(state, initialProjId);
  assert.equal(state.activeProjectId, initialProjId);

  // Delete second project succeeds cleanly
  const deleted = deleteProject(state, created.createdProject.id);
  assert.ok('state' in deleted);
  assert.equal(deleted.state.projects.length, 1);
});

test('File CRUD: blank file invariant, rename, update, tabs, invalid names, last-file delete guard', () => {
  let state = createDefaultPersonalWorkspace();
  const projId = state.activeProjectId;
  const mainFileId = state.projects[0].files[0].id;

  // Cannot delete last file in project
  const delOnly = deleteFileInProject(state, projId, mainFileId);
  assert.ok('error' in delOnly);

  // Invalid filenames rejected
  for (const bad of ['', '../evil.cpp', 'dir/a.cpp', 'a\\b.cpp', '.hidden.cpp', 'run.exe', 'binary.dll', 'bad space.cpp']) {
    assert.equal(validatePersonalFileName(bad, state.projects[0].files).ok, false, `Should reject ${bad}`);
  }

  // Add blank .cpp, .h, .md, .inp files -> ALL must initialize content === ''
  for (const fname of ['gen.cpp', 'utils.h', 'notes.md', 'test.inp']) {
    const added = addBlankFileToProject(state, projId, fname);
    assert.ok('state' in added, `Should add ${fname}`);
    assert.equal(added.createdFile.content, '', `${fname} must start 100% blank`);
    state = added.state;
    assert.equal(state.projects[0].activeFileId, added.createdFile.id);
  }

  // Duplicate filename rejected
  const dupFile = addBlankFileToProject(state, projId, 'GEN.CPP');
  assert.ok('error' in dupFile);

  // Update file content & rename
  const genFile = state.projects[0].files.find((f) => f.name === 'gen.cpp');
  state = updateFileContentInProject(state, projId, genFile.id, '// my own code');
  assert.equal(state.projects[0].files.find((f) => f.id === genFile.id)?.content, '// my own code');

  const renamed = renameFileInProject(state, projId, genFile.id, 'my_gen.cpp');
  assert.ok('state' in renamed);
  state = renamed.state;
  assert.equal(state.projects[0].files.find((f) => f.id === genFile.id)?.name, 'my_gen.cpp');

  // Close & reopen tabs (cannot close last remaining open tab)
  state = closeFileTabInProject(state, projId, genFile.id);
  assert.ok(!state.projects[0].openTabIds.includes(genFile.id));
  state = openFileTabInProject(state, projId, genFile.id);
  assert.equal(state.projects[0].activeFileId, genFile.id);

  // Delete non-last file succeeds cleanly
  const delGen = deleteFileInProject(state, projId, genFile.id);
  assert.ok('state' in delGen);
  state = delGen.state;
  assert.ok(!state.projects[0].files.some((f) => f.id === genFile.id));
});

test('importFilesIntoProject sanitizes paths, deduplicates names, and enforces extension & size limits', () => {
  const state = createDefaultPersonalWorkspace();
  const projId = state.activeProjectId;

  const oversized = 'x'.repeat(MAX_PERSONAL_FILE_BYTES + 10);
  const res = importFilesIntoProject(state, projId, [
    { name: 'folder/main.cpp', content: 'int main() { return 0; }' },
    { name: 'sub\\helper.hpp', content: '#pragma once\nint add(int a, int b) { return a + b; }' },
    { name: 'bad.exe', content: 'MZ' },
    { name: 'huge.txt', content: oversized }
  ]);

  assert.equal(res.importedCount, 2);
  assert.equal(res.skipped.length, 2);
  const names = res.state.projects[0].files.map((f) => f.name);
  assert.ok(names.includes('main.cpp'));
  assert.ok(names.includes('main_1.cpp'), 'Colliding import filename must deduplicate to main_1.cpp');
  assert.ok(names.includes('helper.hpp'));
});

test('Corrupt localStorage fallback & round-trip persistence', () => {
  const mem = new Map();
  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); }
    }
  };

  try {
    const key = getPersonalWorkspaceStorageKey('student_1');
    mem.set(key, '{not-valid-json');
    const recovered = loadPersonalWorkspace('student_1');
    assert.equal(recovered.projects.length, 1);
    assert.equal(recovered.projects[0].name, 'C++_Project_1');

    // Corrupt structure with missing active IDs & invalid file extension
    const sanitized = sanitizePersonalWorkspaceState({
      activeProjectId: 'missing_proj',
      projects: [
        {
          id: 'p1',
          name: 'Valid_Proj',
          files: [
            { id: 'f_bad', name: '../evil.exe', content: 'bad' },
            { id: 'f_ok', name: 'solve.cpp', content: 'int x = 1;' }
          ],
          openTabIds: ['nonexistent'],
          activeFileId: 'nonexistent'
        }
      ]
    });
    assert.equal(sanitized.activeProjectId, 'p1');
    assert.equal(sanitized.projects[0].files.length, 1);
    assert.equal(sanitized.projects[0].files[0].name, 'solve.cpp');
    assert.equal(sanitized.projects[0].activeFileId, 'f_ok');
    assert.deepEqual(sanitized.projects[0].openTabIds, ['f_ok']);

    // Save & reload round-trip
    const saveRes = savePersonalWorkspace('student_1', sanitized);
    assert.equal(saveRes.ok, true);
    assert.equal(saveRes.quotaExceeded, false);
    const reloaded = loadPersonalWorkspace('student_1');
    assert.equal(reloaded.projects[0].name, 'Valid_Proj');
    assert.equal(reloaded.projects[0].files[0].content, 'int x = 1;');
  } finally {
    globalThis.window = prevWindow;
  }
});

test('2TB-ready client limits & graceful QuotaExceededError handling in savePersonalWorkspace', () => {
  assert.equal(MAX_PERSONAL_PROJECTS, 100);
  assert.equal(MAX_PERSONAL_FILES_PER_PROJECT, 100);
  assert.equal(MAX_PERSONAL_FILE_BYTES, 5 * 1024 * 1024);

  const domQuotaErr = Object.assign(new Error('Storage quota exceeded'), { name: 'QuotaExceededError' });
  const firefoxQuotaErr = Object.assign(new Error('Quota reached'), { name: 'NS_ERROR_DOM_QUOTA_REACHED' });
  const legacyCodeErr = Object.assign(new Error('Code 22'), { code: 22 });
  assert.equal(isQuotaExceededError(domQuotaErr), true);
  assert.equal(isQuotaExceededError(firefoxQuotaErr), true);
  assert.equal(isQuotaExceededError(legacyCodeErr), true);
  assert.equal(isQuotaExceededError(new Error('Generic error')), false);
  assert.equal(isQuotaExceededError(null), false);

  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: () => null,
      setItem: () => {
        throw domQuotaErr;
      }
    }
  };
  try {
    const state = createDefaultPersonalWorkspace();
    const res = savePersonalWorkspace('student_quota_test', state);
    assert.equal(res.ok, false);
    assert.equal(res.quotaExceeded, true);
    assert.ok(typeof res.error === 'string' && res.error.length > 0);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('Nested folders CRUD, DP/main.cpp + Graph/main.cpp coexistence, traversal rejection & duplicateFileInProject', () => {
  // Folder path validation
  assert.equal(sanitizeFolderPath('').ok, true);
  assert.equal(sanitizeFolderPath('').folder, '');
  assert.equal(sanitizeFolderPath('DP/Knapsack').ok, true);
  assert.equal(sanitizeFolderPath('DP/Knapsack').folder, 'DP/Knapsack');
  for (const bad of ['../escape', 'DP\\Sub', 'C:drive', '/leading', 'trailing/', 'a//b', '.hidden', 'a/b/c/d/e/f/g']) {
    assert.equal(sanitizeFolderPath(bad).ok, false, `Should reject invalid folder "${bad}"`);
  }

  let state = createDefaultPersonalWorkspace();
  const projId = state.activeProjectId;

  // Create folders DP & Graph
  const f1 = createFolderInProject(state, projId, 'DP');
  assert.ok('state' in f1);
  state = f1.state;
  const f2 = createFolderInProject(state, projId, 'Graph');
  assert.ok('state' in f2);
  state = f2.state;

  // Duplicate folder rejected
  assert.ok('error' in createFolderInProject(state, projId, 'dp'));

  // DP/main.cpp and Graph/main.cpp coexist cleanly alongside root main.cpp!
  const dpMain = addBlankFileToProject(state, projId, 'main.cpp', 'DP');
  assert.ok('state' in dpMain);
  assert.equal(dpMain.createdFile.folder, 'DP');
  assert.equal(getDisplayFilePath(dpMain.createdFile), 'DP/main.cpp');
  state = dpMain.state;

  const graphMain = addBlankFileToProject(state, projId, 'main.cpp', 'Graph');
  assert.ok('state' in graphMain);
  assert.equal(graphMain.createdFile.folder, 'Graph');
  state = graphMain.state;

  // Duplicate main.cpp in the SAME folder DP is rejected
  assert.ok('error' in addBlankFileToProject(state, projId, 'MAIN.CPP', 'DP'));

  // Duplicate file creates main_copy.cpp inside DP
  state = updateFileContentInProject(state, projId, dpMain.createdFile.id, '// dp logic');
  const dupRes = duplicateFileInProject(state, projId, dpMain.createdFile.id);
  assert.ok('state' in dupRes);
  assert.equal(dupRes.createdFile.name, 'main_copy.cpp');
  assert.equal(dupRes.createdFile.folder, 'DP');
  assert.equal(dupRes.createdFile.content, '// dp logic');
  state = dupRes.state;

  // Rename folder DP -> DynamicProgramming updates nested files & folders[]
  const renFolder = renameFolderInProject(state, projId, 'DP', 'DynamicProgramming');
  assert.ok('state' in renFolder);
  state = renFolder.state;
  const projAfterRen = state.projects[0];
  assert.ok(projAfterRen.folders.includes('DynamicProgramming'));
  assert.ok(!projAfterRen.folders.includes('DP'));
  assert.equal(projAfterRen.files.find((f) => f.id === dpMain.createdFile.id)?.folder, 'DynamicProgramming');
  assert.equal(projAfterRen.files.find((f) => f.id === dupRes.createdFile.id)?.folder, 'DynamicProgramming');

  // Sanitization preserves folders & nested files
  const sanitized = sanitizePersonalWorkspaceState(state);
  assert.ok(sanitized.projects[0].folders.includes('DynamicProgramming'));
  assert.equal(sanitized.projects[0].files.filter((f) => f.name === 'main.cpp').length, 3);

  // Delete folder DynamicProgramming removes its files cleanly while keeping root & Graph files
  const delFolder = deleteFolderInProject(state, projId, 'DynamicProgramming');
  assert.ok('state' in delFolder);
  state = delFolder.state;
  assert.ok(!state.projects[0].files.some((f) => f.folder === 'DynamicProgramming'));
  assert.ok(state.projects[0].files.some((f) => f.folder === 'Graph'));
});

test('moveFileToFolderInProject, upsertWorkspaceFileContentByName (update & auto-create), and reorderOpenTabsInProject', () => {
  let state = createDefaultPersonalWorkspace();
  const projId = state.activeProjectId;

  const dpFolder = createFolderInProject(state, projId, 'DP');
  assert.ok('state' in dpFolder);
  state = dpFolder.state;

  const extra = addBlankFileToProject(state, projId, 'helper.cpp');
  assert.ok('state' in extra);
  state = extra.state;
  const third = addBlankFileToProject(state, projId, 'notes.md');
  assert.ok('state' in third);
  state = third.state;

  // 1. reorderOpenTabsInProject moves dragged tab cleanly
  const initialTabs = state.projects[0].openTabIds;
  assert.equal(initialTabs.length, 3);
  state = reorderOpenTabsInProject(state, projId, initialTabs[2], initialTabs[0]);
  assert.deepEqual(state.projects[0].openTabIds, [initialTabs[2], initialTabs[0], initialTabs[1]]);
  // No-op when dragged === target or unknown id
  assert.deepEqual(
    reorderOpenTabsInProject(state, projId, initialTabs[0], initialTabs[0]).projects[0].openTabIds,
    state.projects[0].openTabIds
  );

  // 2. moveFileToFolderInProject moves helper.cpp into DP, preserving content & active tab
  state = updateFileContentInProject(state, projId, extra.createdFile.id, '// helper');
  const moved = moveFileToFolderInProject(state, projId, extra.createdFile.id, 'DP');
  assert.ok('state' in moved);
  assert.equal(moved.file.folder, 'DP');
  assert.equal(moved.file.content, '// helper');
  state = moved.state;

  // Rejects traversal folder & rejects duplicate name in destination
  assert.ok('error' in moveFileToFolderInProject(state, projId, extra.createdFile.id, '../evil'));
  const dpDup = addBlankFileToProject(state, projId, 'helper.cpp', '');
  assert.ok('state' in dpDup);
  state = dpDup.state;
  assert.ok('error' in moveFileToFolderInProject(state, projId, dpDup.createdFile.id, 'DP'));

  // Move back to root ('') clears folder property
  const backRoot = moveFileToFolderInProject(state, projId, extra.createdFile.id, 'Graph');
  assert.ok('state' in backRoot);
  assert.ok(backRoot.state.projects[0].folders.includes('Graph'));
  state = backRoot.state;

  // 3. upsertWorkspaceFileContentByName: auto-create when missing, then update case-insensitively
  const upCreate = upsertWorkspaceFileContentByName(state, projId, 'BAI1.OUT', '100\n', '');
  assert.ok('state' in upCreate);
  assert.equal(upCreate.created, true);
  assert.equal(upCreate.file.name, 'BAI1.OUT');
  assert.equal(upCreate.file.content, '100\n');
  state = upCreate.state;

  const upUpdate = upsertWorkspaceFileContentByName(state, projId, 'bai1.out', '250\n', '');
  assert.ok('state' in upUpdate);
  assert.equal(upUpdate.created, false);
  assert.equal(upUpdate.file.id, upCreate.file.id);
  assert.equal(upUpdate.file.content, '250\n');
  state = upUpdate.state;
  assert.equal(state.projects[0].files.filter((f) => f.name.toLowerCase() === 'bai1.out').length, 1);
});

test('setProjectLinkedWebProblem, round-trip persistence/sanitization & mutual exclusion with linkedProblemId', () => {
  let state = createDefaultPersonalWorkspace();
  const projId = state.activeProjectId;

  const sampleWebProblem = {
    source: 'web',
    platform: 'codeforces',
    platformLabel: 'Codeforces',
    url: 'https://codeforces.com/problemset/problem/1950/A',
    submitUrl: 'https://codeforces.com/problemset/submit/1950/A',
    code: '1950A',
    title: 'Stair, Peak, or Neither?',
    group: 'Codeforces Round 937 (Div. 4)',
    timeLimit: 1000,
    memoryLimit: 256,
    inputFile: '../evil.inp',
    outputFile: 'SUMSEQ.OUT',
    description: 'Determine whether $a < b < c$ or $a < b > c$.',
    samples: [
      { input: '3\n1 2 3\n3 2 1\n1 5 3\n', output: 'STAIR\nNONE\nPEAK\n' }
    ],
    cfMeta: { contestId: '1950', index: 'A' },
    importedAt: 1732400000000
  };

  // 1. Attach internal problem first, then attach Web OJ problem -> internal linkedProblemId clears
  state = setProjectLinkedProblem(state, projId, 'prob_internal_1');
  assert.equal(state.projects[0].linkedProblemId, 'prob_internal_1');
  assert.equal(state.projects[0].linkedWebProblem || null, null);

  state = setProjectLinkedWebProblem(state, projId, sampleWebProblem);
  assert.equal(state.projects[0].linkedProblemId, null, 'Attaching Web OJ problem must clear linkedProblemId');
  assert.ok(state.projects[0].linkedWebProblem);
  assert.equal(state.projects[0].linkedWebProblem.code, '1950A');
  assert.equal(state.projects[0].linkedWebProblem.inputFile, undefined, 'Traversal inputFile must be stripped');
  assert.equal(state.projects[0].linkedWebProblem.outputFile, 'SUMSEQ.OUT');
  assert.deepEqual(state.projects[0].linkedWebProblem.cfMeta, { contestId: '1950', index: 'A' });

  // 2. Round-trip persistence & normalization through localStorage
  const mem = new Map();
  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); }
    }
  };
  try {
    const saveRes = savePersonalWorkspace('student_web_oj', state);
    assert.equal(saveRes.ok, true);
    const reloaded = loadPersonalWorkspace('student_web_oj');
    assert.equal(reloaded.projects[0].linkedProblemId, null);
    assert.equal(reloaded.projects[0].linkedWebProblem?.platform, 'codeforces');
    assert.equal(reloaded.projects[0].linkedWebProblem?.title, 'Stair, Peak, or Neither?');
    assert.equal(reloaded.projects[0].linkedWebProblem?.samples.length, 1);
  } finally {
    globalThis.window = prevWindow;
  }

  // 3. Attaching an internal problem clears linkedWebProblem (clean mutual exclusion)
  state = setProjectLinkedProblem(state, projId, 'prob_internal_2');
  assert.equal(state.projects[0].linkedProblemId, 'prob_internal_2');
  assert.equal(state.projects[0].linkedWebProblem, null, 'Attaching internal problem must clear linkedWebProblem');

  // 4. Rejects malformed linkedWebProblem payloads cleanly
  assert.equal(sanitizeExternalWebProblem(null), null);
  assert.equal(sanitizeExternalWebProblem({ ...sampleWebProblem, source: 'internal' }), null);
  assert.equal(sanitizeExternalWebProblem({ ...sampleWebProblem, title: '   ' }), null);
  assert.equal(sanitizeExternalWebProblem({ ...sampleWebProblem, url: 'javascript:alert(1)' }), null);
  assert.equal(sanitizeExternalWebProblem({ ...sampleWebProblem, submitUrl: 'file:///etc/passwd' }), null);
  assert.equal(sanitizeExternalWebProblem({ ...sampleWebProblem, samples: 'not-array' }), null);
});

test('Multi-format language detection and preserveFolders nested hierarchy import', () => {
  assert.equal(getPersonalMonacoLanguage('solve.py'), 'python');
  assert.equal(getPersonalMonacoLanguage('app.tsx'), 'typescript');
  assert.equal(getPersonalMonacoLanguage('index.js'), 'javascript');
  assert.equal(getPersonalMonacoLanguage('Main.java'), 'java');
  assert.equal(getPersonalMonacoLanguage('solution.pas'), 'pascal');
  assert.equal(getPersonalMonacoLanguage('config.json'), 'json');
  assert.equal(getPersonalMonacoLanguage('page.html'), 'html');
  assert.equal(getPersonalMonacoLanguage('style.css'), 'css');

  const state = createDefaultPersonalWorkspace();
  const projId = state.activeProjectId;

  const res = importFilesIntoProject(
    state,
    projId,
    [
      { name: 'solve.py', folder: 'src/day1', content: 'print(42)' },
      { name: 'sample.in', folder: 'tests', content: '5\n1 2 3 4 5\n' },
      { name: 'config.json', folder: '', content: '{"ok":true}' },
      { name: 'virus.exe', folder: 'bin', content: 'MZ' },
    ],
    { preserveFolders: true }
  );

  assert.equal(res.importedCount, 3);
  assert.equal(res.skipped.length, 1);

  const proj = res.state.projects[0];
  assert.ok((proj.folders || []).includes('src'));
  assert.ok((proj.folders || []).includes('src/day1'));
  assert.ok((proj.folders || []).includes('tests'));

  const pyFile = proj.files.find((f) => f.name === 'solve.py');
  const inFile = proj.files.find((f) => f.name === 'sample.in');
  const jsonFile = proj.files.find((f) => f.name === 'config.json');
  assert.equal(pyFile?.folder, 'src/day1');
  assert.equal(inFile?.folder, 'tests');
  assert.equal(jsonFile?.folder, undefined);
});
