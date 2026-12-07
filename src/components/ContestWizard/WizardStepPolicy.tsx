import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Lock,
  Shuffle,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Play,
  Terminal,
  Cpu,
  Plug
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { Contest } from '../../types';
import { ContestWizardFormState, PreflightTestResult, WizardImportedProblem } from './types';

interface WizardStepPolicyProps {
  serverUrl: string;
  formContest: ContestWizardFormState;
  setFormContest: React.Dispatch<React.SetStateAction<Partial<Contest>>>;
  importedFolderProblems: WizardImportedProblem[];
  eligibleStudentCount: number;
}

export const WizardStepPolicy: React.FC<WizardStepPolicyProps> = ({
  serverUrl,
  formContest,
  setFormContest,
  importedFolderProblems,
  eligibleStudentCount
}) => {
  const [selectedProbCode, setSelectedProbCode] = useState<string>(importedFolderProblems[0]?.code || '');
  const [preflightCode, setPreflightCode] = useState<string>(
    importedFolderProblems[0]?.sampleCode ||
      '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    // Dán code mẫu AC vào đây để chạy thử bộ test qua Rust Sandbox\n    return 0;\n}\n'
  );
  const [runningPreflight, setRunningPreflight] = useState(false);
  const [preflightResult, setPreflightResult] = useState<PreflightTestResult | null>(null);
  const [preflightError, setPreflightError] = useState<string | null>(null);

  const activeProb = useMemo(
    () => importedFolderProblems.find(p => p.code === selectedProbCode) || importedFolderProblems[0] || null,
    [importedFolderProblems, selectedProbCode]
  );

  const generateRandomPin = () => {
    const digits = String(Math.floor(100000 + Math.random() * 900000));
    setFormContest(prev => ({ ...prev, pinCode: digits }));
  };

  // Pre-flight Checklist Computation
  const checklistItems = useMemo(() => {
    const items: { id: string; level: 'ok' | 'warn' | 'error'; label: string; detail: string }[] = [];

    // 1. Problems count & 0-test check
    const zeroTestProbs = importedFolderProblems.filter(
      p => !p.isExisting && (p.testCases?.length || 0) === 0 && (p.testCount || 0) === 0
    );
    if (importedFolderProblems.length === 0) {
      items.push({ id: 'probs', level: 'error', label: 'Chưa có bài tập nào', detail: 'Quay lại Bước 3 để chọn hoặc nạp ít nhất 1 bài.' });
    } else if (zeroTestProbs.length > 0) {
      items.push({
        id: 'probs',
        level: 'error',
        label: `${zeroTestProbs.length} bài chưa có Test Case`,
        detail: `Bài thiếu test: ${zeroTestProbs.map(p => p.code.toUpperCase()).join(', ')}`
      });
    } else {
      items.push({
        id: 'probs',
        level: 'ok',
        label: `${importedFolderProblems.length} bài tập đã sẵn sàng bộ Test`,
        detail: 'Mọi bài trong kỳ thi đều có testcase hợp lệ.'
      });
    }

    // 2. Total score sum check
    const totalScore = Number(formContest.totalScore) || 100;
    const sum = importedFolderProblems.reduce((acc, p) => acc + (Number(p.points) || 0), 0);
    if (importedFolderProblems.length > 0 && Math.abs(sum - totalScore) > 0.01) {
      items.push({
        id: 'score',
        level: 'warn',
        label: `Tổng điểm lệch (${sum} / ${totalScore}đ)`,
        detail: 'Nên quay lại Bước 3 bấm "Tự động chia đều điểm" để khớp tổng điểm.'
      });
    } else if (importedFolderProblems.length > 0) {
      items.push({
        id: 'score',
        level: 'ok',
        label: `Tổng điểm khớp chuẩn (${sum} / ${totalScore}đ)`,
        detail: 'Phân bổ điểm giữa các bài đã cân đối.'
      });
    }

    // 3. Eligible students check
    if (eligibleStudentCount === 0) {
      items.push({
        id: 'scope',
        level: 'warn',
        label: 'Chưa có thí sinh thuộc phạm vi',
        detail: 'Kiểm tra lại Bước 2 (Khối / Lớp / Thí sinh) để tránh kỳ thi trống.'
      });
    } else {
      items.push({
        id: 'scope',
        level: 'ok',
        label: `${eligibleStudentCount} thí sinh đủ điều kiện tham gia`,
        detail: `Phạm vi áp dụng: ${formContest.scopeType || 'ALL'}.`
      });
    }

    // 4. PIN & Freopen check
    if (!formContest.pinCode || !String(formContest.pinCode).trim()) {
      items.push({
        id: 'pin',
        level: 'warn',
        label: 'Chưa đặt mã PIN phòng thi',
        detail: 'Khuyến nghị tạo mã PIN 6 số để tránh học sinh vào sớm trước hiệu lệnh.'
      });
    } else {
      items.push({
        id: 'pin',
        level: 'ok',
        label: `Đã khóa phòng thi bằng PIN: ${formContest.pinCode}`,
        detail: 'Hiển thị nổi bật trên Thẻ Chiếu Bảng sau khi xuất bản.'
      });
    }

    items.push({
      id: 'io',
      level: 'ok',
      label: formContest.requireFreopen ? 'Chế độ I/O: Bắt buộc freopen (.INP / .OUT)' : 'Chế độ I/O: Nhập xuất chuẩn (stdin / stdout)',
      detail: formContest.requireFreopen
        ? 'Trình chấm tự cấp file .INP và kiểm tra file .OUT trong Sandbox.'
        : 'Học sinh dùng cin/cout hoặc scanf/printf bình thường.'
    });

    return items;
  }, [importedFolderProblems, formContest, eligibleStudentCount]);

  const handleRunPreflightTest = async () => {
    if (!activeProb) return;
    if (!preflightCode.trim()) {
      setPreflightError('Vui lòng nhập code C++ mẫu để chạy thử bộ test.');
      return;
    }

    const tcPayload =
      activeProb.testCases && activeProb.testCases.length > 0 && activeProb.testCases.some(t => t.input || t.expectedOutput)
        ? activeProb.testCases.map((tc, i) => ({
            name: tc.name || `test${i + 1}`,
            input: tc.input || '',
            expectedOutput: tc.expectedOutput || '',
            score: tc.points || 10
          }))
        : (activeProb.samples || []).map((s, i) => ({
            name: `sample${i + 1}`,
            input: s.input || '',
            expectedOutput: s.output || '',
            score: Math.round(100 / Math.max(1, (activeProb.samples || []).length))
          }));

    if (tcPayload.length === 0) {
      setPreflightError('Bài này chưa có test case hoặc ví dụ mẫu trên RAM để chạy thử. Hãy nạp file test hoặc thêm ví dụ mẫu trước.');
      return;
    }

    setRunningPreflight(true);
    setPreflightError(null);
    setPreflightResult(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/contests/preflight-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: preflightCode,
          problemCode: activeProb.code.toUpperCase(),
          timeLimit: Math.round((Number(activeProb.timeLimit) || 1) * 1000),
          memoryLimit: Number(activeProb.memoryLimit) || Number(formContest.memoryLimit) || 256,
          requireFreopen: activeProb.ioMode === 'freopen' || Boolean(formContest.requireFreopen),
          testCases: tcPayload
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPreflightError(data.error || `Lỗi chạy thử (HTTP ${res.status})`);
      } else {
        setPreflightResult(data as PreflightTestResult);
      }
    } catch (e: any) {
      setPreflightError(e?.message || 'Không thể kết nối máy chủ chấm bài.');
    } finally {
      setRunningPreflight(false);
    }
  };

  const antiCheat = formContest.antiCheat || {
    preventTabSwitch: true,
    maxTabViolations: 3,
    preventCopyPaste: true,
    matchDevice: false
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Policy Grid: PIN + IO + Anti-Cheat + Scoring */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
        {/* Left: PIN & Scoring & IO */}
        <div style={{ padding: '14px', borderRadius: '13px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '11px' }}>
          <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Lock size={15} style={{ color: 'var(--accent-primary)' }} /> Bảo mật & Quy chế chấm
          </div>

          <div>
            <label className="input-label">Mã PIN vào phòng thi (tùy chọn)</label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                className="input-field"
                placeholder="VD: 482910 (để trống nếu mở tự do)"
                value={formContest.pinCode || ''}
                onChange={e => setFormContest(prev => ({ ...prev, pinCode: e.target.value }))}
                style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: 600, letterSpacing: '0.08em' }}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={generateRandomPin}
                title="Sinh ngẫu nhiên PIN 6 chữ số"
                style={{ whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <Shuffle size={13} /> Tạo PIN
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            <div>
              <label className="input-label">Quy tắc tính điểm</label>
              <select
                className="input-field"
                value={formContest.scoringMode || 'LIVE_BEST'}
                onChange={e => setFormContest(prev => ({ ...prev, scoringMode: e.target.value as any }))}
              >
                <option value="LIVE_BEST">Vừa chấm vừa nộp — Điểm cao nhất (LIVE_BEST)</option>
                <option value="OLYMPIC_LATEST">Olympic Truyền Thống — Thu bài cuối giờ (OLYMPIC_LATEST)</option>
                <option value="PRETEST">Thi thử — Không tính điểm chính thức (PRETEST)</option>
              </select>
            </div>
            <div>
              <label className="input-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Cpu size={12} /> RAM mặc định (MB)
              </label>
              <input
                type="number"
                className="input-field"
                min={16}
                max={5120}
                value={formContest.memoryLimit || 256}
                onChange={e => setFormContest(prev => ({ ...prev, memoryLimit: Math.max(16, Number(e.target.value) || 256) }))}
              />
            </div>
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '0.77rem',
              lineHeight: 1.5,
              background:
                formContest.scoringMode === 'OLYMPIC_LATEST'
                  ? 'rgba(168, 85, 247, 0.1)'
                  : formContest.scoringMode === 'PRETEST'
                    ? 'rgba(234, 179, 8, 0.1)'
                    : 'rgba(59, 130, 246, 0.08)',
              border:
                formContest.scoringMode === 'OLYMPIC_LATEST'
                  ? '1px solid rgba(168, 85, 247, 0.35)'
                  : formContest.scoringMode === 'PRETEST'
                    ? '1px solid rgba(234, 179, 8, 0.35)'
                    : '1px solid rgba(59, 130, 246, 0.3)',
              color: 'var(--text-secondary)',
            }}
          >
            {formContest.scoringMode === 'OLYMPIC_LATEST' ? (
              <>
                <strong style={{ color: '#c084fc' }}>Olympic Truyền Thống:</strong> Thí sinh tự tạo tệp &amp; tự làm bài từ đầu (IDE ngoài hoặc IDE trong app), không chấm giữa giờ. Khi hết giờ (có <strong>5 phút ân hạn</strong>) hoặc khi kết thúc sớm, giao diện <strong>Thu Bài Thi</strong> sẽ mở ra để kéo-thả thư mục/tệp <code>.CPP</code> nộp 1 lần rồi hệ thống chấm hàng loạt.
              </>
            ) : formContest.scoringMode === 'PRETEST' ? (
              <>
                <strong style={{ color: '#facc15' }}>Pretest (Thi Thử):</strong> Chấm bài trực tiếp để học sinh làm quen hệ thống và tự kiểm tra, kết quả không tính vào bảng điểm chính thức.
              </>
            ) : (
              <>
                <strong style={{ color: '#60a5fa' }}>Vừa Chấm Vừa Nộp (LIVE_BEST):</strong> Học sinh nộp lẻ từng bài trong giờ, nhận kết quả AC/WA/TLE ngay lập tức và hệ thống tự lấy điểm cao nhất của mỗi bài.
              </>
            )}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(formContest.requireFreopen)}
              onChange={e => setFormContest(prev => ({ ...prev, requireFreopen: e.target.checked }))}
            />
            Bắt buộc đọc/ghi file bằng <code style={{ fontWeight: 600 }}>freopen(&quot;.INP&quot;/&quot;.OUT&quot;)</code>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={formContest.hideTestDetailsForStudents !== false}
              onChange={e => setFormContest(prev => ({ ...prev, hideTestDetailsForStudents: e.target.checked }))}
            />
            Ẩn chi tiết từng Test Case đối với học sinh
          </label>
        </div>

        {/* Right: Anti-Cheat */}
        <div style={{ padding: '14px', borderRadius: '13px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldAlert size={15} style={{ color: 'var(--accent-amber)' }} /> Chống gian lận phòng máy
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(antiCheat.preventTabSwitch)}
              onChange={e => setFormContest(prev => ({ ...prev, antiCheat: { ...antiCheat, preventTabSwitch: e.target.checked } }))}
            />
            Cảnh báo & ghi log khi chuyển Tab / Alt+Tab
          </label>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingLeft: '22px' }}>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Số lần cảnh báo tối đa:</span>
            <input
              type="number"
              className="input-field"
              min={1}
              max={20}
              value={antiCheat.maxTabViolations ?? 3}
              onChange={e => setFormContest(prev => ({ ...prev, antiCheat: { ...antiCheat, maxTabViolations: Math.max(1, Number(e.target.value) || 3) } }))}
              style={{ width: '64px', padding: '4px 8px', fontSize: '0.8rem' }}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(antiCheat.preventCopyPaste)}
              onChange={e => setFormContest(prev => ({ ...prev, antiCheat: { ...antiCheat, preventCopyPaste: e.target.checked } }))}
            />
            Chặn dán (Paste) code từ bên ngoài vào Editor
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={Boolean(antiCheat.matchDevice)}
              onChange={e => setFormContest(prev => ({ ...prev, antiCheat: { ...antiCheat, matchDevice: e.target.checked } }))}
            />
            Đối chiếu vân tay thiết bị LAN (chống thi hộ)
          </label>

          <label
            data-testid="toggle-allow-external-ide"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.8rem',
              color: 'var(--text-primary)',
              cursor: 'pointer',
              paddingTop: '6px',
              marginTop: '2px',
              borderTop: '1px dashed var(--border-subtle)',
            }}
          >
            <input
              type="checkbox"
              checked={(formContest as ContestWizardFormState).allowExternalIde !== false}
              onChange={e =>
                setFormContest(prev => ({
                  ...prev,
                  allowExternalIde: e.target.checked,
                } as ContestWizardFormState))
              }
            />
            <Plug size={13} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
            <span>Cho phép mở IDE ngoài (Sublime / Code::Blocks / Dev-C++)</span>
          </label>
        </div>
      </div>

      {/* Pre-flight Checklist */}
      <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--ccj-surface-low, var(--bg-surface))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
        <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--ccj-on-surface, var(--text-main))', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={15} style={{ color: 'var(--ccj-success, var(--accent-emerald))' }} /> Kiểm tra trước khi phát đề (Pre-flight Checklist)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '8px' }}>
          {checklistItems.map(item => {
            const Icon = item.level === 'ok' ? CheckCircle2 : item.level === 'warn' ? AlertTriangle : XCircle;
            const color = item.level === 'ok' ? 'var(--ccj-success, var(--accent-emerald))' : item.level === 'warn' ? 'var(--ccj-warning, var(--accent-amber))' : 'var(--ccj-error, var(--accent-rose))';
            return (
              <div
                key={item.id}
                style={{
                  padding: '9px 11px',
                  borderRadius: '10px',
                  background: 'var(--ccj-surface-container, var(--bg-card))',
                  border: `1px solid ${item.level === 'ok' ? 'var(--ccj-outline-variant, var(--border-subtle))' : color}`,
                  display: 'flex',
                  gap: '8px',
                  alignItems: 'flex-start'
                }}
              >
                <Icon size={15} style={{ color, flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div className="tabular-nums" style={{ fontWeight: 600, fontSize: '0.78rem', color: 'var(--ccj-on-surface, var(--text-main))' }}>{item.label}</div>
                  <div style={{ fontSize: '0.71rem', color: 'var(--ccj-outline, var(--text-muted))', marginTop: '2px' }}>{item.detail}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pre-flight Rust Sandbox AC Test Runner */}
      <div style={{ padding: '14px 16px', borderRadius: '12px', background: 'var(--ccj-surface-low, var(--bg-surface))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--ccj-on-surface, var(--text-main))', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Terminal size={15} style={{ color: 'var(--ccj-primary, var(--primary-light))' }} /> Chạy thử bộ test bằng code mẫu AC (Rust Sandbox)
          </div>
          {importedFolderProblems.length > 0 && (
            <select
              className="input-field"
              value={activeProb?.code || ''}
              onChange={e => {
                setSelectedProbCode(e.target.value);
                const found = importedFolderProblems.find(p => p.code === e.target.value);
                if (found?.sampleCode) setPreflightCode(found.sampleCode);
              }}
              style={{ width: '220px', fontSize: '0.78rem', padding: '5px 8px' }}
            >
              {importedFolderProblems.map(p => (
                <option key={p.code} value={p.code}>
                  [{p.code.toUpperCase()}] {p.title}
                </option>
              ))}
            </select>
          )}
        </div>

        <textarea
          className="input-field"
          rows={5}
          value={preflightCode}
          onChange={e => setPreflightCode(e.target.value)}
          placeholder="Dán code C++ chuẩn AC để kiểm tra tính đúng đắn của bộ Test Case trước giờ thi"
          style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '0.78rem' }}
        />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={runningPreflight || !activeProb}
            onClick={handleRunPreflightTest}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Play size={14} /> {runningPreflight ? 'Đang biên dịch & chấm qua Rust Sandbox...' : 'Chạy thử bộ test bằng code mẫu AC'}
          </button>

          {preflightError && (
            <span style={{ fontSize: '0.78rem', color: 'var(--accent-rose)', fontWeight: 600 }}>{preflightError}</span>
          )}
          {preflightResult && (
            <span
              className="tabular-nums"
              style={{
                fontSize: '0.8rem',
                fontWeight: 600,
                padding: '5px 12px',
                borderRadius: '999px',
                background: preflightResult.status === 'AC' ? 'var(--status-ac-bg, rgba(16, 185, 129, 0.16))' : 'var(--status-wa-bg, rgba(244, 63, 94, 0.14))',
                color: preflightResult.status === 'AC' ? 'var(--ccj-success, var(--accent-emerald))' : 'var(--ccj-error, var(--accent-rose))',
                border: `1px solid ${preflightResult.status === 'AC' ? 'var(--status-ac-border, transparent)' : 'var(--status-wa-border, transparent)'}`
              }}
            >
              {preflightResult.status} — {preflightResult.passedTests}/{preflightResult.totalTests} tests • {preflightResult.executionTime}ms
            </span>
          )}
        </div>

        {preflightResult?.compileError && (
          <pre
            style={{
              margin: 0,
              padding: '10px',
              borderRadius: '8px',
              background: 'rgba(244, 63, 94, 0.08)',
              color: 'var(--accent-rose)',
              fontSize: '0.74rem',
              whiteSpace: 'pre-wrap',
              maxHeight: '110px',
              overflowY: 'auto'
            }}
          >
            {preflightResult.compileError}
          </pre>
        )}
      </div>
    </div>
  );
};
