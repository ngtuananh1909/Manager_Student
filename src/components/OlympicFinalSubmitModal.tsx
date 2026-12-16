import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  FileCode2,
  Folder,
  HardDrive,
  Loader2,
  Lock,
  Send,
  ShieldAlert,
  Timer,
  Trash2,
  Usb,
  XCircle,
} from 'lucide-react';
import { Contest, Problem } from '../types';
import { apiFetch } from '../lib/api';
import { AppModal, ConfirmModal } from './ui';
import { OlympicVirtualFile } from './OlympicCodeBlocksWorkbench';

interface UsbCopiedSolution {
  fileName: string;
  folder: string;
  code: string;
  sizeBytes: number;
  lineCount: number;
}

interface RejectedFile {
  id: string;
  fileName: string;
  reason: string;
}

type SubmitSlotStatus = 'idle' | 'submitting' | 'submitted' | 'error';

interface OlympicFinalSubmitModalProps {
  isOpen: boolean;
  contest: Contest;
  problems: Problem[];
  virtualFiles?: OlympicVirtualFile[];
  studentLabel?: string;
  serverUrl: string;
  virtualSessionId?: string | null;
  remainingSeconds: number | null;
  isTimeUpGrace: boolean;
  graceDeadlineMs?: number | null;
  getServerNow?: () => number;
  onClose: () => void;
  onComplete: (submittedCount: number) => void;
}

const ALLOWED_SOURCE_EXT = /\.(cpp|cc|cxx|c|py|pas|java)$/i;
const GRACE_DURATION_SECONDS = 5 * 60;

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '').trim().toLowerCase();
}

function getExpectedFileName(prob: Problem): string {
  if (prob.inputFile) {
    const base = prob.inputFile.replace(/\.[^.]+$/, '').trim();
    if (base) return `${base.toUpperCase()}.CPP`;
  }
  const code = (prob.code || prob.id || 'SOLUTION').trim();
  return `${code.toUpperCase()}.CPP`;
}

function matchFileToProblemStrict(fileName: string, problems: Problem[]): Problem | null {
  const baseName = fileName.split(/[\\/]/).pop() || fileName;
  if (!ALLOWED_SOURCE_EXT.test(baseName)) return null;
  const stem = stripExtension(baseName);
  if (!stem) return null;

  for (const p of problems) {
    const codeKey = (p.code || '').trim().toLowerCase();
    const inpKey = p.inputFile ? stripExtension(p.inputFile) : '';
    const outKey = p.outputFile ? stripExtension(p.outputFile) : '';
    if (stem === codeKey || (inpKey && stem === inpKey) || (outKey && stem === outKey)) {
      return p;
    }
  }
  return null;
}

export const OlympicFinalSubmitModal: React.FC<OlympicFinalSubmitModalProps> = ({
  isOpen,
  contest,
  problems,
  virtualFiles = [],
  studentLabel = 'ThiSinh',
  serverUrl,
  virtualSessionId,
  remainingSeconds,
  isTimeUpGrace,
  graceDeadlineMs = null,
  getServerNow,
  onClose,
  onComplete,
}) => {
  const [usbByProblem, setUsbByProblem] = useState<Record<string, UsbCopiedSolution>>({});
  const [rejectedFiles, setRejectedFiles] = useState<RejectedFile[]>([]);
  const [previewProblemId, setPreviewProblemId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slotStatus, setSlotStatus] = useState<Record<string, SubmitSlotStatus>>({});
  const [slotError, setSlotError] = useState<Record<string, string>>({});
  const [bannerMsg, setBannerMsg] = useState<{ type: 'info' | 'success' | 'error'; text: string } | null>(null);
  const [graceSecondsLeft, setGraceSecondsLeft] = useState<number>(GRACE_DURATION_SECONDS);
  const [isUsbDropActive, setIsUsbDropActive] = useState<boolean>(false);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState<boolean>(false);
  const autoSubmitFiredRef = useRef<boolean>(false);

  // Deduplicate problems by id so expected file counts and slots stay accurate
  const uniqueProblems = useMemo(() => {
    const seen = new Set<string>();
    const result: Problem[] = [];
    for (const prob of problems) {
      if (!prob?.id || seen.has(prob.id)) continue;
      seen.add(prob.id);
      result.push(prob);
    }
    return result;
  }, [problems]);

  // Strictly sandbox-only: ONLY files created inside C:\ThiSinh\ are visible here
  const sandboxSourceFiles = useMemo(
    () => virtualFiles.filter((f) => ALLOWED_SOURCE_EXT.test(f.name)),
    [virtualFiles]
  );

  const expectedNamesHint = useMemo(
    () => uniqueProblems.map(getExpectedFileName).join(', '),
    [uniqueProblems]
  );

  // AppModal and ConfirmModal manage Escape-to-close internally via useEscapeClose / keydown.

  // Sync grace countdown against server-anchored deadline (never resets to 5:00 on re-render or skewed PC clock)
  useEffect(() => {
    if (!isOpen || !isTimeUpGrace) return;
    const nowFn = () => (getServerNow ? getServerNow() : Date.now());
    const computeLeft = () => {
      if (graceDeadlineMs && Number.isFinite(graceDeadlineMs)) {
        return Math.max(0, Math.ceil((graceDeadlineMs - nowFn()) / 1000));
      }
      return GRACE_DURATION_SECONDS;
    };
    setGraceSecondsLeft(computeLeft());
    const id = setInterval(() => {
      if (graceDeadlineMs && Number.isFinite(graceDeadlineMs)) {
        setGraceSecondsLeft(Math.max(0, Math.ceil((graceDeadlineMs - nowFn()) / 1000)));
      } else {
        setGraceSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }
    }, 1000);
    return () => clearInterval(id);
  }, [isOpen, isTimeUpGrace, graceDeadlineMs, getServerNow]);

  // Clear stale rejected entries whenever sandbox files are renamed/deleted/updated
  useEffect(() => {
    setRejectedFiles((prev) => {
      if (prev.length === 0) return prev;
      const currentFullNames = new Set(
        sandboxSourceFiles.map((vf) => (vf.folder ? `${vf.folder}\\${vf.name}` : vf.name).toLowerCase())
      );
      return prev.filter((rf) => currentFullNames.has(rf.fileName.toLowerCase()));
    });
  }, [sandboxSourceFiles]);

  // Auto-stage all valid matching files when time expires so panicked students don't accidentally submit 0 files
  useEffect(() => {
    if (!isOpen || !isTimeUpGrace || sandboxSourceFiles.length === 0) return;
    setUsbByProblem((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const vf of sandboxSourceFiles) {
        const matched = matchFileToProblemStrict(vf.name, uniqueProblems);
        if (matched && !next[matched.id]) {
          next[matched.id] = {
            fileName: vf.name,
            folder: vf.folder,
            code: vf.content,
            sizeBytes: new Blob([vf.content]).size,
            lineCount: vf.content ? vf.content.split(/\r?\n/).length : 0,
          };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [isOpen, isTimeUpGrace, sandboxSourceFiles, uniqueProblems]);

  useEffect(() => {
    if (!isOpen) return;
    autoSubmitFiredRef.current = false;
    setConfirmDialogOpen(false);
    setBannerMsg(null);
    setSlotStatus({});
    setSlotError({});
  }, [isOpen, contest.id]);

  // Copy files strictly from Sandbox C:\ThiSinh\ -> E:\USB_THU_BAI\
  const copySandboxFilesToUsb = useCallback(
    (targets: OlympicVirtualFile[]) => {
      if (!targets.length || isSubmitting) return;
      let accepted = 0;
      const nextUsb: Record<string, UsbCopiedSolution> = {};
      const nextRejected: RejectedFile[] = [];

      for (const vf of targets) {
        const matched = matchFileToProblemStrict(vf.name, uniqueProblems);
        if (matched) {
          nextUsb[matched.id] = {
            fileName: vf.name,
            folder: vf.folder,
            code: vf.content,
            sizeBytes: new Blob([vf.content]).size,
            lineCount: vf.content ? vf.content.split(/\r?\n/).length : 0,
          };
          accepted += 1;
        } else {
          nextRejected.push({
            id: `rej_${vf.id}_${Date.now()}`,
            fileName: vf.folder ? `${vf.folder}\\${vf.name}` : vf.name,
            reason: `Sai tên tệp! Đề chỉ chấp nhận: ${expectedNamesHint}`,
          });
        }
      }

      if (Object.keys(nextUsb).length > 0) {
        setUsbByProblem((prev) => ({ ...prev, ...nextUsb }));
      }
      if (nextRejected.length > 0) {
        setRejectedFiles((prev) => {
          const seen = new Set(prev.map((r) => r.fileName.toLowerCase()));
          return [...prev, ...nextRejected.filter((r) => !seen.has(r.fileName.toLowerCase()))];
        });
      }

      if (accepted > 0 && nextRejected.length === 0) {
        setBannerMsg({
          type: 'success',
          text: `Đã chép ${accepted} tệp hợp lệ từ C:\\ThiSinh\\ sang USB Giám Thị.`,
        });
      } else if (nextRejected.length > 0) {
        setBannerMsg({
          type: 'error',
          text: `Từ chối ${nextRejected.length} tệp đặt sai tên quy định (chấp nhận ${accepted} tệp đúng tên).`,
        });
      }
    },
    [isSubmitting, uniqueProblems, expectedNamesHint]
  );

  const usbCount = useMemo(
    () => uniqueProblems.filter((prob) => Boolean(usbByProblem[prob.id])).length,
    [uniqueProblems, usbByProblem]
  );

  const executeUsbSubmit = async () => {
    if (isSubmitting) return;

    if (usbCount === 0) {
      setIsSubmitting(true);
      setBannerMsg({
        type: 'info',
        text: 'Đã xác nhận kết thúc phiên thi với 0 tệp bài làm. Đang thoát phòng thi...',
      });
      setTimeout(() => {
        setIsSubmitting(false);
        onComplete(0);
      }, 500);
      return;
    }

    setIsSubmitting(true);
    setBannerMsg(null);
    let successCount = 0;
    let errorCount = 0;

    // Refresh latest file content from sandbox before sealing so late edits are never lost
    const latestFileMap = new Map<string, OlympicVirtualFile>();
    for (const vf of sandboxSourceFiles) {
      const k = `${vf.folder.toLowerCase()}::${vf.name.toLowerCase()}`;
      latestFileMap.set(k, vf);
    }

    for (const prob of uniqueProblems) {
      const item = usbByProblem[prob.id];
      if (!item) continue;

      // Never re-submit a problem that already succeeded on an earlier attempt
      if (slotStatus[prob.id] === 'submitted') {
        successCount += 1;
        continue;
      }

      const freshVf = latestFileMap.get(`${item.folder.toLowerCase()}::${item.fileName.toLowerCase()}`);
      const codeToSend = freshVf ? freshVf.content : item.code;

      setSlotStatus((prev) => ({ ...prev, [prob.id]: 'submitting' }));
      setSlotError((prev) => ({ ...prev, [prob.id]: '' }));

      let submitted = false;
      let lastErrMsg = 'Lỗi kết nối mạng';

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await apiFetch(`${serverUrl}/api/submissions`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              problemId: prob.id,
              problemCode: prob.code,
              filename: item.fileName,
              code: codeToSend,
              contestId: contest.id,
              virtualSessionId: virtualSessionId || undefined,
            }),
          });

          if (res.ok) {
            submitted = true;
            break;
          }

          if (res.status === 429 && attempt < 2) {
            await new Promise((r) => setTimeout(r, 2100));
            continue;
          }

          const errData = await res.json().catch(() => ({}));
          lastErrMsg = errData.error || `Lỗi máy chủ (${res.status})`;
          break;
        } catch (err: any) {
          lastErrMsg = err?.message || 'Lỗi kết nối mạng';
          break;
        }
      }

      if (submitted) {
        successCount += 1;
        setSlotStatus((prev) => ({ ...prev, [prob.id]: 'submitted' }));
      } else {
        errorCount += 1;
        setSlotStatus((prev) => ({ ...prev, [prob.id]: 'error' }));
        setSlotError((prev) => ({
          ...prev,
          [prob.id]: lastErrMsg,
        }));
      }
    }

    setIsSubmitting(false);

    if (errorCount === 0) {
      setBannerMsg({
        type: 'success',
        text: `Giám thị đã niêm phong ${successCount}/${usbCount} tệp bài làm qua USB. Đang kết thúc phiên thi...`,
      });
      setTimeout(() => {
        onComplete(successCount);
      }, 650);
    } else {
      setBannerMsg({
        type: 'error',
        text: `Đã ghi nhận ${successCount} bài, ${errorCount} bài gặp lỗi truyền tải. Vui lòng thử lại.`,
      });
    }
  };

  const handleRequestUsbSubmit = () => {
    if (isSubmitting) return;
    setConfirmDialogOpen(true);
  };

  // One-shot safety auto-submit/auto-exit when grace countdown runs out so students never get stuck at 00:00
  useEffect(() => {
    if (!isOpen || !isTimeUpGrace || isSubmitting || autoSubmitFiredRef.current) return;
    if (graceSecondsLeft <= 10 && usbCount > 0) {
      autoSubmitFiredRef.current = true;
      setConfirmDialogOpen(false);
      setBannerMsg({
        type: 'info',
        text: 'Còn dưới 10 giây hạn chép USB — hệ thống tự động niêm phong và gửi toàn bộ bài hợp lệ trong USB...',
      });
      void executeUsbSubmit();
    } else if (graceSecondsLeft <= 0 && usbCount === 0) {
      autoSubmitFiredRef.current = true;
      setConfirmDialogOpen(false);
      void executeUsbSubmit();
    }
  }, [isOpen, isTimeUpGrace, graceSecondsLeft, usbCount, isSubmitting]);

  if (!isOpen) return null;

  const formatMmSs = (sec: number) => {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`;
  };

  return createPortal(
    <div
      className="olympic-ui-modal-layer"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99996,
        background: 'transparent',
        fontFamily: '"Segoe UI Variable", "Segoe UI", Tahoma, sans-serif',
        ['--z-modal-backdrop' as any]: 99996,
        ['--z-modal' as any]: 99997,
      }}
    >
      <style>{`
        .olympic-usb-window {
          --bg-surface: #FFFFFF;
          --text-main: #0F172A;
          --text-secondary: #64748B;
          --border-subtle: #E2E8F0;
          --border-medium: rgba(15, 23, 42, 0.16);
        }
        .olympic-usb-panes {
          display: grid;
          grid-template-columns: 0.95fr 1.25fr;
          gap: 14px;
          align-items: start;
        }
        .olympic-usb-file-row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: 8px;
        }
        .olympic-usb-copy-btn {
          justify-self: end;
          flex-shrink: 0;
        }
        .olympic-usb-slot-row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          align-items: center;
          gap: 10px;
        }
        @media (max-width: 767px) {
          .olympic-usb-window {
            max-height: 94vh !important;
            border-radius: 10px !important;
          }
          .olympic-usb-panes {
            grid-template-columns: 1fr;
            gap: 12px;
          }
          .olympic-usb-file-row,
          .olympic-usb-slot-row {
            grid-template-columns: 1fr;
            align-items: stretch;
          }
          .olympic-usb-copy-btn {
            justify-self: start;
          }
        }
      `}</style>
      <AppModal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth={980}
        maxHeight="88vh"
        closeOnBackdrop={!confirmDialogOpen && !isTimeUpGrace && !isSubmitting}
        closeOnEscape={!confirmDialogOpen && !isTimeUpGrace && !isSubmitting}
        hideCloseButton={isTimeUpGrace || isSubmitting}
        className="win-window olympic-usb-window"
        icon={<Usb size={18} />}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span>Thu bài qua USB Giám thị (Sandbox)</span>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 600,
                padding: '2px 8px',
                borderRadius: '999px',
                background: '#F1F5F9',
                color: '#475569',
                border: '1px solid #CBD5E1',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <Lock size={12} /> Chỉ nhận tệp từ C:\ThiSinh\
            </span>
          </span>
        }
        subtitle={
          <span>
            {contest.title} • Yêu cầu đúng tên tệp:{' '}
            <strong style={{ color: '#0F172A', fontFamily: 'Consolas, monospace' }}>{expectedNamesHint}</strong>
          </span>
        }
        headerExtra={
          isTimeUpGrace ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 11px',
                borderRadius: '6px',
                background: '#FEF2F2',
                border: '1px solid #FECACA',
                color: '#DC2626',
                fontSize: '12px',
                fontWeight: 700,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <Timer size={14} /> Hạn chép USB: {formatMmSs(graceSecondsLeft)}
            </div>
          ) : remainingSeconds !== null ? (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '6px',
                background: '#F1F5F9',
                border: '1px solid #E2E8F0',
                color: '#334155',
                fontSize: '12px',
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <Timer size={13} /> Còn {formatMmSs(remainingSeconds)}
            </div>
          ) : null
        }
        bodyStyle={{
          padding: '16px 18px',
          background: '#F8FAFC',
          color: '#0F172A',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
        footer={
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '12.5px', color: '#475569' }}>
              <div>
                Đã chép vào USB: <strong style={{ color: '#0F172A' }}>{usbCount}</strong> / {uniqueProblems.length} bài hợp lệ
                {isTimeUpGrace && ' • Trình soạn thảo đã khóa.'}
              </div>
              {usbCount === 0 && (
                <div style={{ fontSize: '11.5px', color: '#B45309', marginTop: '2px', fontWeight: 500 }}>
                  {isTimeUpGrace
                    ? 'Không có tệp hợp lệ để nộp — bạn có thể bấm "Ký xác nhận kết thúc (0 bài)" để thoát phòng thi.'
                    : 'Chép tệp hợp lệ sang USB để nộp bài, bấm "Quay lại máy thi" để làm tiếp, hoặc ký kết thúc (0 bài).'}
                </div>
              )}
            </div>

            <div className="olympic-usb-footer-actions" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              {!isTimeUpGrace && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={onClose}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '6px',
                    border: '1px solid #CBD5E1',
                    background: '#FFFFFF',
                    color: '#0F172A',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  }}
                >
                  Quay lại máy thi
                </button>
              )}

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleRequestUsbSubmit}
                aria-disabled={isSubmitting}
                style={{
                  padding: '7px 16px',
                  borderRadius: '6px',
                  border: usbCount > 0 ? 'none' : '1px solid #FECACA',
                  background: usbCount > 0 ? '#2563EB' : '#FEF2F2',
                  color: usbCount > 0 ? '#FFFFFF' : '#B91C1C',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                }}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="spin" /> {usbCount > 0 ? 'Đang niêm phong USB...' : 'Đang kết thúc phiên thi...'}
                  </>
                ) : usbCount > 0 ? (
                  <>
                    <Send size={16} /> Rút USB &amp; ký xác nhận nộp ({usbCount} bài)
                  </>
                ) : (
                  <>Ký xác nhận kết thúc (0 bài)</>
                )}
              </button>
            </div>
          </div>
        }
      >
        {/* ── BODY: CLEAN 2-PANE WINDOWS 11 FILE TRANSFER ── */}
        <>
          {bannerMsg && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: '8px',
                fontSize: '12.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: bannerMsg.type === 'success' ? '#ECFDF5' : bannerMsg.type === 'error' ? '#FEF2F2' : '#EFF6FF',
                border: `1px solid ${bannerMsg.type === 'success' ? '#A7F3D0' : bannerMsg.type === 'error' ? '#FECACA' : '#BFDBFE'}`,
                color: bannerMsg.type === 'success' ? '#047857' : bannerMsg.type === 'error' ? '#B91C1C' : '#1D4ED8',
              }}
            >
              {bannerMsg.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              <span>{bannerMsg.text}</span>
            </div>
          )}

          <div className="olympic-usb-panes">
            {/* Left pane: Sandbox PC (C:\ThiSinh\) only */}
            <div
              style={{
                background: '#FFFFFF',
                borderRadius: '10px',
                border: '1px solid #E2E8F0',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
              }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  background: '#F8FAFC',
                  borderBottom: '1px solid #E2E8F0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', fontWeight: 700, color: '#0F172A' }}>
                  <HardDrive size={16} color="#2563EB" />
                  <span>Local Disk (C:\ThiSinh\)</span>
                </div>
                {sandboxSourceFiles.length > 0 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => copySandboxFilesToUsb(sandboxSourceFiles)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      background: '#2563EB',
                      color: '#FFFFFF',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      cursor: 'pointer',
                    }}
                  >
                    Chép tất cả <ArrowRight size={14} />
                  </button>
                )}
              </div>

              <div style={{ padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '360px', overflowY: 'auto' }}>
                {sandboxSourceFiles.length === 0 ? (
                  <div style={{ padding: '28px 14px', textAlign: 'center', color: '#64748B', fontSize: '12.5px', lineHeight: 1.55 }}>
                    <Folder size={28} color="#CBD5E1" style={{ margin: '0 auto 8px', display: 'block' }} />
                    Chưa có tệp mã nguồn nào trong <strong style={{ color: '#334155' }}>C:\ThiSinh\</strong>.
                    <br />
                    {!isTimeUpGrace
                      ? 'Hãy quay lại Code::Blocks để tạo và lưu tệp bài làm trước khi chép sang USB.'
                      : 'Hết giờ làm bài — không có tệp nào trong máy thi.'}
                  </div>
                ) : (
                  sandboxSourceFiles.map((vf) => {
                    const matched = matchFileToProblemStrict(vf.name, uniqueProblems);
                    return (
                      <div
                        key={vf.id}
                        className="olympic-usb-file-row"
                        draggable={!isSubmitting}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/olympic-vf-id', vf.id);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        title="Kéo sang cột USB Giám thị bên phải hoặc bấm nút Chép"
                        style={{
                          padding: '9px 10px',
                          borderRadius: '8px',
                          border: `1px solid ${matched ? '#E2E8F0' : '#FECACA'}`,
                          background: matched ? '#F8FAFC' : '#FEF2F2',
                          cursor: isSubmitting ? 'default' : 'grab',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600, fontFamily: 'Consolas, monospace', color: '#0F172A' }}>
                            <FileCode2 size={16} color={matched ? '#2563EB' : '#DC2626'} style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {vf.folder ? `${vf.folder}\\${vf.name}` : vf.name}
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', marginTop: '3px', color: matched ? '#047857' : '#DC2626', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '4px' }}>
                            {matched ? (
                              <>
                                <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
                                <span>Khớp {getExpectedFileName(matched)}</span>
                              </>
                            ) : (
                              <>
                                <XCircle size={14} style={{ flexShrink: 0 }} />
                                <span>Sai tên tệp đề yêu cầu</span>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          className="olympic-usb-copy-btn"
                          disabled={isSubmitting}
                          onClick={() => copySandboxFilesToUsb([vf])}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: '1px solid #CBD5E1',
                            background: '#FFFFFF',
                            color: '#0F172A',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Chép <ArrowRight size={14} />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right pane: USB_GIAM_THI (E:\USB_THU_BAI\<TenHS>\) */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'copy';
                setIsUsbDropActive(true);
              }}
              onDragLeave={() => setIsUsbDropActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsUsbDropActive(false);
                const draggedId = e.dataTransfer.getData('text/olympic-vf-id');
                if (draggedId) {
                  const vf = sandboxSourceFiles.find((x) => x.id === draggedId);
                  if (vf) copySandboxFilesToUsb([vf]);
                }
              }}
              style={{
                background: isUsbDropActive ? '#EFF6FF' : '#FFFFFF',
                borderRadius: '10px',
                border: isUsbDropActive ? '2px dashed #2563EB' : '1px solid #BFDBFE',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                minWidth: 0,
                transition: 'border-color 0.12s ease, background 0.12s ease',
              }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  background: '#EFF6FF',
                  borderBottom: '1px solid #BFDBFE',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12.5px', fontWeight: 700, color: '#1E40AF', minWidth: 0 }}>
                  <Usb size={16} color="#2563EB" style={{ flexShrink: 0 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>E:\USB_THU_BAI\{studentLabel}\</span>
                </div>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#1E3A8A', flexShrink: 0 }}>
                  {usbCount} / {uniqueProblems.length} bài hợp lệ
                </span>
              </div>

              <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {rejectedFiles.length > 0 && (
                  <div
                    style={{
                      padding: '9px 11px',
                      borderRadius: '8px',
                      background: '#FEF2F2',
                      border: '1px solid #FECACA',
                      fontSize: '12px',
                      color: '#B91C1C',
                    }}
                  >
                    <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                      <ShieldAlert size={16} /> Tệp đặt sai tên bị từ chối ({rejectedFiles.length}):
                    </div>
                    <ul style={{ margin: '0 0 4px', paddingLeft: '18px' }}>
                      {rejectedFiles.map((rf) => (
                        <li key={rf.id}>
                          <strong style={{ fontFamily: 'Consolas, monospace' }}>{rf.fileName}</strong> — {rf.reason}
                        </li>
                      ))}
                    </ul>
                    <div style={{ fontSize: '11px', color: '#7F1D1D' }}>
                      {isTimeUpGrace
                        ? 'Đã hết giờ — tệp sai tên sẽ không được chấm (0 điểm).'
                        : 'Quay lại Code::Blocks hoặc File Explorer để đổi đúng tên tệp rồi chép lại.'}
                    </div>
                  </div>
                )}

                {uniqueProblems.map((prob, idx) => {
                  const attached = usbByProblem[prob.id];
                  const st = slotStatus[prob.id] || 'idle';
                  const errText = slotError[prob.id];
                  const isPreviewOpen = previewProblemId === prob.id;
                  const expectedFile = getExpectedFileName(prob);

                  return (
                    <div
                      key={prob.id}
                      style={{
                        borderRadius: '8px',
                        border: `1px solid ${
                          st === 'submitted'
                            ? '#86EFAC'
                            : st === 'error'
                              ? '#FCA5A5'
                              : attached
                                ? '#93C5FD'
                                : '#E2E8F0'
                        }`,
                        background: attached ? '#F8FAFC' : '#FFFFFF',
                        overflow: 'hidden',
                      }}
                    >
                      <div className="olympic-usb-slot-row" style={{ padding: '9px 11px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748B' }}>Câu {idx + 1}</span>
                            <span
                              style={{
                                fontFamily: 'Consolas, monospace',
                                fontSize: '11.5px',
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: '4px',
                                background: '#EFF6FF',
                                color: '#1D4ED8',
                                border: '1px solid #BFDBFE',
                              }}
                            >
                              {expectedFile}
                            </span>
                            <span style={{ fontWeight: 600, fontSize: '12.5px', color: '#0F172A' }}>{prob.title}</span>
                          </div>

                          {attached ? (
                            <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#047857', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <CheckCircle2 size={13} />
                              <span style={{ fontFamily: 'Consolas, monospace', fontWeight: 600 }}>{attached.fileName}</span>
                              <span style={{ color: '#64748B' }}>
                                • {attached.lineCount} dòng • {(attached.sizeBytes / 1024).toFixed(1)} KB
                              </span>
                            </div>
                          ) : (
                            <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#64748B' }}>
                              Chưa có tệp {expectedFile} trong USB
                            </div>
                          )}

                          {st === 'submitted' && (
                            <div style={{ marginTop: '3px', fontSize: '11.5px', color: '#047857', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
                              <span>Đã niêm phong lên hệ thống chấm</span>
                            </div>
                          )}
                          {st === 'error' && errText && (
                            <div style={{ marginTop: '3px', fontSize: '11.5px', color: '#DC2626', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <XCircle size={14} style={{ flexShrink: 0 }} />
                              <span>{errText}</span>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                          {st === 'submitting' ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', color: '#2563EB' }}>
                              <Loader2 size={13} className="spin" /> Đang chép...
                            </span>
                          ) : (
                            attached && (
                              <>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => setPreviewProblemId(isPreviewOpen ? null : prob.id)}
                                  style={{
                                    padding: '3px 8px',
                                    borderRadius: '5px',
                                    border: '1px solid #CBD5E1',
                                    background: '#FFFFFF',
                                    color: '#334155',
                                    fontSize: '11.5px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                  }}
                                >
                                  <Eye size={12} /> {isPreviewOpen ? 'Ẩn' : 'Xem'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isSubmitting}
                                  onClick={() => {
                                    setUsbByProblem((prev) => {
                                      const copy = { ...prev };
                                      delete copy[prob.id];
                                      return copy;
                                    });
                                    if (isPreviewOpen) setPreviewProblemId(null);
                                  }}
                                  style={{
                                    padding: '3px 6px',
                                    borderRadius: '5px',
                                    border: '1px solid #FECACA',
                                    background: '#FEF2F2',
                                    color: '#DC2626',
                                    cursor: 'pointer',
                                  }}
                                  title="Gỡ khỏi USB"
                                >
                                  <Trash2 size={12} />
                                </button>
                              </>
                            )
                          )}
                        </div>
                      </div>

                      {attached && isPreviewOpen && (
                        <pre
                          style={{
                            margin: 0,
                            padding: '10px 12px',
                            borderTop: '1px solid #E2E8F0',
                            background: '#FFFFFF',
                            color: '#0F172A',
                            fontSize: '12px',
                            fontFamily: 'Consolas, monospace',
                            maxHeight: '190px',
                            overflow: 'auto',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {attached.code}
                        </pre>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      </AppModal>

      {/* Shared ConfirmModal for final USB submission */}
      <ConfirmModal
        isOpen={confirmDialogOpen}
        title={usbCount === 0 ? 'Xác nhận kết thúc thi với 0 bài nộp?' : 'Xác nhận nộp bài & kết thúc thi'}
        variant={usbCount === 0 ? 'danger' : usbCount < uniqueProblems.length ? 'warning' : 'primary'}
        cancelLabel={isTimeUpGrace ? 'Xem lại USB' : 'Quay lại làm tiếp'}
        confirmLabel={usbCount === 0 ? 'Xác nhận kết thúc (0 bài)' : 'Xác nhận nộp bài'}
        isLoading={isSubmitting}
        onCancel={() => setConfirmDialogOpen(false)}
        onConfirm={() => {
          setConfirmDialogOpen(false);
          void executeUsbSubmit();
        }}
        description={
          usbCount === 0 ? (
            <>
              Trong USB hiện <strong>chưa có tệp bài làm nào (0/{uniqueProblems.length} bài)</strong>. Sau khi xác nhận,
              phiên thi sẽ kết thúc ngay lập tức với <strong>0 bài được nộp</strong> và không thể quay lại làm tiếp.
            </>
          ) : usbCount < uniqueProblems.length ? (
            <>
              Trong USB hiện có <strong>{usbCount}/{uniqueProblems.length}</strong> bài hợp lệ (còn thiếu{' '}
              <strong>{uniqueProblems.length - usbCount} bài</strong>). Sau khi xác nhận, hệ thống sẽ rút USB, niêm phong{' '}
              {usbCount} bài này và kết thúc phiên thi ngay lập tức.
            </>
          ) : (
            <>
              Đã chuẩn bị đủ <strong>{usbCount}/{uniqueProblems.length}</strong> bài hợp lệ trong USB. Sau khi xác nhận, hệ
              thống sẽ rút USB, niêm phong toàn bộ bài làm và kết thúc phiên thi.
            </>
          )
        }
      />
    </div>,
    document.body
  );
};
