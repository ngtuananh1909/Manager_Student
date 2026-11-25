/**
 * ChauCao IDE Zero-GDB C++17 Step-by-Step Algorithm Simulator Panel
 * Visualizes execution trace: Call Stack, Watch Expressions, Local Variables,
 * 1D Arrays with Auto-Pointer Detection (l/r/mid/i/j/...), 2D DP Grids,
 * and accumulated stdout/cerr deltas.
 * Pure semantic CSS (.cc-sim-*), zero Tailwind, zero pre-filled solution templates.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Eye,
  FastForward,
  Layers,
  Loader2,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Terminal,
  X
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import '../../styles/ide-studio.css';

export interface SimulationStepDto {
  stepIndex: number;
  line: number;
  funcName: string;
  callDepth: number;
  callStack: string[];
  locals: Record<string, string | number | boolean>;
  changedLocals: string[];
  arrays1D: Record<
    string,
    { values: Array<string | number>; totalLength: number; changedIndices: number[] }
  >;
  grids2D: Record<
    string,
    { rows: Array<Array<string | number>>; totalRows: number; totalCols: number; changedCells: Array<[number, number]> }
  >;
  watches: Record<string, string>;
  stdoutDelta: string;
  cerrDelta: string;
}

export interface SimulationResponseDto {
  status: 'OK' | 'CE' | 'RE' | 'TLE' | 'MLE' | 'INFRASTRUCTURE_ERROR' | 'ERROR' | string;
  steps: SimulationStepDto[];
  totalSteps?: number;
  truncated?: boolean;
  maxSteps?: number;
  hint?: string;
  errorLine?: number;
  errorMessage?: string;
  error?: string;
  compileError?: string;
  compileTimeMs?: number;
  timeMs?: number;
  diagnostics?: any[];
  rawOutput?: string;
  stdout?: string;
  stderr?: string;
  watchWarning?: string;
  detectedFreopen?: { inputFile: string; outputFile: string } | null;
}

export interface ChauCaoSimulatorPanelProps {
  serverUrl: string;
  activeCppFile: { id: string; name: string; content: string } | null;
  extraHeaders: Array<{ name: string; content: string }>;
  defaultInput?: string;
  onActiveStepChange: (
    step: SimulationStepDto | null,
    meta?: { status: string; isErrorStep: boolean }
  ) => void;
  onDiagnostics?: (diagnostics: any[], rawOutput: string) => void;
  onRunningChange?: (running: boolean) => void;
  stepNavRef?: React.MutableRefObject<{ prev: () => void; next: () => void } | null>;
}

const CP_POINTER_NAMES = new Set([
  'i', 'j', 'k', 'l', 'r', 'mid', 'm', 'left', 'right', 'lo', 'hi',
  'u', 'v', 'p', 'q', 'pos', 'idx', 'top', 'front', 'rear', 'cur', 'head', 'tail'
]);

const SPEED_OPTIONS: Array<{ value: 0.5 | 1 | 2; label: string; intervalMs: number }> = [
  { value: 0.5, label: '0.5x', intervalMs: 920 },
  { value: 1, label: '1x', intervalMs: 460 },
  { value: 2, label: '2x', intervalMs: 210 }
];

const MAX_WATCHES = 8;

function parseIntegerScalar(val: string | number | boolean | undefined): number | null {
  if (typeof val === 'number' && Number.isInteger(val)) return val;
  if (typeof val === 'string' && /^-?\d+$/.test(val.trim())) {
    const parsed = Number.parseInt(val.trim(), 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function formatScalarValue(val: string | number | boolean): string {
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  return String(val);
}

function pointerToneIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % 5;
  }
  return Math.abs(hash) % 5;
}

export const ChauCaoSimulatorPanel: React.FC<ChauCaoSimulatorPanelProps> = ({
  serverUrl,
  activeCppFile,
  extraHeaders,
  defaultInput = '',
  onActiveStepChange,
  onDiagnostics,
  onRunningChange,
  stepNavRef
}) => {
  const [simInput, setSimInput] = useState<string>(defaultInput);
  const [showInput, setShowInput] = useState<boolean>(true);
  const [watchExpressions, setWatchExpressions] = useState<string[]>([]);
  const [watchDraft, setWatchDraft] = useState<string>('');
  const [trace, setTrace] = useState<SimulationResponseDto | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [running, setRunning] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const inputDirtyRef = useRef<boolean>(false);
  const onActiveStepChangeRef = useRef(onActiveStepChange);
  onActiveStepChangeRef.current = onActiveStepChange;

  useEffect(() => {
    if (!inputDirtyRef.current) {
      setSimInput(defaultInput || '');
    }
  }, [defaultInput]);

  const steps = trace?.steps ?? [];
  const totalSteps = steps.length;
  const clampedIndex = totalSteps > 0 ? Math.min(Math.max(0, currentIndex), totalSteps - 1) : 0;
  const activeStep: SimulationStepDto | null = totalSteps > 0 ? steps[clampedIndex] : null;
  const isErrorStep = Boolean(
    trace && trace.status === 'RE' && totalSteps > 0 && clampedIndex === totalSteps - 1
  );

  useEffect(() => {
    if (!activeStep || !trace) {
      onActiveStepChangeRef.current(null);
      return;
    }
    onActiveStepChangeRef.current(activeStep, {
      status: trace.status,
      isErrorStep
    });
  }, [activeStep, trace, isErrorStep]);

  // Auto-clear Monaco simulator decorations on unmount
  useEffect(() => {
    return () => {
      onActiveStepChangeRef.current(null);
    };
  }, []);

  const stepPrev = useCallback(() => {
    setIsPlaying(false);
    setCurrentIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const stepNext = useCallback(() => {
    setIsPlaying(false);
    setCurrentIndex((prev) => (totalSteps > 0 ? Math.min(totalSteps - 1, prev + 1) : 0));
  }, [totalSteps]);

  const jumpStart = useCallback(() => {
    setIsPlaying(false);
    setCurrentIndex(0);
  }, []);

  const jumpEnd = useCallback(() => {
    setIsPlaying(false);
    setCurrentIndex(Math.max(0, totalSteps - 1));
  }, [totalSteps]);

  const clearTrace = useCallback(() => {
    setIsPlaying(false);
    setTrace(null);
    setCurrentIndex(0);
    setRequestError(null);
    setShowInput(true);
    onActiveStepChangeRef.current(null);
  }, []);

  useEffect(() => {
    if (!stepNavRef) return;
    stepNavRef.current = { prev: stepPrev, next: stepNext };
    return () => {
      stepNavRef.current = null;
    };
  }, [stepNavRef, stepPrev, stepNext]);

  // Autoplay interval
  useEffect(() => {
    if (!isPlaying || totalSteps <= 1) return;
    if (clampedIndex >= totalSteps - 1) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = SPEED_OPTIONS.find((s) => s.value === speed)?.intervalMs ?? 460;
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => {
        if (prev >= totalSteps - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, speed, totalSteps, clampedIndex]);

  const handleRunSimulate = useCallback(async () => {
    if (!activeCppFile || !activeCppFile.content.trim()) {
      setRequestError('Chưa có mã nguồn C++ trong tệp hiện tại để mô phỏng.');
      return;
    }
    setRunning(true);
    onRunningChange?.(true);
    setIsPlaying(false);
    setRequestError(null);

    try {
      const resp = await apiFetch(`${serverUrl}/api/ide/simulate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: activeCppFile.content,
          input: simInput,
          extraHeaders,
          fileName: activeCppFile.name,
          watchExpressions
        })
      });

      const data: SimulationResponseDto = await resp.json().catch(() => ({
        status: 'ERROR',
        steps: [],
        error: `Lỗi HTTP ${resp.status}`
      }));

      if (!resp.ok && (!data || !data.status)) {
        setRequestError(data?.error || data?.errorMessage || `Máy chủ trả về mã ${resp.status}`);
        setTrace(null);
        return;
      }

      const normalizedSteps = Array.isArray(data.steps) ? data.steps : [];
      const normalizedTrace: SimulationResponseDto = {
        ...data,
        steps: normalizedSteps
      };

      setTrace(normalizedTrace);
      setCurrentIndex(0);

      if (normalizedSteps.length > 0) {
        setShowInput(false);
      }

      if (
        normalizedTrace.status === 'CE' ||
        (Array.isArray(normalizedTrace.diagnostics) && normalizedTrace.diagnostics.length > 0)
      ) {
        onDiagnostics?.(
          normalizedTrace.diagnostics || [],
          normalizedTrace.compileError || normalizedTrace.rawOutput || normalizedTrace.errorMessage || ''
        );
      } else if (normalizedTrace.status === 'OK') {
        onDiagnostics?.([], '');
      }
    } catch (err: any) {
      setRequestError(err?.message || 'Không thể kết nối tới máy chủ mô phỏng.');
    } finally {
      setRunning(false);
      onRunningChange?.(false);
    }
  }, [
    activeCppFile,
    serverUrl,
    simInput,
    extraHeaders,
    watchExpressions,
    onDiagnostics,
    onRunningChange
  ]);

  const handleAddWatch = useCallback(() => {
    const cleaned = watchDraft.trim();
    if (!cleaned || watchExpressions.length >= MAX_WATCHES) return;
    if (!watchExpressions.includes(cleaned)) {
      setWatchExpressions((prev) => [...prev, cleaned]);
    }
    setWatchDraft('');
  }, [watchDraft, watchExpressions]);

  const handleRemoveWatch = useCallback((expr: string) => {
    setWatchExpressions((prev) => prev.filter((item) => item !== expr));
  }, []);

  // Accumulated stdout & cerr up to currentIndex
  const ioStreams = useMemo(() => {
    if (totalSteps === 0) {
      return {
        stdoutBefore: '',
        stdoutDelta: '',
        cerrBefore: '',
        cerrDelta: ''
      };
    }
    let outPrev = '';
    let errPrev = '';
    for (let i = 0; i < clampedIndex; i++) {
      if (steps[i].stdoutDelta) outPrev += steps[i].stdoutDelta;
      if (steps[i].cerrDelta) errPrev += steps[i].cerrDelta;
    }
    const cur = steps[clampedIndex];
    return {
      stdoutBefore: outPrev,
      stdoutDelta: cur?.stdoutDelta || '',
      cerrBefore: errPrev,
      cerrDelta: cur?.cerrDelta || ''
    };
  }, [steps, totalSteps, clampedIndex]);

  // Auto-pointer map for 1D arrays from activeStep.locals
  const pointerLocals = useMemo(() => {
    if (!activeStep?.locals) return [];
    const list: Array<{ name: string; value: number; tone: number }> = [];
    for (const [name, rawVal] of Object.entries(activeStep.locals)) {
      if (!CP_POINTER_NAMES.has(name)) continue;
      const intVal = parseIntegerScalar(rawVal);
      if (intVal !== null && intVal >= 0) {
        list.push({ name, value: intVal, tone: pointerToneIndex(name) });
      }
    }
    return list;
  }, [activeStep]);

  const activeRowI = useMemo(
    () => parseIntegerScalar(activeStep?.locals?.i),
    [activeStep]
  );
  const activeColJ = useMemo(
    () => parseIntegerScalar(activeStep?.locals?.j),
    [activeStep]
  );

  const localEntries = useMemo(
    () => (activeStep?.locals ? Object.entries(activeStep.locals) : []),
    [activeStep]
  );
  const changedLocalSet = useMemo(
    () => new Set(activeStep?.changedLocals || []),
    [activeStep]
  );
  const array1DEntries = useMemo(
    () => (activeStep?.arrays1D ? Object.entries(activeStep.arrays1D) : []),
    [activeStep]
  );
  const grid2DEntries = useMemo(
    () => (activeStep?.grids2D ? Object.entries(activeStep.grids2D) : []),
    [activeStep]
  );

  const crashLine = useMemo(() => {
    if (!trace || trace.status !== 'RE') return null;
    if (typeof trace.errorLine === 'number' && trace.errorLine > 0) return trace.errorLine;
    const lastStep = steps[steps.length - 1];
    return lastStep?.line ?? null;
  }, [trace, steps]);

  return (
    <div className="cc-sim-root" data-testid="chaucao-simulator-panel">
      {/* Compact Top Toolbar */}
      <div className="cc-sim-toolbar">
        <div className="cc-sim-toolbar-left">
          <button
            type="button"
            className="cc-sim-btn-primary"
            data-testid="btn-run-simulate"
            disabled={running || !activeCppFile}
            onClick={handleRunSimulate}
          >
            {running ? <Loader2 size={13} className="cc-sim-spin" /> : <Play size={13} />}
            <span>{running ? 'Đang chạy...' : 'Mô phỏng'}</span>
          </button>

          <button
            type="button"
            className={`cc-sim-btn ${showInput ? 'is-active' : ''}`}
            onClick={() => setShowInput((v) => !v)}
            title="Ẩn/hiện dữ liệu đầu vào (stdin) cho mô phỏng"
          >
            <span>Input</span>
            {showInput ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>

          {trace?.detectedFreopen && (
            <span className="cc-sim-freopen-pill" title="Tự động hỗ trợ freopen trong trình mô phỏng">
              freopen: {trace.detectedFreopen.inputFile || 'stdin'} → {trace.detectedFreopen.outputFile || 'stdout'}
            </span>
          )}
        </div>

        {totalSteps > 0 && (
          <div className="cc-sim-playback">
            <button
              type="button"
              className="cc-sim-icon-btn"
              onClick={jumpStart}
              disabled={clampedIndex === 0}
              title="Về bước đầu tiên"
            >
              <SkipBack size={13} />
            </button>
            <button
              type="button"
              className="cc-sim-icon-btn"
              data-testid="btn-sim-prev"
              onClick={stepPrev}
              disabled={clampedIndex === 0}
              title="Bước lùi (Shift+F10)"
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="cc-sim-icon-btn"
              data-testid="btn-sim-next"
              onClick={stepNext}
              disabled={clampedIndex >= totalSteps - 1}
              title="Bước tiếp (F10)"
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              className={`cc-sim-btn ${isPlaying ? 'is-active' : ''}`}
              data-testid="btn-sim-autoplay"
              onClick={() => {
                if (!isPlaying && clampedIndex >= totalSteps - 1) {
                  setCurrentIndex(0);
                }
                setIsPlaying((p) => !p);
              }}
              title="Tự chạy từng bước"
            >
              {isPlaying ? <Pause size={12} /> : <FastForward size={12} />}
              <span>{isPlaying ? 'Dừng' : 'Tự chạy'}</span>
            </button>

            <div className="cc-sim-speed-group" role="group" aria-label="Tốc độ mô phỏng">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`cc-sim-speed-pill ${speed === opt.value ? 'is-active' : ''}`}
                  onClick={() => setSpeed(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="cc-sim-btn"
              data-testid="btn-sim-jump-end"
              onClick={jumpEnd}
              disabled={clampedIndex >= totalSteps - 1}
              title={trace?.status === 'RE' ? 'Nhảy tới dòng xảy ra lỗi' : 'Nhảy tới bước cuối cùng'}
            >
              <SkipForward size={12} />
              <span>{trace?.status === 'RE' ? 'Tới bước lỗi' : 'Bước cuối'}</span>
            </button>

            <button
              type="button"
              className="cc-sim-btn is-muted"
              onClick={clearTrace}
              title="Tắt mô phỏng và xóa đánh dấu dòng"
            >
              <X size={12} />
              <span>Tắt</span>
            </button>
          </div>
        )}
      </div>

      {/* Step Scrubber Bar */}
      {totalSteps > 0 && activeStep && (
        <div className="cc-sim-scrubber-bar">
          <span className="cc-sim-step-counter">
            Bước <strong>{clampedIndex + 1}</strong> / {totalSteps}
          </span>
          <input
            type="range"
            className="cc-sim-slider"
            data-testid="sim-step-slider"
            min={0}
            max={Math.max(0, totalSteps - 1)}
            value={clampedIndex}
            onChange={(e) => {
              setIsPlaying(false);
              setCurrentIndex(Number(e.target.value));
            }}
            aria-label="Thanh trượt bước thực thi"
          />
          <span className={`cc-sim-line-badge ${isErrorStep ? 'is-error' : ''}`}>
            Dòng {activeStep.line} · {activeStep.funcName}()
          </span>
        </div>
      )}

      {/* Collapsible Input Editor */}
      {showInput && (
        <div className="cc-sim-input-box">
          <div className="cc-sim-input-head">
            <span>Dữ liệu đầu vào (Input) — khuyên dùng test nhỏ (N ≤ 15)</span>
            {activeCppFile && <span className="cc-sim-file-tag">{activeCppFile.name}</span>}
          </div>
          <textarea
            className="cc-sim-input-textarea"
            data-testid="sim-input-textarea"
            rows={3}
            value={simInput}
            onChange={(e) => {
              inputDirtyRef.current = true;
              setSimInput(e.target.value);
            }}
            placeholder="Nhập input nhỏ để xem từng bước chạy thuật toán..."
            spellCheck={false}
          />
        </div>
      )}

      {/* Status Banners */}
      {requestError && (
        <div className="cc-sim-banner is-error">
          <AlertTriangle size={14} />
          <span>{requestError}</span>
        </div>
      )}

      {trace?.status === 'CE' && (
        <div className="cc-sim-banner is-error">
          <AlertTriangle size={14} />
          <div className="cc-sim-banner-body">
            <strong>Lỗi biên dịch (CE):</strong>{' '}
            <span>Xem chi tiết lỗi tại tab Build hoặc gạch chân đỏ trên trình soạn thảo.</span>
            {trace.compileError && (
              <pre className="cc-sim-banner-pre">{trace.compileError.slice(0, 600)}</pre>
            )}
          </div>
        </div>
      )}

      {trace?.status === 'RE' && (
        <div className="cc-sim-banner is-error">
          <AlertTriangle size={14} />
          <div className="cc-sim-banner-body">
            <strong>Lỗi thực thi (RE){crashLine ? ` tại Dòng ${crashLine}` : ''}:</strong>{' '}
            <span>
              {trace.errorMessage || trace.error || 'Chương trình dừng đột ngột (chia cho 0, truy cập ngoài mảng hoặc tràn stack).'} Hãy kéo thanh bước lùi lại để kiểm tra giá trị biến trước khi lỗi xảy ra.
            </span>
          </div>
        </div>
      )}

      {trace?.status === 'TLE' && (
        <div className="cc-sim-banner is-warn">
          <AlertTriangle size={14} />
          <span>
            Quá thời gian mô phỏng (TLE). Hãy thử giảm kích thước dữ liệu đầu vào (N ≤ 15).
          </span>
        </div>
      )}

      {trace?.status === 'MLE' && (
        <div className="cc-sim-banner is-error">
          <AlertTriangle size={14} />
          <span>
            Vượt giới hạn bộ nhớ khi mô phỏng (MLE). Hãy giảm kích thước mảng hoặc đầu vào test.
          </span>
        </div>
      )}

      {(trace?.status === 'INFRASTRUCTURE_ERROR' || trace?.status === 'ERROR') && (
        <div className="cc-sim-banner is-error">
          <AlertTriangle size={14} />
          <span>
            {trace.errorMessage ||
              trace.error ||
              'Lỗi hệ thống mô phỏng (kiểm tra trình biên dịch g++ hoặc quyền thực thi).'}
          </span>
        </div>
      )}

      {trace?.truncated && (
        <div className="cc-sim-banner is-warn">
          <AlertTriangle size={14} />
          <span>
            {trace.hint ||
              `Đã đạt giới hạn ${trace.maxSteps || totalSteps} bước mô phỏng (MAX_STEPS). Hãy thử test nhỏ hơn (N ≤ 15) để theo dõi trọn vẹn thuật toán.`}
          </span>
        </div>
      )}

      {trace?.watchWarning && (
        <div className="cc-sim-banner is-warn">
          <AlertTriangle size={14} />
          <span>{trace.watchWarning}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div className="cc-sim-body">
        {!activeStep ? (
          <div className="cc-sim-empty">
            <Play size={22} />
            <div className="cc-sim-empty-title">Mô phỏng từng bước C++17 (Không cần GDB)</div>
            <p className="cc-sim-empty-desc">
              Bấm <strong>Mô phỏng</strong> để theo dõi dòng lệnh đang chạy, Call Stack, biến cục bộ,
              mảng 1D (tự động gắn con trỏ <code>l / mid / r / i / j</code>) và bảng quy hoạch động 2D.
            </p>
          </div>
        ) : (
          <div className="cc-sim-grid">
            {/* Call Stack + Watch Expressions Row */}
            <section className="cc-sim-card">
              <div className="cc-sim-card-head">
                <span className="cc-sim-card-title">
                  <Layers size={13} />
                  <span>Call Stack</span>
                </span>
                <span className="cc-sim-meta-pill">Độ sâu: {activeStep.callDepth}</span>
              </div>
              <div className="cc-sim-stack-strip">
                {(activeStep.callStack?.length ? activeStep.callStack : [activeStep.funcName]).map(
                  (fn, idx, arr) => (
                    <React.Fragment key={`${fn}-${idx}`}>
                      <span
                        className={`cc-sim-stack-pill ${idx === arr.length - 1 ? 'is-current' : ''}`}
                      >
                        {fn}()
                      </span>
                      {idx < arr.length - 1 && <span className="cc-sim-stack-arrow">→</span>}
                    </React.Fragment>
                  )
                )}
              </div>
            </section>

            {/* Watch Expressions */}
            <section className="cc-sim-card">
              <div className="cc-sim-card-head">
                <span className="cc-sim-card-title">
                  <Eye size={13} />
                  <span>Theo dõi biểu thức (Watch)</span>
                </span>
                <span className="cc-sim-meta-pill">
                  {watchExpressions.length}/{MAX_WATCHES}
                </span>
              </div>
              <div className="cc-sim-watch-form">
                <input
                  type="text"
                  className="cc-sim-watch-input"
                  data-testid="sim-watch-input"
                  value={watchDraft}
                  onChange={(e) => setWatchDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddWatch();
                    }
                  }}
                  placeholder="vd: l + r, a[mid], dp[i][j]..."
                  maxLength={80}
                />
                <button
                  type="button"
                  className="cc-sim-btn"
                  onClick={handleAddWatch}
                  disabled={!watchDraft.trim() || watchExpressions.length >= MAX_WATCHES}
                  title="Thêm biểu thức theo dõi (chạy lại Mô phỏng để tính giá trị)"
                >
                  <Plus size={13} />
                </button>
              </div>
              {watchExpressions.length > 0 && (
                <div className="cc-sim-watch-list">
                  {watchExpressions.map((expr) => {
                    const val = activeStep.watches?.[expr];
                    return (
                      <span key={expr} className="cc-sim-watch-chip">
                        <code className="cc-sim-watch-expr">{expr}</code>
                        <span className="cc-sim-watch-eq">=</span>
                        <strong className="cc-sim-watch-val">
                          {val !== undefined ? val : '…'}
                        </strong>
                        <button
                          type="button"
                          className="cc-sim-chip-remove"
                          onClick={() => handleRemoveWatch(expr)}
                          aria-label={`Xóa watch ${expr}`}
                        >
                          <X size={11} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Local Variables */}
            <section className="cc-sim-card is-wide">
              <div className="cc-sim-card-head">
                <span className="cc-sim-card-title">Biến cục bộ</span>
                <span className="cc-sim-meta-pill">{localEntries.length} biến</span>
              </div>
              {localEntries.length === 0 ? (
                <div className="cc-sim-subtle-empty">Chưa có biến vô hướng trong phạm vi hiện tại.</div>
              ) : (
                <div className="cc-sim-locals-wrap">
                  {localEntries.map(([name, val]) => {
                    const changed = changedLocalSet.has(name);
                    return (
                      <div
                        key={name}
                        className={`cc-sim-local-chip ${changed ? 'is-changed' : ''}`}
                      >
                        <span className="cc-sim-local-name">{name}</span>
                        <span className="cc-sim-local-val">{formatScalarValue(val)}</span>
                        {changed && <span className="cc-sim-changed-dot" title="Vừa thay đổi" />}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 1D Arrays with Auto-Pointer Detection */}
            {array1DEntries.map(([arrName, arrData]) => {
              const changedSet = new Set(arrData.changedIndices || []);
              const values = Array.isArray(arrData.values) ? arrData.values : [];
              const pointersByIdx = new Map<number, Array<{ name: string; tone: number }>>();
              for (const ptr of pointerLocals) {
                if (ptr.value >= 0 && ptr.value < values.length) {
                  const list = pointersByIdx.get(ptr.value) || [];
                  list.push({ name: ptr.name, tone: ptr.tone });
                  pointersByIdx.set(ptr.value, list);
                }
              }

              return (
                <section
                  key={arrName}
                  className="cc-sim-card is-wide"
                  data-testid={`sim-array-1d-${arrName}`}
                >
                  <div className="cc-sim-card-head">
                    <span className="cc-sim-card-title">
                      Mảng 1D: <code>{arrName}</code>
                    </span>
                    <span className="cc-sim-meta-pill">
                      {values.length}
                      {arrData.totalLength > values.length ? ` / ${arrData.totalLength}` : ''} phần tử
                    </span>
                  </div>
                  <div className="cc-sim-arr1d-scroll">
                    <div className="cc-sim-arr1d-strip">
                      {values.map((cellVal, idx) => {
                        const isChanged = changedSet.has(idx);
                        const cellPtrs = pointersByIdx.get(idx) || [];
                        return (
                          <div key={idx} className="cc-sim-arr1d-col">
                            <span className="cc-sim-arr1d-idx">[{idx}]</span>
                            <div
                              className={`cc-sim-arr1d-cell ${isChanged ? 'is-changed' : ''} ${
                                cellPtrs.length > 0 ? 'has-pointer' : ''
                              }`}
                            >
                              {String(cellVal)}
                            </div>
                            {cellPtrs.length > 0 && (
                              <div className="cc-sim-ptr-stack">
                                {cellPtrs.map((ptr) => (
                                  <span
                                    key={ptr.name}
                                    className={`cc-sim-ptr-tag is-tone-${ptr.tone}`}
                                  >
                                    ▲ {ptr.name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {arrData.totalLength > values.length && (
                        <div className="cc-sim-arr1d-ellipsis">
                          +{arrData.totalLength - values.length}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              );
            })}

            {/* 2D DP Grids */}
            {grid2DEntries.map(([gridName, gridData]) => {
              const rows = Array.isArray(gridData.rows) ? gridData.rows : [];
              const colCount = rows.reduce((max, r) => Math.max(max, r.length), 0);
              const changedKeys = new Set(
                (gridData.changedCells || []).map(([r, c]) => `${r}:${c}`)
              );

              return (
                <section
                  key={gridName}
                  className="cc-sim-card is-wide"
                  data-testid={`sim-grid-2d-${gridName}`}
                >
                  <div className="cc-sim-card-head">
                    <span className="cc-sim-card-title">
                      Lưới 2D: <code>{gridName}</code>
                    </span>
                    <span className="cc-sim-meta-pill">
                      {gridData.totalRows}×{gridData.totalCols}
                    </span>
                  </div>
                  <div className="cc-sim-grid2d-scroll">
                    <table className="cc-sim-grid2d-table">
                      <thead>
                        <tr>
                          <th className="cc-sim-grid2d-corner">i\j</th>
                          {Array.from({ length: colCount }, (_, cIdx) => (
                            <th
                              key={cIdx}
                              className={activeColJ === cIdx ? 'is-axis-active' : undefined}
                            >
                              {cIdx}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            <th className={activeRowI === rIdx ? 'is-axis-active' : undefined}>
                              {rIdx}
                            </th>
                            {Array.from({ length: colCount }, (_, cIdx) => {
                              const isChanged = changedKeys.has(`${rIdx}:${cIdx}`);
                              const isAxisRow = activeRowI === rIdx;
                              const isAxisCol = activeColJ === cIdx;
                              const cls = [
                                'cc-sim-grid2d-cell',
                                isChanged ? 'is-changed' : '',
                                isAxisRow && isAxisCol
                                  ? 'is-axis-cross'
                                  : isAxisRow || isAxisCol
                                    ? 'is-axis-band'
                                    : ''
                              ]
                                .filter(Boolean)
                                .join(' ');
                              return (
                                <td key={cIdx} className={cls}>
                                  {row[cIdx] !== undefined ? String(row[cIdx]) : ''}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}

            {/* Accumulated stdout / cerr */}
            <section className="cc-sim-card is-wide">
              <div className="cc-sim-card-head">
                <span className="cc-sim-card-title">
                  <Terminal size={13} />
                  <span>Luồng ra (stdout / cerr)</span>
                </span>
              </div>
              <div className="cc-sim-io-split">
                <div className="cc-sim-io-pane">
                  <div className="cc-sim-io-label">stdout</div>
                  <pre className="cc-sim-io-pre">
                    {ioStreams.stdoutBefore}
                    {ioStreams.stdoutDelta && (
                      <span className="cc-sim-out-delta">{ioStreams.stdoutDelta}</span>
                    )}
                    {!ioStreams.stdoutBefore && !ioStreams.stdoutDelta && (
                      <span className="cc-sim-io-empty">(trống)</span>
                    )}
                  </pre>
                </div>
                {(ioStreams.cerrBefore || ioStreams.cerrDelta) && (
                  <div className="cc-sim-io-pane is-cerr">
                    <div className="cc-sim-io-label">cerr (Debug)</div>
                    <pre className="cc-sim-io-pre">
                      {ioStreams.cerrBefore}
                      {ioStreams.cerrDelta && (
                        <span className="cc-sim-out-delta">{ioStreams.cerrDelta}</span>
                      )}
                    </pre>
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChauCaoSimulatorPanel;
