/**
 * ChauCao IDE Hybrid Static & Empirical Big-O Complexity Profiler Panel
 * Displays estimated Big-O verdict, confidence %, maxSafeN, static HSG warnings,
 * 4-tier subtask forecast (10^3..10^6), pure offline SVG scaling curve chart,
 * clickable hotspot lines, and empirical (N, ms, KB) measurements table.
 * Pure semantic CSS (.cc-bigo-*), zero Tailwind, zero external chart libraries.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Crosshair,
  Flame,
  Gauge,
  Loader2,
  ShieldAlert,
  Sparkles
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import '../../styles/ide-studio.css';

export interface ComplexityMeasurementDto {
  n: number;
  timeMs: number;
  cpuTimeMs?: number;
  fittedMs?: number;
  memoryKb?: number;
  status: 'OK' | 'TLE' | 'RE' | 'MLE' | string;
}

export interface ComplexityHotspotDto {
  line: number;
  depth: number;
  reason: string;
  snippet?: string;
}

export interface ComplexitySubtaskPredictionDto {
  n: number;
  predictedMs: number;
  verdict: 'AC' | 'BORDERLINE' | 'TLE' | string;
}

export interface ComplexityStaticAnalysisDto {
  maxLoopDepth?: number;
  hasSort?: boolean;
  recursionKind?: 'none' | 'single' | 'multi' | string;
  recursion?: 'none' | 'single' | 'multi' | boolean | string;
  hasRecursion?: boolean;
  logContainers?: string[];
  hasLogContainers?: boolean;
  hasUnorderedMap?: boolean;
  staticHintBigO?: string;
  hotspotLines?: ComplexityHotspotDto[];
  warnings?: string[];
}

export interface ComplexityResponseDto {
  status: 'OK' | 'CE' | 'GEN_CE' | 'INFRASTRUCTURE_ERROR' | 'ERROR' | string;
  estimatedBigO?: string;
  estimatedSpaceBigO?: string;
  inferredInputKind?: string;
  inferredInputDescription?: string;
  confidence?: number;
  maxSafeN?: number | null;
  timeLimitMs?: number;
  compileTimeMs?: number;
  measurements?: ComplexityMeasurementDto[];
  subtaskPredictions?: ComplexitySubtaskPredictionDto[];
  staticAnalysis?: ComplexityStaticAnalysisDto;
  diagnostics?: any[];
  compileError?: string;
  rawOutput?: string;
  error?: string;
  errorMessage?: string;
}

export interface ChauCaoComplexityPanelProps {
  serverUrl: string;
  activeCppFile: { id: string; name: string; content: string } | null;
  cppFiles: Array<{ id: string; name: string; folder?: string; content: string }>;
  extraHeaders: Array<{ name: string; content: string }>;
  defaultTimeLimitMs?: number;
  onJumpToLine: (line: number) => void;
  onDiagnostics?: (diagnostics: any[], rawOutput: string) => void;
}

function formatCompactN(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return Number.isInteger(m) ? `${m}M` : `${m.toFixed(1)}M`;
  }
  if (n >= 1000) {
    const k = n / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return String(Math.round(n));
}

function formatSafeN(maxSafeN: number | null | undefined): string {
  if (maxSafeN === null || maxSafeN === undefined || !Number.isFinite(maxSafeN) || maxSafeN <= 0) {
    return '—';
  }
  if (maxSafeN >= 1e9) return '> 10^9';
  const rounded = Math.round(maxSafeN);
  if (rounded >= 1_000_000) {
    const exp = Math.floor(Math.log10(rounded));
    const coeff = rounded / (10 ** exp);
    if (coeff >= 9.5) return `~10^${exp + 1}`;
    if (coeff <= 1.2) return `~10^${exp}`;
    return `~${coeff.toFixed(1)}×10^${exp}`;
  }
  if (rounded >= 90_000 && rounded <= 115_000) return '~10^5';
  return rounded.toLocaleString('en-US');
}

function formatSubtaskLabel(n: number): string {
  if (n === 1000) return '10³';
  if (n === 10_000) return '10⁴';
  if (n === 100_000) return '10⁵';
  if (n === 1_000_000) return '10⁶';
  return formatCompactN(n);
}

function formatPredictedMs(ms: number): string {
  if (!Number.isFinite(ms)) return 'TLE';
  if (ms < 1) return '< 1 ms';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return '> 60s';
}

function formatConfidencePercent(conf: number | undefined): number {
  if (typeof conf !== 'number' || !Number.isFinite(conf)) return 0;
  const pct = conf <= 1 ? conf * 100 : conf;
  return Math.max(0, Math.min(100, Math.round(pct)));
}

function bigOToneClass(bigO: string): string {
  const s = (bigO || '').toLowerCase();
  if (s.includes('2^n') || s.includes('n^3') || s.includes('n!')) return 'is-danger';
  if (s.includes('n^2') || s.includes('sqrt')) return 'is-warn';
  return 'is-good';
}

function buildSmoothCurvePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} L ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    // Clamp control point Y to the local monotonic segment so the curve never overshoots below 0
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    const safeCp1y = Math.max(minY, Math.min(maxY, cp1y));
    const safeCp2y = Math.max(minY, Math.min(maxY, cp2y));

    d += ` C ${cp1x.toFixed(1)} ${safeCp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${safeCp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

export const ChauCaoComplexityPanel: React.FC<ChauCaoComplexityPanelProps> = ({
  serverUrl,
  activeCppFile,
  cppFiles,
  extraHeaders,
  defaultTimeLimitMs = 1000,
  onJumpToLine,
  onDiagnostics
}) => {
  const [selectedGenId, setSelectedGenId] = useState<string>('');
  const [timeLimitMs, setTimeLimitMs] = useState<number>(defaultTimeLimitMs || 1000);
  const [running, setRunning] = useState<boolean>(false);
  const [result, setResult] = useState<ComplexityResponseDto | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);

  useEffect(() => {
    if (defaultTimeLimitMs && defaultTimeLimitMs > 0) {
      setTimeLimitMs(defaultTimeLimitMs);
    }
  }, [defaultTimeLimitMs]);

  const generatorFiles = useMemo(
    () => cppFiles.filter((f) => !activeCppFile || f.id !== activeCppFile.id),
    [cppFiles, activeCppFile]
  );

  // If selected generator file was deleted or became the active file, revert cleanly to auto code-driven mode
  useEffect(() => {
    if (selectedGenId && !generatorFiles.some((f) => f.id === selectedGenId)) {
      setSelectedGenId('');
    }
  }, [selectedGenId, generatorFiles]);

  const handleRunComplexity = useCallback(async () => {
    if (!activeCppFile || !activeCppFile.content.trim()) {
      setRequestError('Chưa có mã nguồn C++ trong tệp hiện tại để đo Big-O.');
      return;
    }

    const safeTl = Math.max(100, Math.min(10_000, Number(timeLimitMs) || 1000));
    setTimeLimitMs(safeTl);
    setRunning(true);
    setRequestError(null);

    try {
      const genFile = selectedGenId
        ? generatorFiles.find((f) => f.id === selectedGenId) || null
        : null;

      const payload: Record<string, any> = {
        code: activeCppFile.content,
        extraHeaders,
        fileName: activeCppFile.name,
        inputMode: genFile ? 'generator' : 'auto',
        timeLimitMs: safeTl
      };

      if (genFile) {
        payload.genCode = genFile.content;
      }

      const resp = await apiFetch(`${serverUrl}/api/ide/complexity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data: ComplexityResponseDto = await resp.json().catch(() => ({
        status: 'ERROR',
        error: `Lỗi HTTP ${resp.status}`
      }));

      if (!resp.ok && (!data || !data.status)) {
        setRequestError(data?.error || data?.errorMessage || `Máy chủ trả về mã ${resp.status}`);
        setResult(null);
        return;
      }

      setResult(data);

      if (
        data.status === 'CE' ||
        (Array.isArray(data.diagnostics) && data.diagnostics.length > 0)
      ) {
        onDiagnostics?.(
          data.diagnostics || [],
          data.compileError || data.rawOutput || data.errorMessage || ''
        );
      } else if (data.status === 'OK') {
        onDiagnostics?.([], '');
      }
    } catch (err: any) {
      setRequestError(err?.message || 'Không thể kết nối tới máy chủ đo độ phức tạp.');
    } finally {
      setRunning(false);
    }
  }, [activeCppFile, timeLimitMs, selectedGenId, extraHeaders, generatorFiles, serverUrl, onDiagnostics]);

  const measurements = useMemo(
    () => (Array.isArray(result?.measurements) ? result.measurements : []),
    [result]
  );

  const effectiveTimeLimit = result?.timeLimitMs || timeLimitMs || 1000;

  // Compute SVG chart geometry
  const chartModel = useMemo(() => {
    if (measurements.length === 0) return null;

    const svgW = 520;
    const svgH = 205;
    const padL = 54;
    const padR = 22;
    const padT = 24;
    const padB = 28;
    const plotW = svgW - padL - padR;
    const plotH = svgH - padT - padB;

    const sorted = [...measurements].sort((a, b) => a.n - b.n);
    const minN = sorted[0].n;
    const maxN = sorted[sorted.length - 1].n;
    const nSpan = Math.max(1, maxN - minN);

    const maxMeasuredMs = sorted.reduce(
      (mx, m) => Math.max(mx, m.timeMs || 0, Math.min(m.fittedMs ?? 0, effectiveTimeLimit * 1.45)),
      0
    );
    const yMax = Math.max(effectiveTimeLimit * 1.25, maxMeasuredMs * 1.15, 20);

    const xOf = (n: number) => {
      if (sorted.length === 1) return padL + plotW * 0.5;
      return padL + ((n - minN) / nSpan) * plotW;
    };
    const yOf = (ms: number) => {
      const clamped = Math.max(0, Math.min(yMax, ms));
      return padT + plotH - (clamped / yMax) * plotH;
    };

    const tlY = yOf(effectiveTimeLimit);
    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const val = yMax * ratio;
      return { val, y: yOf(val), label: val >= 1000 ? `${(val / 1000).toFixed(1)}s` : `${Math.round(val)}` };
    });

    const dots = sorted.map((m) => ({
      ...m,
      cx: xOf(m.n),
      cy: yOf(m.timeMs),
      isError: m.status !== 'OK'
    }));

    const curvePoints = sorted.map((m) => ({
      x: xOf(m.n),
      y: yOf(typeof m.fittedMs === 'number' && Number.isFinite(m.fittedMs) ? m.fittedMs : m.timeMs)
    }));

    const curvePath = buildSmoothCurvePath(curvePoints);

    // Filter X-axis ticks with >= 42px spacing so close linear N values (e.g. 200 vs 1k) never overlap.
    // Always preserve the first and last tick; skip intermediate ticks that sit within 42px of either neighbor.
    const rawXTicks = sorted.length <= 6
      ? sorted.map((m) => ({ x: xOf(m.n), label: formatCompactN(m.n) }))
      : [0, 0.25, 0.5, 0.75, 1].map((r) => {
          const val = minN + nSpan * r;
          return { x: xOf(val), label: formatCompactN(val) };
        });

    const MIN_X_TICK_GAP = 42;
    const xTicks: Array<{ x: number; label: string }> = [];
    if (rawXTicks.length <= 1) {
      xTicks.push(...rawXTicks);
    } else {
      const firstTick = rawXTicks[0];
      const lastTick = rawXTicks[rawXTicks.length - 1];
      xTicks.push(firstTick);
      for (let i = 1; i < rawXTicks.length - 1; i++) {
        const candidate = rawXTicks[i];
        const prevKept = xTicks[xTicks.length - 1];
        if (
          candidate.x - prevKept.x >= MIN_X_TICK_GAP &&
          lastTick.x - candidate.x >= MIN_X_TICK_GAP
        ) {
          xTicks.push(candidate);
        }
      }
      if (lastTick.x - xTicks[xTicks.length - 1].x >= 18) {
        xTicks.push(lastTick);
      } else if (xTicks.length > 1) {
        xTicks[xTicks.length - 1] = lastTick;
      }
    }

    return {
      svgW,
      svgH,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      tlY,
      yTicks,
      xTicks,
      dots,
      curvePath
    };
  }, [measurements, effectiveTimeLimit]);

  const staticInfo = result?.staticAnalysis;
  const hotspots = staticInfo?.hotspotLines || [];
  const subtasks = result?.subtaskPredictions || [];
  const effectiveRecursion = staticInfo?.recursionKind ?? staticInfo?.recursion;
  const hasRecursion = Boolean(
    staticInfo?.hasRecursion ||
      (effectiveRecursion && effectiveRecursion !== 'none')
  );
  const recursionLabel =
    effectiveRecursion === 'multi' ? 'Đệ quy phân nhánh' : 'Đệ quy';
  const logContainerList = Array.isArray(staticInfo?.logContainers)
    ? staticInfo.logContainers.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const hasLogContainers = Boolean(staticInfo?.hasLogContainers || logContainerList.length > 0);
  const logContainersLabel =
    logContainerList.length > 0 ? logContainerList.slice(0, 3).join(' / ') : 'set / map / heap';
  const confidencePct = formatConfidencePercent(result?.confidence);
  const hasFatalResultStatus = Boolean(result && result.status !== 'OK');

  return (
    <div className="cc-bigo-root" data-testid="chaucao-complexity-panel">
      {/* Razor-Clean 1-Row Toolbar (Zero Manual Schema Templates) */}
      <div className="cc-bigo-toolbar">
        <span className="cc-bigo-auto-badge" data-testid="bigo-auto-mode-badge">
          <Sparkles size={12} />
          <span>Phân tích tự động từ code đang mở</span>
        </span>

        {generatorFiles.length > 0 && (
          <div className="cc-bigo-toolbar-field">
            <label className="cc-bigo-label" htmlFor="cc-bigo-source-select">
              Nguồn mốc N
            </label>
            <select
              id="cc-bigo-source-select"
              className="cc-bigo-select"
              data-testid="bigo-source-select"
              value={selectedGenId}
              onChange={(e) => setSelectedGenId(e.target.value)}
              disabled={running}
            >
              <option value="">Tự động từ code</option>
              {generatorFiles.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.folder ? `${f.folder}/${f.name}` : f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="cc-bigo-toolbar-field is-compact">
          <label className="cc-bigo-label" htmlFor="cc-bigo-tl-input">
            TL (ms)
          </label>
          <input
            id="cc-bigo-tl-input"
            type="number"
            className="cc-bigo-input-num"
            data-testid="bigo-timelimit-input"
            min={100}
            max={10000}
            step={100}
            value={timeLimitMs}
            onChange={(e) => setTimeLimitMs(Number(e.target.value) || 1000)}
            disabled={running}
          />
        </div>

        <button
          type="button"
          className="cc-bigo-btn-primary"
          data-testid="btn-run-complexity"
          disabled={running || !activeCppFile}
          onClick={handleRunComplexity}
        >
          {running ? <Loader2 size={13} className="cc-sim-spin" /> : <Gauge size={13} />}
          <span>{running ? 'Đang đo...' : 'Đo Big-O'}</span>
        </button>
      </div>

      {/* Errors / CE Banners */}
      {requestError && (
        <div className="cc-bigo-banner is-error">
          <AlertTriangle size={14} />
          <span>{requestError}</span>
        </div>
      )}

      {result?.status === 'CE' && (
        <div className="cc-bigo-banner is-error">
          <AlertTriangle size={14} />
          <div className="cc-bigo-banner-body">
            <strong>Lỗi biên dịch (CE):</strong>{' '}
            <span>Không thể đo độ phức tạp thực nghiệm do mã nguồn chưa biên dịch được.</span>
            {result.compileError && (
              <pre className="cc-bigo-banner-pre">{result.compileError.slice(0, 600)}</pre>
            )}
          </div>
        </div>
      )}

      {result?.status === 'GEN_CE' && (
        <div className="cc-bigo-banner is-error">
          <AlertTriangle size={14} />
          <div className="cc-bigo-banner-body">
            <strong>Lỗi biên dịch Generator (GEN_CE):</strong>{' '}
            <span>{result.errorMessage || result.error || 'Tệp generator .cpp không biên dịch được.'}</span>
            {result.compileError && (
              <pre className="cc-bigo-banner-pre">{result.compileError.slice(0, 600)}</pre>
            )}
          </div>
        </div>
      )}

      {(result?.status === 'INFRASTRUCTURE_ERROR' || result?.status === 'ERROR') && (
        <div className="cc-bigo-banner is-error">
          <AlertTriangle size={14} />
          <span>
            {result.error ||
              result.errorMessage ||
              'Lỗi hệ thống khi chạy đo độ phức tạp (kiểm tra trình biên dịch g++ hoặc quyền thực thi).'}
          </span>
        </div>
      )}

      {/* Main Content */}
      <div className="cc-bigo-body">
        {!result || hasFatalResultStatus ? (
          <div className="cc-bigo-empty">
            <Activity size={22} />
            <div className="cc-bigo-empty-title">Đo độ phức tạp Big-O & Dự báo Subtask HSG</div>
            <p className="cc-bigo-empty-desc">
              Bấm <strong>Đo Big-O</strong> để tự động phân tích cấu trúc vòng lặp, bộ nhớ, nhận diện định dạng dữ liệu trực tiếp từ mã nguồn đang mở và đo thực nghiệm theo từng mốc N.
            </p>
          </div>
        ) : (
          <div className="cc-bigo-body-grid">
            {/* Left Column: Verdict Summary + Subtask Forecast + Hotspot Lines */}
            <div className="cc-bigo-col-left">
              {/* HSG Verdict Summary Card */}
              <section className="cc-bigo-verdict-card" data-testid="bigo-verdict-card">
                <div className="cc-bigo-verdict-top">
                  <div className="cc-bigo-verdict-main">
                    <span
                      className={`cc-bigo-badge ${bigOToneClass(result.estimatedBigO || '')}`}
                      data-testid="bigo-estimated-badge"
                    >
                      {result.estimatedBigO || staticInfo?.staticHintBigO || 'O(?)'}
                    </span>
                    {result.estimatedSpaceBigO && (
                      <span
                        className="cc-bigo-space-badge"
                        data-testid="bigo-space-badge"
                        title="Độ phức tạp bộ nhớ ước lượng từ cấu trúc dữ liệu trong mã nguồn"
                      >
                        Bộ nhớ: <strong>{result.estimatedSpaceBigO}</strong>
                      </span>
                    )}
                    <div className="cc-bigo-verdict-stats">
                      <span className="cc-bigo-stat-pill">
                        <Sparkles size={11} />
                        <span>Độ khớp {confidencePct}%</span>
                      </span>
                      <span className="cc-bigo-stat-pill is-safe-n">
                        <span>N an toàn tối đa:</span>
                        <strong>{formatSafeN(result.maxSafeN)}</strong>
                      </span>
                    </div>
                  </div>
                  {typeof result.compileTimeMs === 'number' && (
                    <span className="cc-bigo-compile-meta">
                      Compile: {Math.round(result.compileTimeMs)}ms
                    </span>
                  )}
                </div>

                {result.inferredInputDescription && (
                  <div className="cc-bigo-inferred-pill" data-testid="bigo-inferred-input-pill">
                    <Activity size={11} />
                    <span>{result.inferredInputDescription}</span>
                  </div>
                )}

                {/* Static Analysis Badges */}
                {staticInfo && (
                  <div className="cc-bigo-static-strip">
                    {typeof staticInfo.maxLoopDepth === 'number' && (
                      <span className="cc-bigo-static-tag">
                        Độ sâu vòng lặp: <strong>{staticInfo.maxLoopDepth}</strong>
                      </span>
                    )}
                    {staticInfo.hasSort && (
                      <span className="cc-bigo-static-tag is-info">std::sort</span>
                    )}
                    {hasRecursion && (
                      <span className="cc-bigo-static-tag is-info">{recursionLabel}</span>
                    )}
                    {hasLogContainers && (
                      <span className="cc-bigo-static-tag is-info">{logContainersLabel}</span>
                    )}
                    {staticInfo.hasUnorderedMap && (
                      <span className="cc-bigo-static-tag is-warn">
                        <ShieldAlert size={11} />
                        <span>Cảnh báo unordered_map (anti-hash)</span>
                      </span>
                    )}
                  </div>
                )}

                {Array.isArray(staticInfo?.warnings) && staticInfo.warnings.length > 0 && (
                  <ul className="cc-bigo-warnings">
                    {staticInfo.warnings.map((w, idx) => (
                      <li key={idx}>
                        <AlertTriangle size={12} />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Subtask Forecast Strip (N = 10^3..10^6) */}
              {subtasks.length > 0 && (
                <section className="cc-bigo-subtasks">
                  <div className="cc-bigo-section-title">Dự báo Subtask (TL {effectiveTimeLimit}ms)</div>
                  <div className="cc-bigo-subtask-grid">
                    {subtasks.map((st) => {
                      const v = String(st.verdict || '').toUpperCase();
                      const cls =
                        v === 'AC'
                          ? 'is-ac'
                          : v === 'BORDERLINE'
                            ? 'is-borderline'
                            : 'is-tle';
                      const label =
                        v === 'AC' ? 'AC' : v === 'BORDERLINE' ? 'Sát nút' : 'TLE';
                      return (
                        <div key={st.n} className={`cc-bigo-subtask-pill ${cls}`}>
                          <span className="cc-bigo-subtask-n">N = {formatSubtaskLabel(st.n)}</span>
                          <span className="cc-bigo-subtask-verdict">{label}</span>
                          <span className="cc-bigo-subtask-ms">{formatPredictedMs(st.predictedMs)}</span>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Clickable Hotspot Lines */}
              {hotspots.length > 0 && (
                <section className="cc-bigo-card">
                  <div className="cc-bigo-section-title">
                    <Flame size={13} />
                    <span>Điểm nóng hiệu năng (Hotspot Lines)</span>
                  </div>
                  <div className="cc-bigo-hotspot-list">
                    {hotspots.map((h, idx) => (
                      <button
                        key={`${h.line}-${idx}`}
                        type="button"
                        className="cc-bigo-hotspot-row"
                        onClick={() => onJumpToLine(h.line)}
                        title={`Nhảy tới dòng ${h.line} trong trình soạn thảo`}
                      >
                        <span className="cc-bigo-hotspot-line">
                          <Crosshair size={11} />
                          <span>Dòng {h.line}</span>
                        </span>
                        <span className="cc-bigo-hotspot-depth">depth {h.depth}</span>
                        <span className="cc-bigo-hotspot-reason">{h.reason}</span>
                        {h.snippet && <code className="cc-bigo-hotspot-snippet">{h.snippet}</code>}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {/* Right Column: Offline SVG Chart + Compact Measurements Table */}
            <div className="cc-bigo-col-right">
              {/* Pure Offline Responsive SVG Chart */}
              {chartModel && (
                <section className="cc-bigo-chart-card">
                  <div className="cc-bigo-section-title">Biểu đồ thời gian thực nghiệm theo N</div>
                  <svg
                    className="cc-bigo-svg"
                    data-testid="complexity-svg-chart"
                    viewBox={`0 0 ${chartModel.svgW} ${chartModel.svgH}`}
                    role="img"
                    aria-label={`Biểu đồ độ phức tạp ${result.estimatedBigO || ''}`}
                  >
                    <title>
                      Biểu đồ thời gian chạy thực nghiệm theo kích thước N ({result.estimatedBigO || 'Big-O'})
                    </title>

                    {/* Soft red TLE danger band above Time Limit */}
                    {chartModel.tlY > chartModel.padT && (
                      <rect
                        className="cc-bigo-svg-tle-band"
                        x={chartModel.padL}
                        y={chartModel.padT}
                        width={chartModel.plotW}
                        height={Math.max(0, chartModel.tlY - chartModel.padT)}
                      />
                    )}

                    {/* Horizontal gridlines & Y ticks */}
                    {chartModel.yTicks.map((t, idx) => (
                      <g key={`yt-${idx}`}>
                        <line
                          className="cc-bigo-svg-grid"
                          x1={chartModel.padL}
                          y1={t.y}
                          x2={chartModel.padL + chartModel.plotW}
                          y2={t.y}
                        />
                        <text
                          className="cc-bigo-svg-tick"
                          x={chartModel.padL - 8}
                          y={t.y + 3}
                          textAnchor="end"
                        >
                          {t.label}
                        </text>
                      </g>
                    ))}

                    {/* Vertical gridlines & X ticks */}
                    {chartModel.xTicks.map((t, idx) => (
                      <g key={`xt-${idx}`}>
                        <line
                          className="cc-bigo-svg-grid is-vertical"
                          x1={t.x}
                          y1={chartModel.padT}
                          x2={t.x}
                          y2={chartModel.padT + chartModel.plotH}
                        />
                        <text
                          className="cc-bigo-svg-tick"
                          x={t.x}
                          y={chartModel.padT + chartModel.plotH + 16}
                          textAnchor="middle"
                        >
                          {t.label}
                        </text>
                      </g>
                    ))}

                    {/* Axes */}
                    <line
                      className="cc-bigo-svg-axis"
                      x1={chartModel.padL}
                      y1={chartModel.padT}
                      x2={chartModel.padL}
                      y2={chartModel.padT + chartModel.plotH}
                    />
                    <line
                      className="cc-bigo-svg-axis"
                      x1={chartModel.padL}
                      y1={chartModel.padT + chartModel.plotH}
                      x2={chartModel.padL + chartModel.plotW}
                      y2={chartModel.padT + chartModel.plotH}
                    />

                    {/* Axis unit labels (well clear of tick labels) */}
                    <text
                      className="cc-bigo-svg-axis-label"
                      x={chartModel.padL - 8}
                      y={12}
                      textAnchor="end"
                    >
                      ms
                    </text>
                    <text
                      className="cc-bigo-svg-axis-label"
                      x={chartModel.padL + chartModel.plotW + 8}
                      y={chartModel.padT + chartModel.plotH + 4}
                      textAnchor="start"
                    >
                      N
                    </text>

                    {/* Horizontal dashed Time Limit line */}
                    <line
                      className="cc-bigo-svg-tl-line"
                      x1={chartModel.padL}
                      y1={chartModel.tlY}
                      x2={chartModel.padL + chartModel.plotW}
                      y2={chartModel.tlY}
                    />
                    <text
                      className="cc-bigo-svg-tl-label"
                      x={chartModel.padL + chartModel.plotW - 4}
                      y={Math.max(chartModel.padT + 11, chartModel.tlY - 4)}
                      textAnchor="end"
                    >
                      Time Limit ({effectiveTimeLimit}ms)
                    </text>

                    {/* Smooth fitted curve */}
                    {chartModel.curvePath && (
                      <path className="cc-bigo-svg-curve" d={chartModel.curvePath} fill="none" />
                    )}

                    {/* Measured data points */}
                    {chartModel.dots.map((pt, idx) => (
                      <circle
                        key={`pt-${pt.n}-${idx}`}
                        className={`cc-bigo-svg-dot ${pt.isError ? 'is-error' : 'is-ok'}`}
                        cx={pt.cx}
                        cy={pt.cy}
                        r={4.2}
                      >
                        <title>
                          {`N = ${pt.n.toLocaleString('en-US')} · ${Math.round(pt.timeMs)} ms · ${
                            pt.memoryKb ?? 0
                          } KB (${pt.status})`}
                        </title>
                      </circle>
                    ))}
                  </svg>
                </section>
              )}

              {/* Compact Empirical Measurements Table */}
              {measurements.length > 0 && (
                <section className="cc-bigo-card">
                  <div className="cc-bigo-section-title">Bảng đo chi tiết</div>
                  <div className="cc-bigo-table-wrap">
                    <table className="cc-bigo-table">
                      <thead>
                        <tr>
                          <th>N</th>
                          <th>Thời gian</th>
                          <th>Bộ nhớ</th>
                          <th>Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {measurements.map((m, idx) => {
                          const isOk = m.status === 'OK';
                          return (
                            <tr key={`${m.n}-${idx}`}>
                              <td className="is-mono">{m.n.toLocaleString('en-US')}</td>
                              <td className="is-mono">{Math.round(m.timeMs)} ms</td>
                              <td className="is-mono">
                                {typeof m.memoryKb === 'number' ? `${Math.round(m.memoryKb)} KB` : '—'}
                              </td>
                              <td>
                                <span
                                  className={`cc-bigo-row-status ${isOk ? 'is-ok' : 'is-err'}`}
                                >
                                  {m.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChauCaoComplexityPanel;
