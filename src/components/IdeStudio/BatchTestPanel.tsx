import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FilePlus2,
  Loader2,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import '../../styles/ide-studio.css';

export interface BatchTestPanelProps {
  serverUrl: string;
  projectFiles: Array<{ id: string; name: string; content: string }>;
  activeCppFile: { id: string; name: string; content: string } | null;
  extraHeaders: Array<{ name: string; content: string }>;
  onCreateBlankTestPair?: (
    baseName: string,
    inputContent?: string,
    expectedContent?: string
  ) => void;
  onOpenFileByName?: (fileName: string) => void;
  onDiagnostics?: (diagnostics: any[], rawOutput: string) => void;
}

interface DiscoveredTestItem {
  id: string;
  name: string;
  source: 'project' | 'inline';
  inputFileName?: string;
  expectedFileName?: string;
  input: string;
  expectedOutput?: string;
}

interface InlineCustomTest {
  id: string;
  name: string;
  input: string;
  expectedOutput: string;
}

interface BatchRunResultItem {
  id: string;
  name: string;
  status: 'AC' | 'WA' | 'TLE' | 'MLE' | 'RE' | 'RAN' | string;
  timeMs: number | null;
  actualOutput: string;
  expectedOutput?: string;
  diffLine?: number | null;
  actualLine?: string;
  expectedLine?: string;
  stderr?: string;
  error?: string;
}

interface BatchRunResponse {
  compileOk: boolean;
  compileError?: string;
  diagnostics?: any[];
  compileTimeMs?: number | null;
  passed: number;
  total: number;
  results: BatchRunResultItem[];
}

const MAX_BATCH_TESTS = 25;

function getStem(fileName: string): { stem: string; ext: string } {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0) return { stem: fileName, ext: '' };
  return { stem: fileName.slice(0, dot), ext: fileName.slice(dot).toLowerCase() };
}

function getNextTestPairBaseName(files: Array<{ name: string }>): string {
  const lowerSet = new Set(files.map((f) => f.name.toLowerCase()));
  for (let i = 1; i <= 99; i++) {
    const base = `test${i}`;
    if (!lowerSet.has(`${base}.inp`) && !lowerSet.has(`${base}.out`) && !lowerSet.has(`${base}.ans`)) {
      return base;
    }
  }
  return `test_${Date.now().toString(36).slice(-3)}`;
}

