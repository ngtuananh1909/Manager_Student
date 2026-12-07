import React from 'react';
import { Clock, Cpu } from 'lucide-react';
import { Verdict, TestResultDetail } from '../../types';
import { VerdictBadge } from '../VerdictBadge';
import { DiffViewer } from '../DiffViewer';

export interface SubmissionResultPanelProps {
  status: Verdict;
  score?: number;
  maxScore?: number;
  passedTests?: number;
  totalTests?: number;
  timeMs?: number;
  memoryKb?: number;
  compileError?: string | null;
  testResults?: TestResultDetail[];
  selectedTestIdx?: number | null;
  onSelectTest?: (index: number) => void;
  className?: string;
}

/**
 * Unified judge result & testcase breakdown panel for ProblemDetail,
 * SubmissionsHistory, Arena, Sandbox, and LiveMonitor.
 */
export const SubmissionResultPanel: React.FC<SubmissionResultPanelProps> = ({
  status,
  score,
  maxScore,
  passedTests,
  totalTests,
  timeMs,
  memoryKb,
  compileError,
  testResults = [],
  selectedTestIdx = null,
  onSelectTest,
  className = '',
}) => {
  const activeTest =
    selectedTestIdx !== null && testResults[selectedTestIdx] ? testResults[selectedTestIdx] : null;

  return (
    <div
      className={`ccj-submission-result ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        padding: '14px 16px',
        borderRadius: 'var(--radius-md, 8px)',
        background: 'var(--bg-card, #111621)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      {/* Summary Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <VerdictBadge status={status} size="md" />
          {typeof score === 'number' && (
            <span style={{ fontWeight: 700, fontSize: '0.95rem', fontVariantNumeric: 'tabular-nums' }}>
              {score}
              {typeof maxScore === 'number' ? ` / ${maxScore}` : ' điểm'}
            </span>
          )}
          {typeof passedTests === 'number' && typeof totalTests === 'number' && (
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
              ({passedTests}/{totalTests} test)
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.8rem', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          {typeof timeMs === 'number' && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Clock size={13} /> {timeMs} ms
            </span>
          )}
          {typeof memoryKb === 'number' && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Cpu size={13} /> {Math.round(memoryKb / 1024)} MB
            </span>
          )}
        </div>
      </div>

      {/* Compile Error */}
      {compileError && (
        <pre
          style={{
            margin: 0,
            padding: '10px 12px',
            borderRadius: 'var(--radius-sm, 6px)',
            background: 'var(--status-ce-bg)',
            border: '1px solid var(--status-ce-border)',
            color: 'var(--status-ce-text)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.8rem',
            overflowX: 'auto',
            whiteSpace: 'pre-wrap',
          }}
        >
          {compileError}
        </pre>
      )}

      {/* Testcase Pill Grid */}
      {testResults.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {testResults.map((tc, idx) => {
            const isSelected = selectedTestIdx === idx;
            return (
              <button
                key={tc.testIndex ?? idx}
                type="button"
                onClick={() => onSelectTest?.(idx)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 9px',
                  borderRadius: 'var(--radius-sm, 6px)',
                  border: isSelected ? '1px solid var(--primary-light)' : '1px solid var(--border-subtle)',
                  background: isSelected ? 'var(--primary-subtle)' : 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontSize: '0.78rem',
                  fontVariantNumeric: 'tabular-nums',
                  cursor: onSelectTest ? 'pointer' : 'default',
                }}
              >
                <span>#{idx + 1}</span>
                <VerdictBadge status={tc.status} size="sm" />
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Test Diff */}
      {activeTest && (activeTest.diff || activeTest.userOutput || activeTest.expectedOutput) && (
        <DiffViewer
          diff={activeTest.diff}
          truncated={activeTest.diffTruncated}
          userOutput={activeTest.userOutput}
          expectedOutput={activeTest.expectedOutput}
        />
      )}
    </div>
  );
};
