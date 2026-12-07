import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  FileCode2,
  Plus,
  Trash2,
  Eye
} from 'lucide-react';
import { ProblemStatementReader } from '../shared';
import { ParsedProblemPayload } from '../../types/parsedProblem';
import { WizardImportedProblem } from './types';

type ReviewableProblem = WizardImportedProblem &
  Partial<Pick<ParsedProblemPayload, 'parseWarnings' | 'statementMarkdown'>>;

const getProblemWarnings = (problem: ReviewableProblem): string[] =>
  problem.parseWarnings ?? problem.warnings ?? [];

interface ParserReviewSplitProps {
  problems: WizardImportedProblem[];
  onUpdateProblem: (code: string, patch: Partial<WizardImportedProblem>) => void;
  onAddSample: (code: string, sample: { input: string; output: string; explanation?: string }) => void;
  onDeleteSample: (code: string, sampleIdx: number) => void;
}

export const ParserReviewSplit: React.FC<ParserReviewSplitProps> = ({
  problems,
  onUpdateProblem,
  onAddSample,
  onDeleteSample
}) => {
  const [selectedCode, setSelectedCode] = useState<string>(problems[0]?.code || '');
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(false);
  const [newSampleInput, setNewSampleInput] = useState('');
  const [newSampleOutput, setNewSampleOutput] = useState('');

  const activeProblem = problems.find(p => p.code === selectedCode) || problems[0] || null;

  if (!activeProblem) {
    return (
      <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
        Chưa có bài tập nào được bóc tách. Hãy tải file <strong>.docx / .pdf</strong> ở Bước 1 hoặc nạp thư mục Test Case.
      </div>
    );
  }

  const conf = activeProblem.confidence ?? (activeProblem.samples && activeProblem.samples.length > 0 ? 90 : 75);
  const warnings = getProblemWarnings(activeProblem);
  const confColor = conf >= 85 ? 'var(--accent-emerald)' : conf >= 65 ? 'var(--accent-amber)' : 'var(--accent-rose)';

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '210px 1fr',
        gap: '12px',
        minHeight: '320px',
        border: '1px solid var(--border-subtle)',
        borderRadius: '12px',
        background: 'var(--bg-surface)',
        overflow: 'hidden'
      }}
    >
      {/* Left pane: parsed problem list with confidence pill */}
      <div style={{ borderRight: '1px solid var(--border-subtle)', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px', overflowY: 'auto', maxHeight: '460px' }}>
        <div style={{ fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', padding: '2px 4px' }}>
          Bài bóc tách ({problems.length})
        </div>
        {problems.map((p, idx) => {
          const pConf = p.confidence ?? (p.samples && p.samples.length > 0 ? 90 : 75);
          const pColor = pConf >= 85 ? 'var(--accent-emerald)' : pConf >= 65 ? 'var(--accent-amber)' : 'var(--accent-rose)';
          const isSelected = p.code === activeProblem.code;
          return (
            <button
              key={p.code + idx}
              type="button"
              onClick={() => setSelectedCode(p.code)}
              style={{
                textAlign: 'left',
                padding: '9px 10px',
                borderRadius: '9px',
                border: `1.5px solid ${isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)'}`,
                background: isSelected ? 'rgba(99, 102, 241, 0.13)' : 'var(--bg-elevated)',
                cursor: 'pointer'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                  {p.code.toUpperCase()}
                </span>
                <span style={{ fontSize: '0.68rem', fontWeight: 600, color: pColor }}>
                  {pConf}%
                </span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '2px' }}>
                {p.title}
              </div>
              {(getProblemWarnings(p).length) > 0 && (
                <div style={{ fontSize: '0.68rem', color: 'var(--accent-amber)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <AlertTriangle size={10} /> {getProblemWarnings(p).length} cảnh báo
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Right pane: inline editor + warnings + multi-line samples */}
      <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', maxHeight: '460px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 600,
                background: conf >= 85 ? 'rgba(16, 185, 129, 0.14)' : conf >= 65 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(244, 63, 94, 0.14)',
                color: confColor
              }}
            >
              {conf >= 85 ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              Độ tin cậy bóc tách: {conf}%
            </span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              {activeProblem.ioMode === 'freopen' ? `Freopen (${activeProblem.inputFile || `${activeProblem.code}.INP`})` : 'Stdin / Stdout'}
            </span>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowMarkdownPreview(v => !v)}
            style={{ fontSize: '0.74rem', padding: '4px 9px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <Eye size={13} /> {showMarkdownPreview ? 'Sửa đề' : 'Xem trước KaTeX'}
          </button>
        </div>

        {/* Parser Warnings Banner */}
        {warnings.length > 0 && (
          <div
            style={{
              padding: '9px 12px',
              borderRadius: '9px',
              background: 'rgba(245, 158, 11, 0.10)',
              border: '1px solid rgba(245, 158, 11, 0.32)',
              fontSize: '0.76rem',
              color: 'var(--accent-amber)'
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: '3px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <AlertTriangle size={13} /> Lưu ý cần kiểm tra trước khi xuất bản:
            </div>
            <ul style={{ margin: 0, paddingLeft: '18px', lineHeight: 1.45 }}>
              {warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          </div>
        )}

        {/* Inline Metadata Controls */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr 1fr', gap: '8px' }}>
          <div>
            <label className="input-label" style={{ fontSize: '0.7rem' }}>Tiêu đề bài</label>
            <input
              type="text"
              className="input-field"
              style={{ fontSize: '0.8rem', padding: '6px 9px' }}
              value={activeProblem.title}
              onChange={e => onUpdateProblem(activeProblem.code, { title: e.target.value })}
            />
          </div>
          <div>
            <label className="input-label" style={{ fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Clock size={11} /> Giới hạn (giây)
            </label>
            <input
              type="number"
              step="0.1"
              min="0.1"
              className="input-field"
              style={{ fontSize: '0.8rem', padding: '6px 9px' }}
              value={activeProblem.timeLimit ?? 1}
              onChange={e => onUpdateProblem(activeProblem.code, { timeLimit: Math.max(0.1, Number(e.target.value) || 1) })}
            />
          </div>
          <div>
            <label className="input-label" style={{ fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Cpu size={11} /> Bộ nhớ (MB)
            </label>
            <input
              type="number"
              min="16"
              max="5120"
              className="input-field"
              style={{ fontSize: '0.8rem', padding: '6px 9px' }}
              value={activeProblem.memoryLimit ?? 256}
              onChange={e => onUpdateProblem(activeProblem.code, { memoryLimit: Math.max(16, Number(e.target.value) || 256) })}
            />
          </div>
          <div>
            <label className="input-label" style={{ fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <FileCode2 size={11} /> Chế độ I/O
            </label>
            <select
              className="input-field"
              style={{ fontSize: '0.8rem', padding: '6px 8px' }}
              value={activeProblem.ioMode || 'stdin'}
              onChange={e => onUpdateProblem(activeProblem.code, { ioMode: e.target.value as 'stdin' | 'freopen' })}
            >
              <option value="stdin">Stdin / Stdout</option>
              <option value="freopen">Freopen (.INP/.OUT)</option>
            </select>
          </div>
        </div>

        {/* Statement Editor / Unified ProblemStatementReader Preview */}
        {showMarkdownPreview ? (
          <div style={{ borderRadius: '10px', border: '1px solid var(--border-subtle)', overflow: 'hidden', maxHeight: '340px', display: 'flex', flexDirection: 'column' }}>
            <ProblemStatementReader
              code={activeProblem.code}
              title={activeProblem.title}
              description={
                activeProblem.description ||
                (activeProblem as ReviewableProblem).statementMarkdown ||
                activeProblem.statement ||
                ''
              }
              inputFormat={activeProblem.inputDescription}
              outputFormat={activeProblem.outputDescription}
              constraints={activeProblem.constraints}
              subtasks={activeProblem.subtasks}
              samples={activeProblem.samples || []}
              timeLimitMs={(activeProblem.timeLimit ?? 1) * 1000}
              memoryLimitMb={activeProblem.memoryLimit ?? 256}
              fallbackHtml={activeProblem.statementHtml}
            />
          </div>
        ) : (
          <div>
            <label className="input-label" style={{ fontSize: '0.72rem' }}>Nội dung đề bài (Markdown + LaTeX KaTeX)</label>
            <textarea
              className="input-field"
              rows={4}
              style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono, monospace)' }}
              value={activeProblem.description || ''}
              onChange={e => onUpdateProblem(activeProblem.code, { description: e.target.value })}
            />
          </div>
        )}

        {/* Multi-line Sample Tests */}
        <div>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '6px' }}>
            Ví dụ mẫu đã trích xuất ({(activeProblem.samples || []).length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {(activeProblem.samples || []).map((s, idx) => (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr auto',
                  gap: '8px',
                  padding: '8px',
                  borderRadius: '8px',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-subtle)',
                  alignItems: 'start'
                }}
              >
                <pre style={{ margin: 0, fontSize: '0.74rem', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono, monospace)', color: 'var(--text-primary)' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.67rem', display: 'block' }}>INPUT #{idx + 1}</span>
                  {s.input}
                </pre>
                <pre style={{ margin: 0, fontSize: '0.74rem', whiteSpace: 'pre-wrap', fontFamily: 'var(--font-mono, monospace)', color: 'var(--accent-emerald)' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.67rem', display: 'block' }}>OUTPUT #{idx + 1}</span>
                  {s.output}
                </pre>
                <button
                  type="button"
                  onClick={() => onDeleteSample(activeProblem.code, idx)}
                  style={{ background: 'none', border: 'none', color: 'var(--accent-rose)', cursor: 'pointer', padding: '4px' }}
                  title="Xóa ví dụ mẫu"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '6px', marginTop: '8px' }}>
            <textarea
              rows={2}
              className="input-field"
              placeholder="Thêm Input mẫu"
              style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono, monospace)' }}
              value={newSampleInput}
              onChange={e => setNewSampleInput(e.target.value)}
            />
            <textarea
              rows={2}
              className="input-field"
              placeholder="Thêm Output mẫu"
              style={{ fontSize: '0.75rem', fontFamily: 'var(--font-mono, monospace)' }}
              value={newSampleOutput}
              onChange={e => setNewSampleOutput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ alignSelf: 'stretch', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => {
                if (!newSampleInput.trim() && !newSampleOutput.trim()) return;
                onAddSample(activeProblem.code, { input: newSampleInput, output: newSampleOutput });
                setNewSampleInput('');
                setNewSampleOutput('');
              }}
            >
              <Plus size={13} /> Thêm
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