export const BatchTestPanel: React.FC<BatchTestPanelProps> = ({
  serverUrl,
  projectFiles,
  activeCppFile,
  extraHeaders,
  onCreateBlankTestPair,
  onOpenFileByName,
  onDiagnostics,
}) => {
  const [inlineTests, setInlineTests] = useState<InlineCustomTest[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [batchResponse, setBatchResponse] = useState<BatchRunResponse | null>(null);
  const [selectedDiffId, setSelectedDiffId] = useState<string | null>(null);

  // Auto-discover paired <stem>.inp + <stem>.ans/.out AND unpaired <stem>.inp files
  const projectDiscoveredTests = useMemo<DiscoveredTestItem[]>(() => {
    const inpFiles: Array<{ id: string; name: string; stem: string; content: string }> = [];
    const expectedByStem = new Map<string, { name: string; ext: string; content: string }>();

    for (const f of projectFiles) {
      const { stem, ext } = getStem(f.name);
      const stemKey = stem.toLowerCase();
      if (ext === '.inp') {
        inpFiles.push({ id: f.id, name: f.name, stem, content: f.content });
      } else if (ext === '.ans' || ext === '.out') {
        const existing = expectedByStem.get(stemKey);
        // Prefer .ans over .out when both exist for the same stem
        if (!existing || ext === '.ans') {
          expectedByStem.set(stemKey, { name: f.name, ext, content: f.content });
        }
      }
    }

    inpFiles.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

    return inpFiles.map((inp) => {
      const exp = expectedByStem.get(inp.stem.toLowerCase());
      return {
        id: `proj_${inp.id}`,
        name: inp.stem,
        source: 'project',
        inputFileName: inp.name,
        expectedFileName: exp?.name,
        input: inp.content,
        expectedOutput: exp ? exp.content : undefined,
      };
    });
  }, [projectFiles]);

  const allTests = useMemo<DiscoveredTestItem[]>(() => {
    const customMapped: DiscoveredTestItem[] = inlineTests.map((t) => ({
      id: t.id,
      name: t.name,
      source: 'inline',
      input: t.input,
      expectedOutput: t.expectedOutput.length > 0 ? t.expectedOutput : undefined,
    }));
    return [...projectDiscoveredTests, ...customMapped];
  }, [projectDiscoveredTests, inlineTests]);

  const resultById = useMemo(() => {
    const map = new Map<string, BatchRunResultItem>();
    if (batchResponse?.results) {
      for (const r of batchResponse.results) {
        map.set(r.id, r);
      }
    }
    return map;
  }, [batchResponse]);

  const handleAddInlineTest = () => {
    const idx = inlineTests.length + 1;
    setInlineTests((prev) => [
      ...prev,
      {
        id: `inline_${Date.now().toString(36)}_${idx}`,
        name: `custom_${idx}`,
        input: '',
        expectedOutput: '',
      },
    ]);
  };

  const handleUpdateInlineTest = (
    id: string,
    field: 'name' | 'input' | 'expectedOutput',
    value: string
  ) => {
    setInlineTests((prev) => prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)));
  };

  const handleDeleteInlineTest = (id: string) => {
    setInlineTests((prev) => prev.filter((t) => t.id !== id));
    if (selectedDiffId === id) setSelectedDiffId(null);
  };

  const handleCreateProjectPair = () => {
    if (!onCreateBlankTestPair) return;
    const base = getNextTestPairBaseName(projectFiles);
    onCreateBlankTestPair(base, '', '');
  };

  const handleRunAll = async () => {
    if (isRunning) return;
    if (!activeCppFile || !activeCppFile.content.trim()) {
      setRunError('Vui lòng mở một tệp .cpp có mã nguồn trước khi chạy bộ test.');
      return;
    }
    if (allTests.length === 0) {
      setRunError('Chưa có test case nào — hãy tạo cặp .inp/.out hoặc thêm test nhanh.');
      return;
    }

    const cappedTests = allTests.slice(0, MAX_BATCH_TESTS);
    setIsRunning(true);
    setRunError(null);
    setBatchResponse(null);
    setSelectedDiffId(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/workspace/batch-run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: activeCppFile.content,
          fileName: activeCppFile.name,
          extraHeaders,
          tests: cappedTests.map((t) => ({
            id: t.id,
            name: t.name,
            input: t.input,
            expectedOutput: t.expectedOutput !== undefined && t.expectedOutput !== '' ? t.expectedOutput : undefined,
          })),
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data || typeof data !== 'object') {
        setRunError(data?.error || data?.message || `Lỗi máy chủ (${res.status})`);
        return;
      }

      const normalizedResults: BatchRunResultItem[] = Array.isArray(data.results)
        ? data.results.map((r: any, idx: number) => ({
            id: String(r.id ?? cappedTests[idx]?.id ?? idx),
            name: String(r.name ?? cappedTests[idx]?.name ?? `Test ${idx + 1}`),
            status: String(r.status || 'RAN'),
            timeMs:
              typeof r.timeMs === 'number'
                ? r.timeMs
                : typeof r.time === 'number'
                  ? r.time
                  : null,
            actualOutput: String(r.actualOutput ?? r.output ?? ''),
            expectedOutput:
              r.expectedOutput !== undefined
                ? String(r.expectedOutput)
                : cappedTests[idx]?.expectedOutput,
            diffLine: typeof r.diffLine === 'number' ? r.diffLine : null,
            actualLine: typeof r.actualLine === 'string' ? r.actualLine : undefined,
            expectedLine: typeof r.expectedLine === 'string' ? r.expectedLine : undefined,
            stderr: typeof r.stderr === 'string' ? r.stderr : undefined,
            error: typeof r.error === 'string' ? r.error : undefined,
          }))
        : [];

      const parsed: BatchRunResponse = {
        compileOk: Boolean(data.compileOk),
        compileError: typeof data.compileError === 'string' ? data.compileError : undefined,
        diagnostics: Array.isArray(data.diagnostics) ? data.diagnostics : [],
        compileTimeMs: typeof data.compileTimeMs === 'number' ? data.compileTimeMs : null,
        passed: typeof data.passed === 'number' ? data.passed : 0,
        total: typeof data.total === 'number' ? data.total : cappedTests.length,
        results: normalizedResults,
      };

      setBatchResponse(parsed);

      if (!parsed.compileOk) {
        onDiagnostics?.(parsed.diagnostics || [], parsed.compileError || '');
      } else {
        onDiagnostics?.([], '');
        const firstFail = normalizedResults.find(
          (r) => r.status === 'WA' || r.status === 'RE' || r.status === 'TLE'
        );
        if (firstFail) {
          setSelectedDiffId(firstFail.id);
        }
      }
    } catch (err: any) {
      setRunError('Không thể kết nối máy chủ chạy batch test: ' + (err?.message || String(err)));
    } finally {
      setIsRunning(false);
    }
  };

  const selectedResult = selectedDiffId ? resultById.get(selectedDiffId) || null : null;
  const runnableCount = Math.min(allTests.length, MAX_BATCH_TESTS);

  const renderDiffColumn = (
    title: string,
    text: string,
    diffLine: number | null | undefined,
    tone: 'expected' | 'actual'
  ) => {
    const lines = text ? text.replace(/\r\n/g, '\n').split('\n') : [''];
    return (
      <div className="ide-batch-diff-col">
        <div className="ide-batch-diff-col-head">{title}</div>
        <div className="ide-batch-diff-code">
          {lines.map((line, i) => {
            const lineNum = i + 1;
            const isDiff = typeof diffLine === 'number' && diffLine === lineNum;
            return (
              <div
                key={lineNum}
                className={`ide-batch-diff-line ${isDiff ? `is-diff-${tone}` : ''}`}
              >
                <span className="ide-batch-diff-ln">{lineNum}</span>
                <span className="ide-batch-diff-text">{line.length > 0 ? line : ' '}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="ide-batch-root" data-testid="workspace-batch-test-panel">
      {/* Top Action Bar */}
      <div className="ide-batch-toolbar">
        <div className="ide-batch-toolbar-left">
          <button
            type="button"
            data-testid="btn-batch-run-all"
            className="ide-chrome-cta-run ide-batch-run-btn"
            disabled={isRunning || !activeCppFile || runnableCount === 0}
            onClick={() => void handleRunAll()}
            title={
              activeCppFile
                ? `Biên dịch 1 lần ${activeCppFile.name} và chạy ${runnableCount} test`
                : 'Cần mở 1 tệp .cpp'
            }
          >
            {isRunning ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
            <span>Chạy tất cả ({runnableCount} test)</span>
          </button>

          {onCreateBlankTestPair && (
            <button
              type="button"
              data-testid="btn-batch-create-pair"
              className="ide-tool-btn"
              onClick={handleCreateProjectPair}
            >
              <FilePlus2 size={12} />
              <span>+ Tạo cặp testN.inp / .out</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-batch-add-inline"
            className="ide-tool-btn"
            onClick={handleAddInlineTest}
          >
            <Plus size={12} />
            <span>Test nhanh</span>
          </button>
        </div>

        {/* Summary Metrics Bar */}
        {batchResponse && batchResponse.compileOk && (
          <div className="ide-batch-summary" data-testid="batch-run-summary">
            <span
              className={`ide-batch-verdict-pill ${
                batchResponse.passed === batchResponse.total && batchResponse.total > 0
                  ? 'v-ac'
                  : 'v-ran'
              }`}
            >
              <CheckCircle2 size={12} />
              <span>
                AC: {batchResponse.passed}/{batchResponse.total}
              </span>
            </span>
            {batchResponse.compileTimeMs != null && (
              <span className="ide-batch-compile-meta">
                <Clock size={11} /> Compile: {Math.round(batchResponse.compileTimeMs)}ms
              </span>
            )}
          </div>
        )}
      </div>

      {/* Compile Error or Transport Error Banner */}
      {runError && (
        <div className="ide-batch-error-banner" role="alert">
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          <span>{runError}</span>
        </div>
      )}

      {batchResponse && !batchResponse.compileOk && (
        <div className="ide-batch-error-banner" data-testid="batch-compile-error" role="alert">
          <AlertCircle size={14} style={{ flexShrink: 0 }} />
          <div>
            <strong>Lỗi biên dịch ({activeCppFile?.name}):</strong>{' '}
            {batchResponse.compileError
              ? batchResponse.compileError.split('\n')[0]
              : 'Kiểm tra tab Build messages để xem chi tiết.'}
          </div>
        </div>
      )}

      {/* Main Split: Test Table + Optional Side-by-Side Diff */}
      <div className="ide-batch-body">
        {allTests.length === 0 ? (
          <div className="ide-batch-empty">
            Chưa phát hiện tệp <code>.inp</code> / <code>.out</code> nào trong Project. Bấm{' '}
            <strong>+ Tạo cặp testN.inp / .out</strong> hoặc <strong>+ Test nhanh</strong> để chạy
            hàng loạt chỉ với 1 lần biên dịch!
          </div>
        ) : (
          <div className="ide-batch-table-wrap">
            <table className="ide-batch-table">
              <thead>
                <tr>
                  <th>Test Case</th>
                  <th>Nguồn tệp</th>
                  <th>Kết quả</th>
                  <th>Thời gian</th>
                  <th style={{ width: '48px' }} />
                </tr>
              </thead>
              <tbody>
                {allTests.map((t) => {
                  const res = resultById.get(t.id);
                  const isSelected = selectedDiffId === t.id;
                  const statusKey = (res?.status || '').toLowerCase();
                  return (
                    <React.Fragment key={t.id}>
                      <tr
                        data-testid={`batch-row-${t.name}`}
                        className={`ide-batch-row ${res ? 'is-clickable' : ''} ${
                          isSelected ? 'is-selected' : ''
                        }`}
                        onClick={() => {
                          if (res) {
                            setSelectedDiffId((prev) => (prev === t.id ? null : t.id));
                          }
                        }}
                      >
                        <td className="ide-batch-cell-name">{t.name}</td>
                        <td>
                          {t.source === 'project' ? (
                            <div className="ide-batch-file-chips">
                              {t.inputFileName && (
                                <button
                                  type="button"
                                  className="ide-batch-file-link"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenFileByName?.(t.inputFileName!);
                                  }}
                                >
                                  {t.inputFileName}
                                </button>
                              )}
                              {t.expectedFileName ? (
                                <button
                                  type="button"
                                  className="ide-batch-file-link"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onOpenFileByName?.(t.expectedFileName!);
                                  }}
                                >
                                  {t.expectedFileName}
                                </button>
                              ) : (
                                <span className="ide-batch-muted-pill">Chỉ chạy (chưa có .out)</span>
                              )}
                            </div>
                          ) : (
                            <span className="ide-batch-muted-pill">Test nhanh (bộ nhớ)</span>
                          )}
                        </td>
                        <td>
                          {res ? (
                            <span className={`ide-batch-verdict-pill v-${statusKey}`}>
                              {res.status}
                              {res.status === 'WA' && res.diffLine ? ` (dòng ${res.diffLine})` : ''}
                            </span>
                          ) : (
                            <span className="ide-batch-muted-pill">Chờ chạy</span>
                          )}
                        </td>
                        <td className="ide-batch-cell-time">
                          {res && res.timeMs !== null ? `${res.timeMs} ms` : '—'}
                        </td>
                        <td>
                          {t.source === 'inline' && (
                            <button
                              type="button"
                              className="ide-sidebar-icon-btn danger"
                              title="Xóa test nhanh"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteInlineTest(t.id);
                              }}
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </td>
                      </tr>

                      {/* Editable Inline Custom Test Row */}
                      {t.source === 'inline' && (
                        <tr className="ide-batch-inline-editor-row">
                          <td colSpan={5}>
                            <div className="ide-batch-inline-grid">
                              <label className="ide-batch-inline-field">
                                <span>Input ({t.name})</span>
                                <textarea
                                  rows={2}
                                  value={t.input}
                                  placeholder="Dữ liệu đầu vào..."
                                  onChange={(e) =>
                                    handleUpdateInlineTest(t.id, 'input', e.target.value)
                                  }
                                />
                              </label>
                              <label className="ide-batch-inline-field">
                                <span>Expected Output (để trống nếu chỉ muốn chạy)</span>
                                <textarea
                                  rows={2}
                                  value={t.expectedOutput || ''}
                                  placeholder="Kết quả mong đợi..."
                                  onChange={(e) =>
                                    handleUpdateInlineTest(t.id, 'expectedOutput', e.target.value)
                                  }
                                />
                              </label>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Side-by-Side Diff Inspector when a result row is clicked */}
        {selectedResult && (
          <div className="ide-batch-diff-box" data-testid="batch-diff-viewer">
            <div className="ide-batch-diff-head">
              <span>
                So sánh kết quả: <strong>{selectedResult.name}</strong> ({selectedResult.status}
                {selectedResult.diffLine ? ` · khác tại dòng ${selectedResult.diffLine}` : ''})
              </span>
              <button
                type="button"
                className="ide-sidebar-icon-btn"
                aria-label="Đóng bảng so sánh"
                onClick={() => setSelectedDiffId(null)}
              >
                <X size={13} />
              </button>
            </div>
            {(selectedResult.stderr || selectedResult.error) && (
              <div className="ide-batch-diff-stderr">
                {selectedResult.error || selectedResult.stderr}
              </div>
            )}
            <div className="ide-batch-diff-grid">
              {renderDiffColumn(
                'Expected Output',
                selectedResult.expectedOutput || '(Không có tệp đáp án)',
                selectedResult.diffLine,
                'expected'
              )}
              {renderDiffColumn(
                'Actual Output',
                selectedResult.actualOutput || '(Trống)',
                selectedResult.diffLine,
                'actual'
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default BatchTestPanel;
